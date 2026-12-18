/**
 * Administración de sedes, áreas y recursos (E2E HTTP: AppModule + Fastify inject) contra PostgreSQL y Redis.
 * Tenants, usuarios y claves Redis aleatorios, borrados al final.
 */
import { randomUUID } from 'node:crypto';

import { type NestFastifyApplication, FastifyAdapter } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Redis } from 'ioredis';
import { generateSecret, generateSync } from 'otplib';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../../src/app.module.js';
import { cifrar } from '../../src/modulos/identidad/infra/cifrado-totp.js';
import { hashearContrasena } from '../../src/modulos/identidad/infra/contrasenas.js';
import { rol, sesion, usuario, usuarioRol } from '../../src/modulos/identidad/infra/tablas.js';
import { area, recurso, sede, tenant } from '../../src/modulos/organizacion/infra/tablas.js';
import { conTransaccion } from '../../src/plataforma/bd/transaccion.js';
import { cargarConfig } from '../../src/plataforma/config/config.js';
import { configurarAppHttp } from '../../src/plataforma/http/configurar-app.js';
import { limpiarAuditoria } from './auditoria-ayuda.js';

const hay = Boolean(
  process.env['DATABASE_URL'] &&
  process.env['DATABASE_URL_MIGRACIONES'] &&
  process.env['REDIS_URL'],
);
if (!hay) console.warn('Integración admin-organizacion omitida: faltan DATABASE_URL*, REDIS_URL');

const CONTRASENA = 'Contrasena-De-Prueba-123';
const H = { 'x-requested-with': 'test', 'content-type': 'application/json' };

describe.skipIf(!hay)('administración de organización (E2E)', () => {
  const slug = `o${randomUUID().slice(0, 8)}`;
  const A = randomUUID();
  const B = randomUUID(); // segundo tenant, solo para RLS
  const sede1 = randomUUID();
  const sede2 = randomUUID();
  const sedeB = randomUUID();
  const mk = (l: string) => ({
    id: randomUUID(),
    email: `${l}-${randomUUID().slice(0, 6)}@prueba.local`,
  });
  const admin = mk('adm'); // administrador en todas las sedes
  const admin2 = mk('ad2'); // administrador en todas las sedes; trabaja en sede 2
  const recep = mk('rec'); // recepción solo en sede 1: sin permisos de administración
  const secretos = new Map([admin, admin2, recep].map((u) => [u.email, generateSecret()]));

  let app: NestFastifyApplication;
  let dueno: pg.Pool;
  let redis: Redis;
  let prefijo: string;
  let n = 0;
  let cookieAdmin = '';
  const bd = <T>(t: string, fn: Parameters<typeof conTransaccion<T>>[2]) =>
    conTransaccion(drizzle(dueno), t, fn);

  const ip = () =>
    `10.${String(Date.now() % 250)}.${String(n++ % 250)}.${String(Math.floor(Math.random() * 250))}`;
  const cookieDe = (r: { headers: Record<string, unknown> }) => {
    const sc = r.headers['set-cookie'];
    return /^sesion=([^;]*)/.exec(Array.isArray(sc) ? String(sc[0]) : String(sc))?.[1] ?? '';
  };
  const peticion = (
    metodo: 'GET' | 'POST' | 'PATCH',
    url: string,
    cookie?: string,
    payload?: object,
  ) =>
    app.inject({
      method: metodo,
      url: `/api/v1${url}`,
      headers: { ...H, ...(cookie && { cookie: `sesion=${cookie}` }), 'x-forwarded-for': ip() },
      ...((payload ?? metodo !== 'GET') && { payload: payload ?? {} }),
    });
  const entrar = async (email: string) => {
    const login = await peticion('POST', '/auth/login', undefined, {
      tenant: slug,
      email,
      contrasena: CONTRASENA,
    });
    expect(login.statusCode).toBe(200);
    const v = await peticion('POST', '/auth/2fa/verificar', cookieDe(login), {
      codigo: generateSync({ secret: secretos.get(email)! }),
    });
    expect(v.statusCode).toBe(200);
    return cookieDe(v);
  };
  const eventos = (entidad: string) =>
    bd(
      A,
      async (tx) =>
        (
          await tx.execute<{ accion: string; antes: unknown; despues: unknown }>(
            sql`select accion, antes, despues from auditoria.evento where tenant_id = ${A} and entidad = ${entidad} order by ocurrido_en`,
          )
        ).rows,
    );

  beforeAll(async () => {
    const config = cargarConfig({ ...process.env, LOG_NIVEL: 'error' });
    prefijo = config.redis.prefijo;
    dueno = new pg.Pool({ connectionString: process.env['DATABASE_URL_MIGRACIONES'], max: 2 });
    redis = new Redis(config.redis.url);
    const modulo = await Test.createTestingModule({ imports: [AppModule.con(config)] }).compile();
    app = await configurarAppHttp(
      modulo.createNestApplication<NestFastifyApplication>(
        new FastifyAdapter({ trustProxy: true }),
        { logger: false },
      ),
    );
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    await bd(A, (tx) => tx.insert(tenant).values({ id: A, nombre: `T ${slug}`, slug }));
    await bd(B, (tx) =>
      tx.insert(tenant).values({ id: B, nombre: `T B ${slug}`, slug: `${slug}b` }),
    );
    const nuevaSede = (id: string, tenantId: string, codigo: string) => ({
      id,
      tenantId,
      codigo,
      nombre: `Sede ${codigo}`,
      zonaHoraria: 'America/Tijuana',
      monedaBase: 'MXN',
    });
    await bd(B, (tx) => tx.insert(sede).values(nuevaSede(sedeB, B, 'SB')));
    await bd(A, async (tx) => {
      await tx.insert(sede).values([nuevaSede(sede1, A, 'S1'), nuevaSede(sede2, A, 'S2')]);
      const hash = await hashearContrasena(CONTRASENA);
      const roles = new Map((await tx.select().from(rol)).map((r) => [r.codigo, r.id]));
      for (const [u, codigo, sedeId] of [
        [admin, 'administrador', null],
        [admin2, 'administrador', null],
        [recep, 'recepcion', sede1],
      ] as const) {
        await tx.insert(usuario).values({
          id: u.id,
          tenantId: A,
          email: u.email,
          nombre: 'Prueba',
          apellidos: 'Organizacion',
          passwordHash: hash,
          totpActivo: true,
          totpSecretoCifrado: cifrar(secretos.get(u.email)!, config.totpClaveCifrado),
        });
        await tx
          .insert(usuarioRol)
          .values({ tenantId: A, usuarioId: u.id, rolId: roles.get(codigo)!, sedeId });
      }
    });
    cookieAdmin = await entrar(admin.email);
    expect(
      (await peticion('POST', '/auth/sede-activa', cookieAdmin, { sedeId: sede1 })).statusCode,
    ).toBe(200);
  });

  afterAll(async () => {
    try {
      const sesiones = await bd(A, (tx) =>
        tx.select({ id: sesion.id, h: sesion.tokenHash }).from(sesion),
      );
      const claves = sesiones.flatMap((s) => [
        `${prefijo}:sesion:${s.h}`,
        `${prefijo}:sesion-actividad:${s.id}`,
        `${prefijo}:limite:api:${s.id}`,
        `${prefijo}:limite:2fa:${s.id}`,
        ...[0, 1, 2, 3].flatMap((v) =>
          [0, 1, 2, 3, 4].map((t) => `${prefijo}:permisos:${s.id}:${String(v)}:${String(t)}`),
        ),
      ]);
      claves.push(
        ...[admin, admin2, recep].map((u) => `${prefijo}:permisos-version:${u.id}`),
        `${prefijo}:permisos-version-tenant:${A}`,
      );
      await redis.del(...claves);
      await limpiarAuditoria(dueno, A, B);
      await bd(A, async (tx) => {
        await tx.delete(sesion).where(eq(sesion.tenantId, A));
        await tx.delete(usuarioRol).where(eq(usuarioRol.tenantId, A));
        await tx.delete(usuario).where(eq(usuario.tenantId, A));
        await tx.delete(recurso).where(eq(recurso.tenantId, A));
        await tx.delete(area).where(eq(area.tenantId, A));
        await tx.delete(sede).where(eq(sede.tenantId, A));
        await tx.delete(tenant).where(eq(tenant.id, A));
      });
      await bd(B, async (tx) => {
        await tx.delete(sede).where(eq(sede.tenantId, B));
        await tx.delete(tenant).where(eq(tenant.id, B));
      });
    } finally {
      await app.close();
      redis.disconnect();
      await dueno.end();
    }
  });

  it('sin permiso: 403 en todos los endpoints de administración', async () => {
    const cookie = await entrar(recep.email);
    const rutas: ['GET' | 'POST' | 'PATCH', string][] = [
      ['GET', '/sedes'],
      ['GET', `/sedes/${sede1}`],
      ['POST', '/sedes'],
      ['PATCH', `/sedes/${sede1}`],
      ['POST', `/sedes/${sede1}/activar`],
      ['POST', `/sedes/${sede1}/desactivar`],
      ['GET', `/sedes/${sede1}/areas`],
      ['POST', `/sedes/${sede1}/areas`],
      ['PATCH', `/sedes/${sede1}/areas/${randomUUID()}`],
      ['GET', `/sedes/${sede1}/recursos`],
      ['POST', `/sedes/${sede1}/recursos`],
      ['PATCH', `/sedes/${sede1}/recursos/${randomUUID()}`],
    ];
    for (const [m, url] of rutas) {
      const r = await peticion(m, url, cookie, m === 'GET' ? undefined : {});
      expect(r.statusCode, `${m} ${url}`).toBe(403);
      expect(r.json()).toMatchObject({ codigo: 'ACCESO_DENEGADO' });
    }
  });

  describe('sedes', () => {
    let nueva = '';
    it('crea (con auditoría), valida y rechaza duplicados', async () => {
      const cuerpo = {
        codigo: 'S3',
        nombre: 'Tercera',
        zonaHoraria: 'America/Mexico_City',
        monedaBase: 'USD',
        telefono: '664 000 0000',
      };
      const r = await peticion('POST', '/sedes', cookieAdmin, cuerpo);
      expect(r.statusCode).toBe(201);
      nueva = r.json<{ id: string }>().id;
      expect(r.json()).toMatchObject({ codigo: 'S3', activa: true, monedaBase: 'USD' });

      for (const malo of [
        { ...cuerpo, codigo: 'S4', zonaHoraria: 'Marte/Olympus' },
        { ...cuerpo, codigo: 'S4', zonaHoraria: 'tijuana' },
        { ...cuerpo, codigo: 'S4', monedaBase: 'EUR' },
        { ...cuerpo, codigo: 'S4', extra: 1 },
      ]) {
        const v = await peticion('POST', '/sedes', cookieAdmin, malo);
        expect(v.statusCode).toBe(400);
        expect(v.json()).toMatchObject({ codigo: 'VALIDACION' });
      }
      const dup = await peticion('POST', '/sedes', cookieAdmin, cuerpo);
      expect(dup.statusCode).toBe(409);
      expect(dup.json()).toMatchObject({ codigo: 'CONFLICTO' });

      const ev = await eventos('sede');
      expect(ev.map((e) => e.accion)).toContain('crear');
    });

    it('lista (incluye inactivas), obtiene y edita con antes/despues solo de lo cambiado', async () => {
      const lista = await peticion('GET', '/sedes', cookieAdmin);
      expect(lista.json<{ codigo: string }[]>().map((s) => s.codigo)).toEqual(['S1', 'S2', 'S3']);
      expect((await peticion('GET', `/sedes/${nueva}`, cookieAdmin)).json()).toMatchObject({
        nombre: 'Tercera',
      });
      expect((await peticion('GET', `/sedes/${randomUUID()}`, cookieAdmin)).statusCode).toBe(404);
      expect((await peticion('GET', '/sedes/no-es-uuid', cookieAdmin)).statusCode).toBe(400);

      const p = await peticion('PATCH', `/sedes/${nueva}`, cookieAdmin, {
        nombre: 'Tercera sede',
        zonaHoraria: 'America/Tijuana',
      });
      expect(p.statusCode).toBe(200);
      expect(p.json()).toMatchObject({ nombre: 'Tercera sede', version: 2 });
      const bad = await peticion('PATCH', `/sedes/${nueva}`, cookieAdmin, { zonaHoraria: 'X/Y' });
      expect(bad.statusCode).toBe(400);
      const choque = await peticion('PATCH', `/sedes/${nueva}`, cookieAdmin, { codigo: 'S1' });
      expect(choque.statusCode).toBe(409);

      const ev = (await eventos('sede')).find((e) => e.accion === 'actualizar');
      expect(ev?.antes).toEqual({ nombre: 'Tercera', zonaHoraria: 'America/Mexico_City' });
      expect(ev?.despues).toEqual({ nombre: 'Tercera sede', zonaHoraria: 'America/Tijuana' });
    });

    it('RLS: no ve ni modifica sedes de otro tenant', async () => {
      expect((await peticion('GET', `/sedes/${sedeB}`, cookieAdmin)).statusCode).toBe(404);
      expect(
        (await peticion('PATCH', `/sedes/${sedeB}`, cookieAdmin, { nombre: 'x' })).statusCode,
      ).toBe(404);
      expect((await peticion('POST', `/sedes/${sedeB}/desactivar`, cookieAdmin)).statusCode).toBe(
        404,
      );
      expect(
        (
          await peticion('POST', `/sedes/${sedeB}/areas`, cookieAdmin, {
            nombre: 'x',
            tipo: 'consulta',
          })
        ).statusCode,
      ).toBe(404);
    });

    it('desactivar: no la última activa; invalida los permisos de todo el tenant', async () => {
      // admin2 trabaja en sede 2 (y su caché de permisos queda armada)
      const cookie2 = await entrar(admin2.email);
      await peticion('POST', '/auth/sede-activa', cookie2, { sedeId: sede2 });
      const antes = (await peticion('GET', '/auth/yo', cookie2)).json<{
        sedeActiva: { id: string } | null;
        sedes: unknown[];
      }>();
      expect(antes.sedeActiva?.id).toBe(sede2);
      expect(antes.sedes).toHaveLength(3);

      expect((await peticion('POST', `/sedes/${nueva}/desactivar`, cookieAdmin)).statusCode).toBe(
        200,
      );
      expect((await peticion('POST', `/sedes/${sede2}/desactivar`, cookieAdmin)).statusCode).toBe(
        200,
      );
      const despues = (await peticion('GET', '/auth/yo', cookie2)).json<{
        sedeActiva: { id: string } | null;
        sedes: { id: string }[];
      }>();
      expect(despues.sedeActiva).toBeNull();
      expect(despues.sedes.map((s) => s.id)).toEqual([sede1]);

      // ya queda solo sede1: no se puede desactivar
      const ultima = await peticion('POST', `/sedes/${sede1}/desactivar`, cookieAdmin);
      expect(ultima.statusCode).toBe(409);
      expect(ultima.json()).toMatchObject({ codigo: 'SEDE_UNICA_ACTIVA' });

      // reactivar devuelve la sede a quien tiene rol en todas
      expect((await peticion('POST', `/sedes/${sede2}/activar`, cookieAdmin)).statusCode).toBe(200);
      const vuelve = (await peticion('GET', '/auth/yo', cookie2)).json<{ sedes: unknown[] }>();
      expect(vuelve.sedes).toHaveLength(2);
      const acciones = (await eventos('sede')).map((e) => e.accion);
      expect(acciones).toEqual(expect.arrayContaining(['desactivar', 'activar']));
    });
  });

  describe('áreas y recursos', () => {
    let areaId = '';
    let areaOtraSede = '';
    let recursoId = '';

    it('áreas: crea, lista, edita; nombre único por sede; área de otra sede no sirve', async () => {
      const r = await peticion('POST', `/sedes/${sede1}/areas`, cookieAdmin, {
        nombre: 'Consulta externa',
        tipo: 'consulta',
      });
      expect(r.statusCode).toBe(201);
      areaId = r.json<{ id: string }>().id;
      const otra = await peticion('POST', `/sedes/${sede2}/areas`, cookieAdmin, {
        nombre: 'Consulta externa', // mismo nombre en otra sede: sí
        tipo: 'consulta',
      });
      expect(otra.statusCode).toBe(201);
      areaOtraSede = otra.json<{ id: string }>().id;

      const dup = await peticion('POST', `/sedes/${sede1}/areas`, cookieAdmin, {
        nombre: 'Consulta externa',
        tipo: 'imagen',
      });
      expect(dup.statusCode).toBe(409);
      expect(
        (
          await peticion('POST', `/sedes/${sede1}/areas`, cookieAdmin, {
            nombre: 'X',
            tipo: 'otro',
          })
        ).statusCode,
      ).toBe(400);
      expect(
        (
          await peticion('POST', `/sedes/${randomUUID()}/areas`, cookieAdmin, {
            nombre: 'X',
            tipo: 'consulta',
          })
        ).statusCode,
      ).toBe(404);

      expect(
        (await peticion('GET', `/sedes/${sede1}/areas`, cookieAdmin)).json<unknown[]>(),
      ).toHaveLength(1);
      const p = await peticion('PATCH', `/sedes/${sede1}/areas/${areaId}`, cookieAdmin, {
        centroCostos: 'CC-1',
      });
      expect(p.json()).toMatchObject({ centroCostos: 'CC-1' });
      // el área de la sede 2 no se edita por la ruta de la sede 1
      expect(
        (
          await peticion('PATCH', `/sedes/${sede1}/areas/${areaOtraSede}`, cookieAdmin, {
            centroCostos: 'x',
          })
        ).statusCode,
      ).toBe(404);
      expect((await eventos('area')).map((e) => e.accion)).toEqual([
        'crear',
        'crear',
        'actualizar',
      ]);
    });

    it('recursos: crea, valida el área, nombre único, edita y desactiva', async () => {
      const r = await peticion('POST', `/sedes/${sede1}/recursos`, cookieAdmin, {
        areaId,
        tipo: 'consultorio',
        nombre: 'Consultorio 1',
      });
      expect(r.statusCode).toBe(201);
      recursoId = r.json<{ id: string }>().id;
      expect(r.json()).toMatchObject({ activo: true, tipo: 'consultorio' });

      const ajena = await peticion('POST', `/sedes/${sede1}/recursos`, cookieAdmin, {
        areaId: areaOtraSede,
        tipo: 'sala',
        nombre: 'Sala',
      });
      expect(ajena.statusCode).toBe(400);
      expect(ajena.json()).toMatchObject({ codigo: 'VALIDACION' });
      const dup = await peticion('POST', `/sedes/${sede1}/recursos`, cookieAdmin, {
        areaId,
        tipo: 'sala',
        nombre: 'Consultorio 1',
      });
      expect(dup.statusCode).toBe(409);
      expect(
        (
          await peticion('POST', `/sedes/${sede1}/recursos`, cookieAdmin, {
            areaId,
            tipo: 'cama',
            nombre: 'C',
          })
        ).statusCode,
      ).toBe(400);

      const mover = await peticion('PATCH', `/sedes/${sede1}/recursos/${recursoId}`, cookieAdmin, {
        areaId: areaOtraSede,
      });
      expect(mover.statusCode).toBe(400);
      const off = await peticion('PATCH', `/sedes/${sede1}/recursos/${recursoId}`, cookieAdmin, {
        activo: false,
      });
      expect(off.json()).toMatchObject({ activo: false });
      expect(
        (
          await peticion('PATCH', `/sedes/${sede2}/recursos/${recursoId}`, cookieAdmin, {
            activo: true,
          })
        ).statusCode,
      ).toBe(404);

      const lista = await peticion('GET', `/sedes/${sede1}/recursos`, cookieAdmin);
      expect(lista.json<{ nombre: string; activo: boolean }[]>()).toMatchObject([
        { nombre: 'Consultorio 1', activo: false },
      ]);
      const ev = (await eventos('recurso')).find((e) => e.accion === 'actualizar');
      expect(ev).toMatchObject({ antes: { activo: true }, despues: { activo: false } });
    });
  });
});

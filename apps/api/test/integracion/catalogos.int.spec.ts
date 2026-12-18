/**
 * Catálogos contra PostgreSQL real: EXCLUDE de vigencias, RLS, grants y precioDe; y E2E HTTP de los
 * endpoints de lectura (AppModule + Fastify inject). Tenants, usuarios y claves Redis aleatorios, borrados al final.
 */
import { randomUUID } from 'node:crypto';

import { type NestFastifyApplication, FastifyAdapter } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { aCadena } from '@medic/shared';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Redis } from 'ioredis';
import { generateSecret, generateSync } from 'otplib';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../../src/app.module.js';
import { CatalogosService } from '../../src/modulos/catalogos/index.js';
import {
  especialidad,
  listaPrecio,
  precio,
  servicio,
  tasaImpuesto,
} from '../../src/modulos/catalogos/infra/tablas.js';
import { cifrar } from '../../src/modulos/identidad/infra/cifrado-totp.js';
import { hashearContrasena } from '../../src/modulos/identidad/infra/contrasenas.js';
import { rol, sesion, usuario, usuarioRol } from '../../src/modulos/identidad/infra/tablas.js';
import { sede, tenant } from '../../src/modulos/organizacion/infra/tablas.js';
import { conTransaccion } from '../../src/plataforma/bd/transaccion.js';
import { cargarConfig } from '../../src/plataforma/config/config.js';
import { ClsService } from 'nestjs-cls';
import { configurarAppHttp } from '../../src/plataforma/http/configurar-app.js';
import { limpiarAuditoria } from './auditoria-ayuda.js';

const hay = Boolean(
  process.env['DATABASE_URL'] &&
  process.env['DATABASE_URL_MIGRACIONES'] &&
  process.env['REDIS_URL'],
);
if (!hay) console.warn('Integración catalogos omitida: faltan DATABASE_URL*, REDIS_URL');

const CONTRASENA = 'Contrasena-De-Prueba-123';
const H = { 'x-requested-with': 'test', 'content-type': 'application/json' };

describe.skipIf(!hay)('catalogos', () => {
  const slug = `c${randomUUID().slice(0, 8)}`;
  const A = randomUUID();
  const B = randomUUID(); // segundo tenant, solo para RLS
  const sede1 = randomUUID();
  const sedeB = randomUUID();
  const svc = randomUUID();
  const lista = randomUUID();
  const listaUsd = randomUUID();
  const medico = randomUUID();
  const admin = { id: randomUUID(), email: `adm-${randomUUID().slice(0, 6)}@prueba.local` };
  const recep = { id: randomUUID(), email: `rec-${randomUUID().slice(0, 6)}@prueba.local` };
  const secretos = new Map([admin, recep].map((u) => [u.email, generateSecret()]));

  let app: NestFastifyApplication;
  let dueno: pg.Pool;
  let pApp: pg.Pool;
  let redis: Redis;
  let prefijo: string;
  let n = 0;
  const bd = <T>(t: string, fn: Parameters<typeof conTransaccion<T>>[2]) =>
    conTransaccion(drizzle(dueno), t, fn);
  const bdApp = <T>(t: string, fn: Parameters<typeof conTransaccion<T>>[2]) =>
    conTransaccion(drizzle(pApp), t, fn);

  const valores = (o: Partial<typeof precio.$inferInsert>) => ({
    tenantId: A,
    listaPrecioId: lista,
    servicioId: svc,
    monto: '100.00',
    vigenteDesde: '2026-01-01',
    ...o,
  });
  const insertarPrecio = (o: Partial<typeof precio.$inferInsert>) =>
    bd(A, (tx) => tx.insert(precio).values(valores(o)));
  const limpiarPrecios = () => bd(A, (tx) => tx.delete(precio).where(eq(precio.tenantId, A)));
  const choque = { cause: { code: '23P01' } }; // exclusion_violation

  const ip = () =>
    `10.${String(Date.now() % 250)}.${String(n++ % 250)}.${String(Math.floor(Math.random() * 250))}`;
  const cookieDe = (r: { headers: Record<string, unknown> }) => {
    const sc = r.headers['set-cookie'];
    return /^sesion=([^;]*)/.exec(Array.isArray(sc) ? String(sc[0]) : String(sc))?.[1] ?? '';
  };
  const get = (url: string, cookie: string) =>
    app.inject({
      method: 'GET',
      url: `/api/v1${url}`,
      headers: { ...H, cookie: `sesion=${cookie}`, 'x-forwarded-for': ip() },
    });
  const entrar = async (email: string) => {
    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { ...H, 'x-forwarded-for': ip() },
      payload: { tenant: slug, email, contrasena: CONTRASENA },
    });
    expect(login.statusCode).toBe(200);
    const v = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/2fa/verificar',
      headers: { ...H, cookie: `sesion=${cookieDe(login)}`, 'x-forwarded-for': ip() },
      payload: { codigo: generateSync({ secret: secretos.get(email)! }) },
    });
    expect(v.statusCode).toBe(200);
    return cookieDe(v);
  };

  beforeAll(async () => {
    const config = cargarConfig({ ...process.env, LOG_NIVEL: 'error' });
    prefijo = config.redis.prefijo;
    dueno = new pg.Pool({ connectionString: process.env['DATABASE_URL_MIGRACIONES'], max: 2 });
    pApp = new pg.Pool({ connectionString: process.env['DATABASE_URL'], max: 2 });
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
    const nuevaSede = (id: string, tenantId: string) => ({
      id,
      tenantId,
      codigo: 'S1',
      nombre: 'Sede',
      zonaHoraria: 'America/Tijuana',
      monedaBase: 'MXN',
    });
    await bd(A, (tx) => tx.insert(sede).values(nuevaSede(sede1, A)));
    await bd(B, (tx) => tx.insert(sede).values(nuevaSede(sedeB, B)));
    await bd(A, async (tx) => {
      await tx.insert(servicio).values({
        id: svc,
        tenantId: A,
        codigo: 'consulta',
        nombreEs: 'Consulta',
        tipo: 'consulta',
      });
      await tx.insert(listaPrecio).values([
        { id: lista, tenantId: A, codigo: 'mxn', nombre: 'MXN', moneda: 'MXN' },
        { id: listaUsd, tenantId: A, codigo: 'usd', nombre: 'USD', moneda: 'USD' },
      ]);
      const hash = await hashearContrasena(CONTRASENA);
      const roles = new Map((await tx.select().from(rol)).map((r) => [r.codigo, r.id]));
      for (const [u, codigo] of [
        [admin, 'administrador'],
        [recep, 'recepcion'],
      ] as const) {
        await tx.insert(usuario).values({
          id: u.id,
          tenantId: A,
          email: u.email,
          nombre: 'Prueba',
          apellidos: 'Catalogos',
          passwordHash: hash,
          totpActivo: true,
          totpSecretoCifrado: cifrar(secretos.get(u.email)!, config.totpClaveCifrado),
        });
        await tx
          .insert(usuarioRol)
          .values({ tenantId: A, usuarioId: u.id, rolId: roles.get(codigo)!, sedeId: sede1 });
      }
    });
    await bd(B, (tx) =>
      tx.insert(especialidad).values({ tenantId: B, codigo: 'x', nombreEs: 'Otra' }),
    );
  });

  afterAll(async () => {
    try {
      const sesiones = await bd(A, (tx) =>
        tx.select({ id: sesion.id, h: sesion.tokenHash }).from(sesion),
      );
      await redis.del(
        ...sesiones.flatMap((s) => [
          `${prefijo}:sesion:${s.h}`,
          `${prefijo}:sesion-actividad:${s.id}`,
          `${prefijo}:limite:api:${s.id}`,
          `${prefijo}:limite:2fa:${s.id}`,
          ...[0, 1].map((v) => `${prefijo}:permisos:${s.id}:${String(v)}`),
        ]),
        ...[admin, recep].map((u) => `${prefijo}:permisos-version:${u.id}`),
      );
      await limpiarAuditoria(dueno, A, B);
      await bd(A, async (tx) => {
        await tx.delete(sesion).where(eq(sesion.tenantId, A));
        await tx.delete(usuarioRol).where(eq(usuarioRol.tenantId, A));
        await tx.delete(usuario).where(eq(usuario.tenantId, A));
        await tx.delete(precio).where(eq(precio.tenantId, A));
        await tx.delete(tasaImpuesto).where(eq(tasaImpuesto.tenantId, A));
        await tx.delete(listaPrecio).where(eq(listaPrecio.tenantId, A));
        await tx.delete(servicio).where(eq(servicio.tenantId, A));
        await tx.delete(sede).where(eq(sede.tenantId, A));
        await tx.delete(tenant).where(eq(tenant.id, A));
      });
      await bd(B, async (tx) => {
        await tx.delete(especialidad).where(eq(especialidad.tenantId, B));
        await tx.delete(sede).where(eq(sede.tenantId, B));
        await tx.delete(tenant).where(eq(tenant.id, B));
      });
    } finally {
      await app.close();
      redis.disconnect();
      await Promise.allSettled([dueno.end(), pApp.end()]);
    }
  });

  describe('EXCLUDE de vigencias de precio', () => {
    it('rechaza traslapes (general, con médico y con sede) y acepta contiguos', async () => {
      await limpiarPrecios();
      await insertarPrecio({ vigenteDesde: '2026-01-01', vigenteHasta: '2026-06-30' });
      // medico_id y sede_id null: el coalesce hace que NULL choque con NULL
      await expect(insertarPrecio({ vigenteDesde: '2026-06-30' })).rejects.toMatchObject(choque);
      await expect(insertarPrecio({ vigenteDesde: '2026-03-01' })).rejects.toMatchObject(choque);
      await insertarPrecio({ vigenteDesde: '2026-07-01', vigenteHasta: '2026-12-31' }); // contiguo
      await expect(insertarPrecio({ vigenteDesde: '2026-12-31' })).rejects.toMatchObject(choque);
      await insertarPrecio({ vigenteDesde: '2027-01-01' }); // abierta
      await expect(insertarPrecio({ vigenteDesde: '2030-01-01' })).rejects.toMatchObject(choque);

      // misma vigencia en otra combinación: sí se puede
      await insertarPrecio({ sedeId: sede1, vigenteDesde: '2026-03-01' });
      await insertarPrecio({ medicoId: medico, vigenteDesde: '2026-03-01' });
      await insertarPrecio({ medicoId: medico, sedeId: sede1, vigenteDesde: '2026-03-01' });
      await expect(
        insertarPrecio({ sedeId: sede1, vigenteDesde: '2026-04-01' }),
      ).rejects.toMatchObject(choque);
      await insertarPrecio({ listaPrecioId: listaUsd, monto: '5.00', vigenteDesde: '2026-03-01' });
    });

    it('CHECK de vigencia y monto', async () => {
      await expect(
        insertarPrecio({ sedeId: sede1, vigenteDesde: '2040-02-01', vigenteHasta: '2040-01-01' }),
      ).rejects.toMatchObject({ cause: { code: '23514' } });
      await expect(
        insertarPrecio({ sedeId: sede1, vigenteDesde: '2041-01-01', monto: '-1' }),
      ).rejects.toMatchObject({ cause: { code: '23514' } });
    });
  });

  describe('EXCLUDE y CHECK de tasa_impuesto', () => {
    const tasa = (o: Partial<typeof tasaImpuesto.$inferInsert>) =>
      bd(A, (tx) =>
        tx.insert(tasaImpuesto).values({
          tenantId: A,
          categoriaFiscal: 'insumo',
          tipoFactor: 'Tasa',
          tasa: '0.080000',
          vigenteDesde: '2026-01-01',
          ...o,
        }),
      );

    it('rechaza traslapes (incluida sede null) y acepta contiguos y otras sedes', async () => {
      await tasa({ vigenteHasta: '2026-12-31' });
      await expect(tasa({ vigenteDesde: '2026-12-31' })).rejects.toMatchObject(choque);
      await tasa({ vigenteDesde: '2027-01-01', tasa: '0.160000' });
      await tasa({ sedeId: sede1 }); // por sede no choca con la general
      await expect(tasa({ sedeId: sede1, vigenteDesde: '2026-05-01' })).rejects.toMatchObject(
        choque,
      );
      await tasa({ categoriaFiscal: 'medicamento' });
    });

    it('Exento exige tasa null; Tasa exige tasa en [0, 1]', async () => {
      const malo = { cause: { code: '23514' } };
      await expect(
        tasa({ categoriaFiscal: 'otro', tipoFactor: 'Exento', tasa: '0.000000' }),
      ).rejects.toMatchObject(malo);
      await expect(
        tasa({ categoriaFiscal: 'otro', tipoFactor: 'Tasa', tasa: null }),
      ).rejects.toMatchObject(malo);
      await expect(tasa({ categoriaFiscal: 'otro', tasa: '1.500000' })).rejects.toMatchObject(malo);
      await tasa({ categoriaFiscal: 'servicio_medico', tipoFactor: 'Exento', tasa: null });
    });
  });

  describe('RLS y grants', () => {
    it('un tenant no ve datos de otro; sin tenant no ve nada', async () => {
      expect((await bdApp(A, (tx) => tx.select().from(especialidad))).map((e) => e.codigo)).toEqual(
        [],
      );
      expect((await bdApp(B, (tx) => tx.select().from(especialidad))).map((e) => e.codigo)).toEqual(
        ['x'],
      );
      expect(await bdApp(B, (tx) => tx.select().from(precio))).toHaveLength(0);
      expect((await bdApp(A, (tx) => tx.select().from(precio))).length).toBeGreaterThan(0);
      expect(
        await conTransaccion(drizzle(pApp), undefined, (tx) => tx.select().from(servicio)),
      ).toHaveLength(0);
    });

    it('un tenant no puede escribir filas de otro', async () => {
      await expect(
        bdApp(B, (tx) =>
          tx.insert(especialidad).values({ tenantId: A, codigo: 'z', nombreEs: 'Z' }),
        ),
      ).rejects.toMatchObject({ cause: { code: '42501' } });
    });

    it('medic_app no puede borrar (permiso denegado) pero sí leer, insertar y actualizar', async () => {
      for (const t of [especialidad, servicio, listaPrecio, precio, tasaImpuesto])
        await expect(bdApp(A, (tx) => tx.delete(t))).rejects.toMatchObject({
          cause: { code: '42501' },
        });
      await bdApp(A, (tx) =>
        tx.update(servicio).set({ activo: false }).where(eq(servicio.id, svc)),
      );
      await bdApp(A, (tx) => tx.update(servicio).set({ activo: true }).where(eq(servicio.id, svc)));
    });
  });

  describe('precioDe', () => {
    const cat = () => app.get(CatalogosService);
    const cls = () => app.get(ClsService);
    // el servicio usa el tenant del contexto de la petición
    const como = <T>(fn: () => Promise<T>) =>
      cls().run(() => {
        cls().set('tenantId', A);
        return fn();
      });
    const monto = async (o: Parameters<CatalogosService['precioDe']>[0]) => {
      const d = await como(() => cat().precioDe(o));
      return d && `${aCadena(d)} ${d.moneda}`;
    };

    it('resuelve el más específico vigente en la fecha y en la moneda de la lista', async () => {
      await limpiarPrecios();
      await insertarPrecio({
        monto: '100.00',
        vigenteDesde: '2026-01-01',
        vigenteHasta: '2026-06-30',
      });
      await insertarPrecio({ monto: '120.00', vigenteDesde: '2026-07-01' });
      await insertarPrecio({ monto: '110.00', sedeId: sede1, vigenteDesde: '2026-01-01' });
      await insertarPrecio({
        monto: '130.00',
        medicoId: medico,
        sedeId: sede1,
        vigenteDesde: '2026-01-01',
      });
      await insertarPrecio({ listaPrecioId: listaUsd, monto: '7.50', vigenteDesde: '2026-01-01' });
      const base = { listaPrecioId: lista, servicioId: svc };
      expect(await monto({ ...base, fecha: '2026-06-30' })).toBe('100.00 MXN');
      expect(await monto({ ...base, fecha: '2026-07-01' })).toBe('120.00 MXN');
      expect(await monto({ ...base, sedeId: sede1, fecha: '2026-07-01' })).toBe('110.00 MXN');
      expect(await monto({ ...base, sedeId: sede1, medicoId: medico, fecha: '2026-07-01' })).toBe(
        '130.00 MXN',
      );
      expect(await monto({ ...base, fecha: '2025-12-31' })).toBeNull();
      expect(await monto({ ...base, listaPrecioId: listaUsd, fecha: '2026-07-01' })).toBe(
        '7.50 USD',
      );
    });

    it('tasaDe devuelve la tasa de la sede o la general', async () => {
      const t = await como(() =>
        cat().tasaDe({ sedeId: sede1, categoriaFiscal: 'insumo', fecha: '2026-06-01' }),
      );
      expect(t).toEqual({ tipoFactor: 'Tasa', tasa: '0.080000' });
      const e = await como(() =>
        cat().tasaDe({ sedeId: sede1, categoriaFiscal: 'servicio_medico', fecha: '2026-06-01' }),
      );
      expect(e).toEqual({ tipoFactor: 'Exento', tasa: null });
      expect(
        await como(() =>
          cat().tasaDe({ sedeId: sede1, categoriaFiscal: 'otro', fecha: '2026-06-01' }),
        ),
      ).toBeNull();
    });
  });

  describe('HTTP', () => {
    it('administrador lee servicios, listas y precio (monto como string)', async () => {
      const cookie = await entrar(admin.email);
      const servicios = await get('/catalogos/servicios', cookie);
      expect(servicios.statusCode).toBe(200);
      expect(servicios.json<{ codigo: string }[]>().map((s) => s.codigo)).toEqual(['consulta']);
      const listas = await get('/catalogos/listas-precio', cookie);
      expect(listas.json<{ codigo: string }[]>().map((l) => l.codigo)).toEqual(['mxn', 'usd']);

      const q = `servicioId=${svc}&listaPrecioId=${lista}`;
      const r = await get(`/catalogos/precio?${q}&sedeId=${sede1}&fecha=2026-07-01`, cookie);
      expect(r.statusCode).toBe(200);
      expect(r.json()).toEqual({ fecha: '2026-07-01', precio: { monto: '110.00', moneda: 'MXN' } });
      // sin fecha: hoy en la zona de la sede (hay un precio abierto desde 2026-07-01)
      const hoy = await get(`/catalogos/precio?${q}`, cookie);
      expect(hoy.json<{ fecha: string }>().fecha).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      const sin = await get(`/catalogos/precio?${q}&fecha=2000-01-01`, cookie);
      expect(sin.json()).toEqual({ fecha: '2000-01-01', precio: null });
      const mala = await get('/catalogos/precio?servicioId=x&listaPrecioId=y', cookie);
      expect(mala.statusCode).toBe(400);
    });

    it('recepción sin permisos de catálogos: 403', async () => {
      const cookie = await entrar(recep.email);
      for (const url of [
        '/catalogos/servicios',
        '/catalogos/listas-precio',
        `/catalogos/precio?servicioId=${svc}&listaPrecioId=${lista}`,
      ]) {
        const r = await get(url, cookie);
        expect(r.statusCode).toBe(403);
        expect(r.json()).toMatchObject({ codigo: 'ACCESO_DENEGADO' });
      }
    });
  });
});

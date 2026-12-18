/**
 * E2E de permisos y sede activa: AppModule real + Fastify (inject) contra PostgreSQL y Redis del entorno.
 * Tenant, usuarios y claves Redis son aleatorios y se borran al final.
 */
import { randomUUID } from 'node:crypto';

import { type NestFastifyApplication, FastifyAdapter } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { and, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Redis } from 'ioredis';
import { generateSecret, generateSync } from 'otplib';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../../src/app.module.js';
import { PermisosService } from '../../src/modulos/identidad/index.js';
import { cifrar } from '../../src/modulos/identidad/infra/cifrado-totp.js';
import { hashearContrasena } from '../../src/modulos/identidad/infra/contrasenas.js';
import { rol, sesion, usuario, usuarioRol } from '../../src/modulos/identidad/infra/tablas.js';
import { sede, tenant } from '../../src/modulos/organizacion/infra/tablas.js';
import { conTransaccion } from '../../src/plataforma/bd/transaccion.js';
import { cargarConfig } from '../../src/plataforma/config/config.js';
import { configurarAppHttp } from '../../src/plataforma/http/configurar-app.js';
import { limpiarAuditoria } from './auditoria-ayuda.js';

const hay = Boolean(
  process.env['DATABASE_URL'] &&
  process.env['DATABASE_URL_MIGRACIONES'] &&
  process.env['REDIS_URL'],
);
if (!hay) console.warn('Integración permisos omitida: faltan DATABASE_URL*, REDIS_URL');

const CONTRASENA = 'Contrasena-De-Prueba-123';
const H = { 'x-requested-with': 'test', 'content-type': 'application/json' };

interface Yo {
  sedeActiva: { id: string; codigo: string } | null;
  sedes: { id: string }[];
  roles: string[];
  permisos: string[];
  descuentoMaxPct: string;
}

describe.skipIf(!hay)('permisos y sede activa (E2E)', () => {
  const slug = `p${randomUUID().slice(0, 8)}`;
  const tenantId = randomUUID();
  const sede1 = randomUUID();
  const sede2 = randomUUID();
  const mk = (l: string) => ({
    id: randomUUID(),
    email: `${l}-${randomUUID().slice(0, 6)}@prueba.local`,
  });
  const A = mk('a'); // administrador en todas las sedes
  const B = mk('b'); // recepcion solo en sede 1
  const C = mk('c'); // medico en sede 1, gerente_sede en sede 2
  const secretos = new Map([A, B, C].map((u) => [u.email, generateSecret()]));

  let app: NestFastifyApplication;
  let dueno: pg.Pool;
  let redis: Redis;
  let prefijo: string;
  let n = 0;
  const ip = () =>
    `10.${String(Date.now() % 250)}.${String(n++ % 250)}.${String(Math.floor(Math.random() * 250))}`;
  const bd = <T>(fn: Parameters<typeof conTransaccion<T>>[2]) =>
    conTransaccion(drizzle(dueno), tenantId, fn);

  const cookieDe = (r: { headers: Record<string, unknown> }) => {
    const sc = r.headers['set-cookie'];
    return /^sesion=([^;]*)/.exec(Array.isArray(sc) ? String(sc[0]) : String(sc))?.[1] ?? '';
  };
  const peticion = (metodo: 'GET' | 'POST', url: string, cookie?: string, payload?: object) =>
    app.inject({
      method: metodo,
      url: `/api/v1${url}`,
      headers: { ...H, ...(cookie && { cookie: `sesion=${cookie}` }), 'x-forwarded-for': ip() },
      ...(payload && { payload }),
    });
  const login = async (email: string) => {
    const l = await peticion('POST', '/auth/login', undefined, {
      tenant: slug,
      email,
      contrasena: CONTRASENA,
    });
    expect(l.statusCode).toBe(200);
    return cookieDe(l);
  };
  const entrar = async (email: string) => {
    // el anti-replay impediría reutilizar el mismo paso TOTP de 30 s
    await bd((tx) =>
      tx.update(usuario).set({ totpUltimoPaso: null }).where(eq(usuario.email, email)),
    );
    const v = await peticion('POST', '/auth/2fa/verificar', await login(email), {
      codigo: generateSync({ secret: secretos.get(email)! }),
    });
    expect(v.statusCode).toBe(200);
    return cookieDe(v);
  };
  const yo = async (cookie: string) => (await peticion('GET', '/auth/yo', cookie)).json<Yo>();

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

    const hash = await hashearContrasena(CONTRASENA);
    await conTransaccion(drizzle(dueno), tenantId, (tx) =>
      tx.insert(tenant).values({ id: tenantId, nombre: `T ${slug}`, slug }),
    );
    await bd(async (tx) => {
      await tx.insert(sede).values(
        [
          [sede1, 'S1'],
          [sede2, 'S2'],
        ].map(([id, codigo]) => ({
          id: id!,
          tenantId,
          codigo: codigo!,
          nombre: `Sede ${codigo!}`,
          zonaHoraria: 'America/Tijuana',
          monedaBase: 'MXN',
        })),
      );
      for (const u of [A, B, C])
        await tx.insert(usuario).values({
          id: u.id,
          tenantId,
          email: u.email,
          nombre: 'Prueba',
          apellidos: 'Permisos',
          passwordHash: hash,
          totpActivo: true,
          totpSecretoCifrado: cifrar(secretos.get(u.email)!, config.totpClaveCifrado),
        });
      const roles = new Map((await tx.select().from(rol)).map((r) => [r.codigo, r.id]));
      const asignar = (u: { id: string }, codigo: string, sedeId: string | null) =>
        tx
          .insert(usuarioRol)
          .values({ tenantId, usuarioId: u.id, rolId: roles.get(codigo)!, sedeId });
      await asignar(A, 'administrador', null);
      await asignar(B, 'recepcion', sede1);
      await asignar(C, 'medico', sede1);
      await asignar(C, 'gerente_sede', sede2);
    });
  });

  afterAll(async () => {
    try {
      const sesiones = await bd((tx) =>
        tx.select({ id: sesion.id, h: sesion.tokenHash }).from(sesion),
      );
      const claves = sesiones.flatMap((s) => [
        `${prefijo}:sesion:${s.h}`,
        `${prefijo}:sesion-actividad:${s.id}`,
        `${prefijo}:limite:api:${s.id}`,
        `${prefijo}:limite:2fa:${s.id}`,
        ...[0, 1].map((v) => `${prefijo}:permisos:${s.id}:${String(v)}`),
      ]);
      claves.push(...[A, B, C].map((u) => `${prefijo}:permisos-version:${u.id}`));
      await redis.del(...claves);
      await limpiarAuditoria(dueno, tenantId);
      await bd(async (tx) => {
        await tx.delete(sesion).where(eq(sesion.tenantId, tenantId));
        await tx.delete(usuarioRol).where(eq(usuarioRol.tenantId, tenantId));
        await tx.delete(usuario).where(eq(usuario.tenantId, tenantId));
        await tx.delete(sede).where(eq(sede.tenantId, tenantId));
        await tx.delete(tenant).where(eq(tenant.id, tenantId));
      });
    } finally {
      await app.close();
      redis.disconnect();
      await dueno.end();
    }
  });

  it('sin sesión: 401; sesión con el 2FA pendiente: 403 SEGUNDO_FACTOR_REQUERIDO', async () => {
    const sin = await peticion('GET', '/sedes');
    expect(sin.statusCode).toBe(401);
    expect(sin.json()).toMatchObject({ codigo: 'NO_AUTENTICADO' });
    const pendiente = await peticion('GET', '/sedes', await login(C.email));
    expect(pendiente.statusCode).toBe(403);
    expect(pendiente.json()).toMatchObject({ codigo: 'SEGUNDO_FACTOR_REQUERIDO' });
    expect((await peticion('GET', '/auth/yo', await login(C.email))).statusCode).toBe(403);
  });

  it('/salud/vivo sigue siendo pública', async () => {
    expect((await app.inject({ method: 'GET', url: '/salud/vivo' })).statusCode).toBe(200);
  });

  it('administrador en todas las sedes: sin sede activa hasta elegir una', async () => {
    const cookie = await entrar(A.email);
    const cuerpo = await yo(cookie);
    expect(cuerpo.sedeActiva).toBeNull();
    expect(cuerpo.sedes.map((s) => s.id).sort()).toEqual([sede1, sede2].sort());
    expect(cuerpo.roles).toEqual(['administrador']);
    expect(cuerpo.permisos).toEqual([...cuerpo.permisos].sort());

    const sinSede = await peticion('GET', '/sedes', cookie);
    expect(sinSede.statusCode).toBe(403);
    expect(sinSede.json()).toMatchObject({ codigo: 'SEDE_ACTIVA_REQUERIDA' });

    const cambio = await peticion('POST', '/auth/sede-activa', cookie, { sedeId: sede1 });
    expect(cambio.statusCode).toBe(200);
    expect(cambio.json<Yo>().sedeActiva).toMatchObject({ id: sede1, codigo: 'S1' });
    const lista = await peticion('GET', '/sedes', cookie);
    expect(lista.statusCode).toBe(200);
    expect(lista.json<unknown[]>()).toHaveLength(2);

    // La sede activa se persiste en la BD
    const [fila] = await bd((tx) =>
      tx.select().from(sesion).where(eq(sesion.usuarioId, A.id)).limit(1),
    );
    expect(fila!.sedeActivaId).toBe(sede1);
    // Cuerpo inválido: 400
    expect((await peticion('POST', '/auth/sede-activa', cookie, { sedeId: 'x' })).statusCode).toBe(
      400,
    );
  });

  it('recepcion en una sola sede: sede activa automática, sin permiso para /sedes', async () => {
    const cookie = await entrar(B.email);
    const cuerpo = await yo(cookie);
    expect(cuerpo.sedeActiva).toMatchObject({ id: sede1 });
    expect(cuerpo.descuentoMaxPct).toBe('10.00');
    const lista = await peticion('GET', '/sedes', cookie);
    expect(lista.statusCode).toBe(403);
    expect(lista.json()).toMatchObject({ codigo: 'ACCESO_DENEGADO' });
    const otra = await peticion('POST', '/auth/sede-activa', cookie, { sedeId: sede2 });
    expect(otra.statusCode).toBe(403);
    expect(otra.json()).toMatchObject({ codigo: 'ACCESO_DENEGADO' });
  });

  it('roles distintos por sede: los permisos y el descuento cambian al cambiar de sede', async () => {
    const cookie = await entrar(C.email);
    expect((await yo(cookie)).sedeActiva).toBeNull();

    const en1 = (await peticion('POST', '/auth/sede-activa', cookie, { sedeId: sede1 })).json<Yo>();
    expect(en1.roles).toEqual(['medico']);
    expect(en1.permisos).not.toContain('caja.turno.ver_todos');
    expect(en1.descuentoMaxPct).toBe('0.00');

    const en2 = (await peticion('POST', '/auth/sede-activa', cookie, { sedeId: sede2 })).json<Yo>();
    expect(en2.roles).toEqual(['gerente_sede']);
    expect(en2.permisos).toContain('caja.turno.ver_todos');
    expect(en2.descuentoMaxPct).toBe('20.00');
    expect((await yo(cookie)).permisos).toContain('caja.turno.ver_todos');
  });

  it('invalidarPermisos: la caché sigue hasta invalidar; luego se ven los roles nuevos', async () => {
    const cookie = await entrar(C.email);
    await peticion('POST', '/auth/sede-activa', cookie, { sedeId: sede2 });
    expect((await yo(cookie)).permisos).toContain('caja.turno.ver_todos');

    await bd((tx) =>
      tx
        .delete(usuarioRol)
        .where(and(eq(usuarioRol.usuarioId, C.id), eq(usuarioRol.sedeId, sede2))),
    );
    expect((await yo(cookie)).permisos).toContain('caja.turno.ver_todos'); // aún en caché

    await app.get(PermisosService, { strict: false }).invalidarPermisos(C.id);
    const nuevo = await yo(cookie);
    expect(nuevo.permisos).not.toContain('caja.turno.ver_todos');
    expect(nuevo.roles).toEqual([]);
    expect(nuevo.sedeActiva).toBeNull(); // ya no tiene la sede 2
  });
});

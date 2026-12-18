/**
 * Entorno compartido de las pruebas de administración (usuarios y roles): AppModule real + Fastify (inject)
 * contra la BD y Redis del entorno. Dos tenants sintéticos con nombres aleatorios que se borran al final.
 */
import { createHash, randomUUID } from 'node:crypto';

import { type NestFastifyApplication, FastifyAdapter } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { and, eq, isNull, or, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Redis } from 'ioredis';
import { generateSecret, generateSync } from 'otplib';
import pg from 'pg';
import { expect } from 'vitest';

import { AppModule } from '../../src/app.module.js';
import { cifrar } from '../../src/modulos/identidad/infra/cifrado-totp.js';
import { hashearContrasena } from '../../src/modulos/identidad/infra/contrasenas.js';
import {
  rol,
  rolPermiso,
  sesion,
  usuario,
  usuarioRol,
} from '../../src/modulos/identidad/infra/tablas.js';
import { sede, tenant } from '../../src/modulos/organizacion/infra/tablas.js';
import { conTransaccion, type Tx } from '../../src/plataforma/bd/transaccion.js';
import { cargarConfig } from '../../src/plataforma/config/config.js';
import { configurarAppHttp } from '../../src/plataforma/http/configurar-app.js';
import { limpiarAuditoria } from './auditoria-ayuda.js';

export const hayEntorno = Boolean(
  process.env['DATABASE_URL'] &&
  process.env['DATABASE_URL_MIGRACIONES'] &&
  process.env['REDIS_URL'],
);
if (!hayEntorno)
  console.warn('Integración administración omitida: faltan DATABASE_URL*, REDIS_URL');

export const CONTRASENA = 'Contrasena-De-Prueba-123';
const H = { 'x-requested-with': 'test', 'content-type': 'application/json' };

// El dueño de la BD no está sujeto a RLS: hay que filtrar por tenant a mano (sistema o propio)
const visibles = (t: string) => or(isNull(rol.tenantId), eq(rol.tenantId, t));

export type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH';

export async function montarEntorno() {
  const sufijo = randomUUID().slice(0, 8);
  const slug = `u${sufijo}`;
  const slugB = `v${sufijo}`;
  const tenantId = randomUUID();
  const tenantBId = randomUUID();
  const sede1 = randomUUID();
  const sede2 = randomUUID();
  const sedeB = randomUUID();
  const secretos = new Map<string, string>();
  let n = 0;

  const config = cargarConfig({ ...process.env, LOG_NIVEL: 'error' });
  const prefijo = config.redis.prefijo;
  const dueno = new pg.Pool({ connectionString: process.env['DATABASE_URL_MIGRACIONES'], max: 2 });
  const redis = new Redis(config.redis.url);
  const bd = <T>(fn: (tx: Tx) => Promise<T>, t = tenantId) => conTransaccion(drizzle(dueno), t, fn);

  const modulo = await Test.createTestingModule({ imports: [AppModule.con(config)] }).compile();
  const app: NestFastifyApplication = await configurarAppHttp(
    modulo.createNestApplication<NestFastifyApplication>(new FastifyAdapter({ trustProxy: true }), {
      logger: false,
    }),
  );
  await app.init();
  await app.getHttpAdapter().getInstance().ready();

  // cada petición usa su propia IP: no comparte el límite por IP (trustProxy está activo)
  const ip = () =>
    `10.${String(Date.now() % 250)}.${String(n++ % 250)}.${String(Math.floor(Math.random() * 250))}`;

  const cookieDe = (r: { headers: Record<string, unknown> }) => {
    const sc = r.headers['set-cookie'];
    return /^sesion=([^;]*)/.exec(Array.isArray(sc) ? String(sc[0]) : String(sc))?.[1] ?? '';
  };
  const peticion = (metodo: Metodo, url: string, cookie?: string, payload?: object) =>
    app.inject({
      method: metodo,
      url: `/api/v1${url}`,
      headers: { ...H, ...(cookie && { cookie: `sesion=${cookie}` }), 'x-forwarded-for': ip() },
      ...(payload && { payload }),
    });

  /** Login sin 2FA; reinicia el límite por cuenta (5/min) para que los casos no se contaminen. */
  const login = async (email: string, contrasena = CONTRASENA, tenantSlug = slug) => {
    const hash = createHash('sha256').update(`${tenantSlug}:${email.toLowerCase()}`).digest('hex');
    await redis.del(`${prefijo}:limite:login-cuenta:${hash}`);
    return peticion('POST', '/auth/login', undefined, {
      tenant: tenantSlug,
      email,
      contrasena,
    });
  };

  /** Login + TOTP; devuelve la cookie de la sesión completa (con la sede 1 como activa). */
  const entrar = async (email: string) => {
    const l = await login(email);
    expect(l.statusCode).toBe(200);
    await bd((tx) =>
      tx.update(usuario).set({ totpUltimoPaso: null }).where(eq(usuario.email, email)),
    );
    const v = await peticion('POST', '/auth/2fa/verificar', cookieDe(l), {
      codigo: generateSync({ secret: secretos.get(email)! }),
    });
    expect(v.statusCode).toBe(200);
    const cookie = cookieDe(v);
    const yo = await peticion('GET', '/auth/yo', cookie);
    if (!yo.json<{ sedeActiva: unknown }>().sedeActiva)
      await peticion('POST', '/auth/sede-activa', cookie, { sedeId: sede1 });
    return cookie;
  };

  /** Usuario con 2FA activo y la contraseña de prueba, con roles por código (de sistema o del tenant). */
  const crearUsuario = async (
    letra: string,
    roles: [codigo: string, sedeId: string | null][],
    t = tenantId,
  ) => {
    const email = `${letra}-${randomUUID().slice(0, 6)}@prueba.local`;
    const id = randomUUID();
    secretos.set(email, generateSecret());
    const hash = await hashearContrasena(CONTRASENA);
    await bd(async (tx) => {
      await tx.insert(usuario).values({
        id,
        tenantId: t,
        email,
        nombre: 'Prueba',
        apellidos: 'Administracion',
        passwordHash: hash,
        totpActivo: true,
        totpSecretoCifrado: cifrar(secretos.get(email)!, config.totpClaveCifrado),
      });
      const porCodigo = new Map(
        (await tx.select().from(rol).where(visibles(t))).map((r) => [r.codigo, r.id]),
      );
      for (const [codigo, sedeId] of roles)
        await tx
          .insert(usuarioRol)
          .values({ tenantId: t, usuarioId: id, rolId: porCodigo.get(codigo)!, sedeId });
    }, t);
    return { id, email };
  };

  /** Rol del tenant con permisos exactos (insertado directo: no pasa por la API). */
  const crearRol = async (codigo: string, permisos: string[], t = tenantId) => {
    const id = randomUUID();
    await bd(async (tx) => {
      await tx.insert(rol).values({ id, tenantId: t, codigo, nombre: codigo });
      await tx
        .insert(rolPermiso)
        .values(permisos.map((permisoCodigo) => ({ tenantId: t, rolId: id, permisoCodigo })));
    }, t);
    return id;
  };

  const idDeRol = async (codigo: string, t = tenantId) =>
    (
      await bd(
        (tx) =>
          tx
            .select()
            .from(rol)
            .where(and(eq(rol.codigo, codigo), visibles(t))),
        t,
      )
    )[0]!.id;

  const eventos = (accion: string) =>
    bd(async (tx) => {
      const r = await tx.execute(
        sql`select accion, entidad_id, antes, despues from auditoria.evento where tenant_id = ${tenantId} and accion = ${accion}`,
      );
      return r.rows as {
        accion: string;
        entidad_id: string | null;
        antes: unknown;
        despues: unknown;
      }[];
    });
  const todosLosEventos = () =>
    bd(async (tx) => {
      const r = await tx.execute(
        sql`select accion, antes, despues from auditoria.evento where tenant_id = ${tenantId}`,
      );
      return JSON.stringify(r.rows);
    });

  // Tenant A con dos sedes y tenant B con una
  await conTransaccion(drizzle(dueno), tenantId, (tx) =>
    tx.insert(tenant).values({ id: tenantId, nombre: `T ${slug}`, slug }),
  );
  await conTransaccion(drizzle(dueno), tenantBId, (tx) =>
    tx.insert(tenant).values({ id: tenantBId, nombre: `T ${slugB}`, slug: slugB }),
  );
  for (const [t, id, codigo] of [
    [tenantId, sede1, 'S1'],
    [tenantId, sede2, 'S2'],
    [tenantBId, sedeB, 'SB'],
  ] as const)
    await bd(
      (tx) =>
        tx.insert(sede).values({
          id,
          tenantId: t,
          codigo,
          nombre: `Sede ${codigo}`,
          zonaHoraria: 'America/Tijuana',
          monedaBase: 'MXN',
        }),
      t,
    );

  const limpiar = async () => {
    try {
      for (const t of [tenantId, tenantBId]) {
        const sesiones = await bd(
          (tx) => tx.select().from(sesion).where(eq(sesion.tenantId, t)),
          t,
        );
        const claves = sesiones.flatMap((s) => [
          `${prefijo}:sesion:${s.tokenHash}`,
          `${prefijo}:sesion-actividad:${s.id}`,
          `${prefijo}:limite:api:${s.id}`,
          `${prefijo}:limite:2fa:${s.id}`,
          `${prefijo}:limite:contrasena:${s.id}`,
        ]);
        for (const s of sesiones)
          claves.push(...(await redis.keys(`${prefijo}:permisos:${s.id}:*`)));
        const usuarios = await bd(
          (tx) => tx.select({ id: usuario.id }).from(usuario).where(eq(usuario.tenantId, t)),
          t,
        );
        claves.push(...usuarios.map((u) => `${prefijo}:permisos-version:${u.id}`));
        if (claves.length) await redis.del(...claves);
        await limpiarAuditoria(dueno, t);
        await bd(async (tx) => {
          await tx.delete(sesion).where(eq(sesion.tenantId, t));
          await tx.delete(usuarioRol).where(eq(usuarioRol.tenantId, t));
          await tx.delete(usuario).where(eq(usuario.tenantId, t));
          await tx.delete(rolPermiso).where(eq(rolPermiso.tenantId, t));
          await tx.delete(rol).where(eq(rol.tenantId, t));
          await tx.delete(sede).where(eq(sede.tenantId, t));
          await tx.delete(tenant).where(eq(tenant.id, t));
        }, t);
      }
    } finally {
      await app.close();
      redis.disconnect();
      await dueno.end();
    }
  };

  return {
    app,
    bd,
    config,
    slug,
    slugB,
    tenantId,
    tenantBId,
    sede1,
    sede2,
    sedeB,
    secretos,
    peticion,
    cookieDe,
    login,
    entrar,
    crearUsuario,
    crearRol,
    idDeRol,
    eventos,
    todosLosEventos,
    limpiar,
  };
}
export type Entorno = Awaited<ReturnType<typeof montarEntorno>>;

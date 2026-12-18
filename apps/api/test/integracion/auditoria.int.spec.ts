/**
 * Bitácora de auditoría (tarea 2.6): eventos de autenticación, sellado y verificación de la cadena,
 * permisos de medic_app, RLS, particiones y el interceptor @AuditarLectura. Datos sintéticos.
 */
import { createHash, randomUUID } from 'node:crypto';

import { Controller, Get, Param } from '@nestjs/common';
import { type NestFastifyApplication, FastifyAdapter } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Redis } from 'ioredis';
import { generateSecret, generateSync } from 'otplib';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../../src/app.module.js';
import {
  AuditarLectura,
  AuditoriaService,
  SelladoService,
} from '../../src/modulos/auditoria/index.js';
import { cifrar } from '../../src/modulos/identidad/infra/cifrado-totp.js';
import { hashearContrasena } from '../../src/modulos/identidad/infra/contrasenas.js';
import { rol, sesion, usuario, usuarioRol } from '../../src/modulos/identidad/infra/tablas.js';
import { sede, tenant } from '../../src/modulos/organizacion/infra/tablas.js';
import { BaseDatos } from '../../src/plataforma/bd/bd.module.js';
import { conTransaccion } from '../../src/plataforma/bd/transaccion.js';
import { cargarConfig } from '../../src/plataforma/config/config.js';
import { configurarAppHttp } from '../../src/plataforma/http/configurar-app.js';
import { limpiarAuditoria } from './auditoria-ayuda.js';

const hay = Boolean(
  process.env['DATABASE_URL'] &&
  process.env['DATABASE_URL_MIGRACIONES'] &&
  process.env['REDIS_URL'],
);
if (!hay) console.warn('Integración auditoría omitida: faltan DATABASE_URL*, REDIS_URL');

const CONTRASENA = 'Contrasena-De-Prueba-123';
const H = { 'x-requested-with': 'test', 'content-type': 'application/json' };

// Controlador solo de prueba: aún no hay endpoints clínicos reales
@Controller('prueba-auditoria')
class ControladorPrueba {
  @Get('pacientes/:pacienteId/expedientes/:id')
  @AuditarLectura('expediente')
  leer(@Param('id') id: string): { id: string } {
    return { id };
  }

  @Get('sin-marca')
  sinMarca(): { ok: true } {
    return { ok: true };
  }
}

interface Fila {
  id: string;
  tenant_id: string;
  usuario_id: string | null;
  sesion_id: string | null;
  sede_id: string | null;
  ip: string | null;
  user_agent: string | null;
  accion: string;
  entidad: string | null;
  entidad_id: string | null;
  paciente_id: string | null;
  antes: unknown;
  despues: unknown;
  secuencia: string | null;
  hash: string | null;
  tabla: string;
}

/** Mensaje del error de PostgreSQL (Drizzle lo envuelve en `cause`). */
const mensajePg = (e: unknown): string => {
  const causa = (e as { cause?: unknown }).cause;
  return String((causa as { message?: unknown } | undefined)?.message ?? e);
};

describe.skipIf(!hay)('auditoría (E2E)', () => {
  const slug = `u${randomUUID().slice(0, 8)}`;
  const tenantId = randomUUID();
  const tenantOtroId = randomUUID();
  const sedeId = randomUUID();
  const sedeOtraId = randomUUID();
  const email = (l: string) => `${l}-${randomUUID().slice(0, 6)}@prueba.local`;
  const A = { id: randomUUID(), email: email('a') }; // administrador con 2FA
  const B = { id: randomUUID(), email: email('b') }; // para bloquear la cuenta
  const secretos = new Map([
    [A.email, generateSecret()],
    [B.email, generateSecret()],
  ]);
  const cookies: string[] = [];
  const ips = new Set<string>();

  let app: NestFastifyApplication;
  let dueno: pg.Pool;
  let appPool: pg.Pool;
  let redis: Redis;
  let prefijo: string;
  let auditoria: AuditoriaService;
  let sellado: SelladoService;

  const ip = () => {
    const v = `10.${String(Date.now() % 250)}.${String(Math.floor(Math.random() * 250))}.${String(ips.size + 1)}`;
    ips.add(v);
    return v;
  };
  const dbDueno = <T>(id: string, fn: Parameters<typeof conTransaccion<T>>[2]) =>
    conTransaccion(drizzle(dueno), id, fn);
  const dbApp = <T>(id: string, fn: Parameters<typeof conTransaccion<T>>[2]) =>
    conTransaccion(drizzle(appPool), id, fn);
  const eventos = async (id: string, donde = sql`true`): Promise<Fila[]> =>
    (
      await dbDueno(id, (tx) =>
        tx.execute(
          sql`select e.*, tableoid::regclass::text as tabla from auditoria.evento e
              where tenant_id = ${id} and ${donde} order by id`,
        ),
      )
    ).rows as unknown as Fila[];
  const acciones = async (id: string, usuarioId?: string) =>
    (await eventos(id)).filter((e) => !usuarioId || e.usuario_id === usuarioId);

  const login = async (correo: string, contrasena = CONTRASENA, tenantSlug = slug) => {
    // el límite por cuenta (5/min) no debe contaminar los casos
    await redis.del(
      `${prefijo}:limite:login-cuenta:${createHash('sha256').update(`${tenantSlug}:${correo}`).digest('hex')}`,
    );
    return app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { ...H, 'x-forwarded-for': ip(), 'user-agent': 'prueba-auditoria' },
      payload: { tenant: tenantSlug, email: correo, contrasena },
    });
  };
  const cookieDe = (r: { headers: Record<string, unknown> }) => {
    const sc = r.headers['set-cookie'];
    const valor = /^sesion=([^;]*)/.exec(Array.isArray(sc) ? String(sc[0]) : String(sc))?.[1] ?? '';
    cookies.push(valor);
    return valor;
  };
  const post = (url: string, valor: string, payload: object = {}) =>
    app.inject({
      method: 'POST',
      url,
      headers: { ...H, cookie: `sesion=${valor}`, 'x-forwarded-for': ip() },
      payload,
    });
  /** Login + 2FA; devuelve la cookie de la sesión completa. */
  const entrar = async (correo: string) => {
    const l = await login(correo);
    expect(l.statusCode).toBe(200);
    // anti-replay: el mismo paso TOTP de 30 s no se acepta dos veces
    await dbDueno(tenantId, (tx) =>
      tx.update(usuario).set({ totpUltimoPaso: null }).where(eq(usuario.email, correo)),
    );
    const v = await post('/api/v1/auth/2fa/verificar', cookieDe(l), {
      codigo: generateSync({ secret: secretos.get(correo)! }),
    });
    expect(v.statusCode).toBe(200);
    return cookieDe(v);
  };

  beforeAll(async () => {
    const config = cargarConfig({ ...process.env, LOG_NIVEL: 'error' });
    prefijo = config.redis.prefijo;
    dueno = new pg.Pool({ connectionString: process.env['DATABASE_URL_MIGRACIONES'], max: 2 });
    appPool = new pg.Pool({ connectionString: process.env['DATABASE_URL'], max: 2 });
    redis = new Redis(config.redis.url);

    const modulo = await Test.createTestingModule({
      imports: [AppModule.con(config)],
      controllers: [ControladorPrueba],
    }).compile();
    app = await configurarAppHttp(
      modulo.createNestApplication<NestFastifyApplication>(
        new FastifyAdapter({ trustProxy: true }),
        { logger: false },
      ),
    );
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    auditoria = app.get(AuditoriaService);
    sellado = app.get(SelladoService);

    const hash = await hashearContrasena(CONTRASENA);
    for (const [id, s] of [
      [tenantId, slug],
      [tenantOtroId, `${slug}x`],
    ] as const)
      await dbDueno(id, (tx) => tx.insert(tenant).values({ id, nombre: `T ${s}`, slug: s }));
    await dbDueno(tenantId, async (tx) => {
      await tx.insert(sede).values(
        [sedeId, sedeOtraId].map((id, i) => ({
          id,
          tenantId,
          codigo: `S${String(i)}`,
          nombre: `Sede ${String(i)}`,
          zonaHoraria: 'America/Tijuana',
          monedaBase: 'MXN',
        })),
      );
      const [admin] = await tx.select().from(rol).where(eq(rol.codigo, 'administrador'));
      for (const c of [A, B]) {
        await tx.insert(usuario).values({
          id: c.id,
          tenantId,
          email: c.email,
          nombre: 'Prueba',
          apellidos: 'Auditoria',
          passwordHash: hash,
          totpActivo: true,
          totpSecretoCifrado: cifrar(secretos.get(c.email)!, config.totpClaveCifrado),
        });
        await tx.insert(usuarioRol).values({ tenantId, usuarioId: c.id, rolId: admin!.id });
      }
    });
  });

  afterAll(async () => {
    try {
      const sesiones = await dbDueno(tenantId, (tx) =>
        tx.select({ id: sesion.id, h: sesion.tokenHash }).from(sesion),
      );
      const claves = sesiones.flatMap((s) => [
        `${prefijo}:sesion:${s.h}`,
        `${prefijo}:sesion-actividad:${s.id}`,
        `${prefijo}:limite:api:${s.id}`,
        `${prefijo}:limite:2fa:${s.id}`,
        ...[0, 1].map((v) => `${prefijo}:permisos:${s.id}:${String(v)}`),
      ]);
      claves.push(...[A, B].map((u) => `${prefijo}:permisos-version:${u.id}`));
      if (claves.length) await redis.del(...claves);
      await limpiarAuditoria(dueno, tenantId, tenantOtroId);
      await dbDueno(tenantId, async (tx) => {
        await tx.delete(sesion).where(eq(sesion.tenantId, tenantId));
        await tx.delete(usuarioRol).where(eq(usuarioRol.tenantId, tenantId));
        await tx.delete(usuario).where(eq(usuario.tenantId, tenantId));
        await tx.delete(sede).where(eq(sede.tenantId, tenantId));
      });
      for (const t of [tenantId, tenantOtroId])
        await dbDueno(t, (tx) => tx.delete(tenant).where(eq(tenant.id, t)));
    } finally {
      await app.close();
      redis.disconnect();
      await dueno.end();
      await appPool.end();
    }
  });

  it('login, 2FA, sede y logout dejan sus eventos con el tenant, usuario y origen correctos', async () => {
    const cookie = await entrar(A.email);
    const sede1 = await post('/api/v1/auth/sede-activa', cookie, { sedeId });
    expect(sede1.statusCode).toBe(200);
    expect((await post('/api/v1/auth/logout', cookie)).statusCode).toBe(204);

    const evs = await acciones(tenantId, A.id);
    expect(evs.map((e) => e.accion).sort()).toEqual(
      ['2fa_verificado', 'login', 'logout', 'sede_cambiada'].sort(),
    );
    for (const e of evs) {
      expect(e.tenant_id).toBe(tenantId);
      expect(e.ip).toMatch(/^10\./); // IP real de la petición (x-forwarded-for con trustProxy)
      expect(e.user_agent).toBeTruthy();
      expect(e.sesion_id).toBeTruthy();
    }
    const cambio = evs.find((e) => e.accion === 'sede_cambiada')!;
    expect(cambio.despues).toEqual({ sedeActivaId: sedeId });
    expect(cambio.sede_id).toBe(sedeId);
  });

  it('login fallido: con usuario y con cuenta inexistente (sin el correo en claro); tenant inexistente no registra', async () => {
    const inexistente = email('zz');
    expect((await login(A.email, 'incorrecta-123456')).statusCode).toBe(401);
    expect((await login(inexistente)).statusCode).toBe(401);
    expect((await login(A.email, CONTRASENA, 'no-existe-xyz')).statusCode).toBe(401);

    const fallidos = (await eventos(tenantId)).filter((e) => e.accion === 'login_fallido');
    expect(fallidos.length).toBeGreaterThanOrEqual(2);
    expect(fallidos.some((e) => e.usuario_id === A.id)).toBe(true);
    const anonimo = fallidos.find((e) => e.usuario_id === null)!;
    expect(anonimo.despues).toEqual({ motivo: 'credenciales' });
    expect(JSON.stringify(await eventos(tenantId))).not.toContain(inexistente);
  });

  it('un fallo que bloquea la cuenta registra login_bloqueado; el 2FA fallido también se registra', async () => {
    for (let i = 0; i < 5; i++) await login(B.email, 'incorrecta-123456');
    const evs = await acciones(tenantId, B.id);
    expect(evs.filter((e) => e.accion === 'login_fallido')).toHaveLength(5);
    expect(evs.filter((e) => e.accion === 'login_bloqueado')).toHaveLength(1);

    const l = await login(A.email);
    const r = await post('/api/v1/auth/2fa/verificar', cookieDe(l), { codigo: '000000' });
    expect(r.statusCode).toBe(401);
    expect((await acciones(tenantId, A.id)).some((e) => e.accion === '2fa_fallido')).toBe(true);
  });

  it('ningún evento contiene contraseñas, tokens ni secretos', async () => {
    const todo = JSON.stringify(await eventos(tenantId));
    for (const prohibido of [
      CONTRASENA,
      'incorrecta-123456',
      ...cookies.filter(Boolean),
      ...secretos.values(),
      'password_hash',
      'passwordHash',
    ])
      expect(todo).not.toContain(prohibido);
  });

  it('registrar dentro de una transacción que falla no deja evento', async () => {
    const marca = `marca_${randomUUID()}`;
    await expect(
      app.get(BaseDatos).conTransaccionDe(tenantId, async (tx) => {
        await auditoria.registrar(tx, { accion: marca, tenantId });
        throw new Error('falla después de registrar');
      }),
    ).rejects.toThrow('falla después');
    expect(await eventos(tenantId, sql`accion = ${marca}`)).toHaveLength(0);
  });

  it('registrar solo guarda lo cambiado y quita claves sensibles', async () => {
    const marca = `marca_${randomUUID()}`;
    await app.get(BaseDatos).conTransaccionDe(tenantId, (tx) =>
      auditoria.registrar(tx, {
        accion: marca,
        tenantId,
        antes: { nombre: 'a', iguales: 1, contrasenaHash: 'x' },
        despues: { nombre: 'b', iguales: 1, contrasenaHash: 'y', anidado: { token: 't', ok: 1 } },
      }),
    );
    const [e] = await eventos(tenantId, sql`accion = ${marca}`);
    expect(e!.antes).toEqual({ nombre: 'a' });
    expect(e!.despues).toEqual({ nombre: 'b', anidado: { ok: 1 } });
  });

  it('RLS: un tenant no ve ni puede insertar eventos de otro', async () => {
    const marca = `marca_${randomUUID()}`;
    await dbApp(tenantOtroId, (tx) =>
      tx.execute(
        sql`insert into auditoria.evento (id, tenant_id, ocurrido_en, accion)
            values (${randomUUID()}, ${tenantOtroId}, now(), ${marca})`,
      ),
    );
    expect(await eventos(tenantId, sql`accion = ${marca}`)).toHaveLength(0);
    expect(await eventos(tenantOtroId, sql`accion = ${marca}`)).toHaveLength(1);
    const vistos = await dbApp(tenantId, (tx) =>
      tx.execute(sql`select 1 from auditoria.evento where accion = ${marca}`),
    );
    expect(vistos.rows).toHaveLength(0);
    await expect(
      dbApp(tenantId, (tx) =>
        tx.execute(
          sql`insert into auditoria.evento (id, tenant_id, ocurrido_en, accion)
              values (${randomUUID()}, ${tenantOtroId}, now(), 'x')`,
        ),
      ),
    ).rejects.toSatisfy((e) => mensajePg(e).includes('row-level security'));
  });

  it('un insert fuera del rango de las particiones cae en la partición DEFAULT', async () => {
    const id = randomUUID();
    await dbApp(tenantOtroId, (tx) =>
      tx.execute(
        sql`insert into auditoria.evento (id, tenant_id, ocurrido_en, accion)
            values (${id}, ${tenantOtroId}, '2001-01-01T00:00:00Z', 'antiguo')`,
      ),
    );
    const [e] = await eventos(tenantOtroId, sql`id = ${id}`);
    expect(e!.tabla).toBe('auditoria.evento_default');
    // y un evento actual va a la partición del mes
    const [actual] = (await eventos(tenantId)).slice(-1);
    expect(actual!.tabla).toMatch(/^auditoria\.evento_\d{4}_\d{2}$/);
    // crear_particiones es idempotente y la puede ejecutar medic_app
    await dbApp(tenantId, (tx) => tx.execute(sql`select auditoria.crear_particiones(3)`));
    await dbApp(tenantId, (tx) => tx.execute(sql`select auditoria.crear_particiones(3)`));
  });

  it('medic_app no puede borrar, truncar ni modificar eventos; tampoco re-sellar uno sellado', async () => {
    await app
      .get(BaseDatos)
      .conTransaccionDe(tenantId, (tx) =>
        auditoria.registrar(tx, { accion: 'permisos_prueba', tenantId }),
      );
    const sinSellar = (await eventos(tenantId, sql`accion = 'permisos_prueba'`))[0]!;
    const denegado = (fn: Parameters<typeof dbApp>[1]) =>
      expect(dbApp(tenantId, fn)).rejects.toSatisfy((e) =>
        mensajePg(e).includes('permission denied'),
      );
    await denegado((tx) =>
      tx.execute(sql`delete from auditoria.evento where id = ${sinSellar.id}`),
    );
    await denegado((tx) => tx.execute(sql`truncate auditoria.evento`));
    await denegado((tx) =>
      tx.execute(sql`update auditoria.evento set accion = 'x' where id = ${sinSellar.id}`),
    );
    await denegado((tx) =>
      tx.execute(sql`update auditoria.evento set despues = '{}' where id = ${sinSellar.id}`),
    );

    await sellado.sellarPendientes(tenantId);
    await expect(
      dbApp(tenantId, (tx) =>
        tx.execute(sql`update auditoria.evento set hash = 'otro' where id = ${sinSellar.id}`),
      ),
    ).rejects.toSatisfy((e) => mensajePg(e).includes('sellado no se modifica'));
  });

  it('sellar encadena los eventos y el verificador valida la cadena', async () => {
    const n = await sellado.sellarPendientes(tenantId);
    expect(n).toBeGreaterThanOrEqual(0);
    expect(await sellado.sellarPendientes(tenantId)).toBe(0); // nada pendiente
    const r = await sellado.verificarCadena(tenantId);
    expect(r.ok).toBe(true);

    // una segunda tanda continúa la misma cadena
    await app.get(BaseDatos).conTransaccionDe(tenantId, async (tx) => {
      for (const i of [1, 2, 3])
        await auditoria.registrar(tx, { accion: `lote_${String(i)}`, tenantId });
    });
    expect(await sellado.sellarPendientes(tenantId)).toBe(3);
    const despues = await sellado.verificarCadena(tenantId);
    expect(despues).toEqual({ ok: true, eventos: (r.ok ? r.eventos : 0) + 3 });

    const sellados = (await eventos(tenantId, sql`secuencia is not null`)).map((e) =>
      Number(e.secuencia),
    );
    expect(sellados.sort((a, b) => a - b)).toEqual(sellados.map((_, i) => i + 1));
  });

  it('un tenant sin eventos sellados tiene cadena vacía válida', async () => {
    expect(await sellado.verificarCadena(randomUUID())).toEqual({ ok: true, eventos: 0 });
  });

  it('detecta alteración (hash) y borrado (hueco) hechos por el dueño de la BD', async () => {
    // Como dueño, con el trigger deshabilitado solo dentro de la transacción (ALTER TABLE es transaccional:
    // nadie más ve el trigger apagado) y vuelto a habilitar antes de confirmar.
    const sinTrigger = <T>(id: string, fn: Parameters<typeof dbDueno<T>>[1]) =>
      dbDueno(id, async (tx) => {
        await tx.execute(
          sql`alter table auditoria.evento disable trigger evento_sellado_inmutable`,
        );
        const r = await fn(tx);
        await tx.execute(sql`alter table auditoria.evento enable trigger evento_sellado_inmutable`);
        return r;
      });
    const total = await sellado.verificarCadena(tenantId);
    expect(total.ok).toBe(true);
    const objetivo = (await eventos(tenantId, sql`secuencia = 2`))[0]!;
    const original = objetivo.despues;

    await sinTrigger(tenantId, (tx) =>
      tx.execute(
        sql`update auditoria.evento set despues = '{"alterado":true}'::jsonb where id = ${objetivo.id}`,
      ),
    );
    expect(await sellado.verificarCadena(tenantId)).toEqual({
      ok: false,
      secuencia: 2,
      motivo: 'hash',
    });

    await sinTrigger(tenantId, (tx) =>
      tx.execute(
        sql`update auditoria.evento set despues = ${original === null ? null : JSON.stringify(original)}::jsonb
            where id = ${objetivo.id}`,
      ),
    );
    expect((await sellado.verificarCadena(tenantId)).ok).toBe(true);

    await dbDueno(tenantId, (tx) =>
      tx.execute(sql`delete from auditoria.evento where id = ${objetivo.id}`),
    );
    expect(await sellado.verificarCadena(tenantId)).toEqual({
      ok: false,
      secuencia: 2,
      motivo: 'hueco',
    });
  });

  it('@AuditarLectura registra la lectura con entidad, entidad_id y paciente_id; sin marca no registra', async () => {
    const cookie = await entrar(A.email);
    const pacienteId = randomUUID();
    const id = randomUUID();
    const r = await app.inject({
      method: 'GET',
      url: `/api/v1/prueba-auditoria/pacientes/${pacienteId}/expedientes/${id}`,
      headers: { cookie: `sesion=${cookie}`, 'x-forwarded-for': ip() },
    });
    expect(r.statusCode).toBe(200);
    const [e] = await eventos(tenantId, sql`accion = 'leer'`);
    expect(e).toMatchObject({
      accion: 'leer',
      entidad: 'expediente',
      entidad_id: id,
      paciente_id: pacienteId,
      usuario_id: A.id,
      tenant_id: tenantId,
    });
    expect(e!.sesion_id).toBeTruthy();

    await app.inject({
      method: 'GET',
      url: '/api/v1/prueba-auditoria/sin-marca',
      headers: { cookie: `sesion=${cookie}`, 'x-forwarded-for': ip() },
    });
    expect(await eventos(tenantId, sql`accion = 'leer'`)).toHaveLength(1);
    // sin sesión: 401 y nada que registrar
    const anon = await app.inject({
      method: 'GET',
      url: `/api/v1/prueba-auditoria/pacientes/${pacienteId}/expedientes/${id}`,
      headers: { 'x-forwarded-for': ip() },
    });
    expect(anon.statusCode).toBe(401);
  });
});

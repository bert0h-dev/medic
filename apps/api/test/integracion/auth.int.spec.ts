/**
 * E2E de autenticación: AppModule real + Fastify (inject) contra Neon/PostgreSQL y Redis del entorno.
 * Los tenants, usuarios y claves Redis son aleatorios y se borran al final.
 */
import { createHash, randomUUID } from 'node:crypto';

import { type NestFastifyApplication, FastifyAdapter } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Redis } from 'ioredis';
import { generateSecret, generateSync } from 'otplib';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../../src/app.module.js';
import { hashDeCodigo } from '../../src/modulos/identidad/dominio/codigos-recuperacion.js';
import { cifrar } from '../../src/modulos/identidad/infra/cifrado-totp.js';
import { hashearContrasena } from '../../src/modulos/identidad/infra/contrasenas.js';
import { rol, sesion, usuario, usuarioRol } from '../../src/modulos/identidad/infra/tablas.js';
import { tenant } from '../../src/modulos/organizacion/infra/tablas.js';
import { conTransaccion } from '../../src/plataforma/bd/transaccion.js';
import { cargarConfig } from '../../src/plataforma/config/config.js';
import { configurarAppHttp } from '../../src/plataforma/http/configurar-app.js';
import { limpiarAuditoria } from './auditoria-ayuda.js';

const hay = Boolean(
  process.env['DATABASE_URL'] &&
  process.env['DATABASE_URL_MIGRACIONES'] &&
  process.env['REDIS_URL'],
);
if (!hay) console.warn('Integración auth omitida: faltan DATABASE_URL*, REDIS_URL');

const CONTRASENA = 'Contrasena-De-Prueba-123';
const H = { 'x-requested-with': 'test', 'content-type': 'application/json' };

describe.skipIf(!hay)('auth (E2E)', () => {
  const slug = `t${randomUUID().slice(0, 8)}`;
  const slugOtro = `o${randomUUID().slice(0, 8)}`;
  const tenantId = randomUUID();
  const tenantOtroId = randomUUID();
  const cuentas = {
    principal: usuarioNuevo('a'),
    bloqueo: usuarioNuevo('b'),
    limite: usuarioNuevo('c'),
    nuevo: usuarioNuevo('n'), // sin 2FA
    nuevo2: usuarioNuevo('m'), // sin 2FA
    replay: usuarioNuevo('r'),
    recup: usuarioNuevo('k'),
    bloq2fa: usuarioNuevo('q'),
  };
  const sinTotp = new Set([cuentas.nuevo.id, cuentas.nuevo2.id]);
  // el resto tiene el 2FA activo con un secreto conocido
  const secretos = new Map<string, string>(
    Object.values(cuentas)
      .filter((c) => !sinTotp.has(c.id))
      .map((c) => [c.email, generateSecret()]),
  );
  const codigosRecup = ['ABCDEFGH-23456723', 'ZYXWVUTS-76543276'];
  let claveTotp: Buffer;
  const ips = new Set<string>();
  let n = 0;
  // cada caso usa su propia IP para no compartir el límite por IP (trustProxy está activo)
  const ip = () => {
    const v = `10.${String(Date.now() % 250)}.${String(n++)}.${String(Math.floor(Math.random() * 250))}`;
    ips.add(v);
    return v;
  };

  let app: NestFastifyApplication;
  let dueno: pg.Pool;
  let redis: Redis;
  let prefijo: string;

  function usuarioNuevo(letra: string) {
    return { id: randomUUID(), email: `${letra}-${randomUUID().slice(0, 6)}@prueba.local` };
  }

  const claveCuenta = (t = '', e = '') =>
    `${prefijo}:limite:login-cuenta:${createHash('sha256').update(`${t}:${e.toLowerCase()}`).digest('hex')}`;
  // Salvo que se pida lo contrario, se reinicia el límite por cuenta (5/min) para que los casos no se contaminen
  const login = async (
    cuerpo: { tenant?: string; email?: string; contrasena?: string },
    ipOrigen = ip(),
    reiniciar = true,
  ) => {
    if (reiniciar) await redis.del(claveCuenta(cuerpo.tenant, cuerpo.email));
    return app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { ...H, 'x-forwarded-for': ipOrigen },
      payload: cuerpo,
    });
  };
  const codigoTotp = (email: string) => generateSync({ secret: secretos.get(email)! });
  const json = (valor: string, url: string, payload?: object) =>
    app.inject({
      method: 'POST',
      url,
      headers: { ...H, cookie: `sesion=${valor}`, 'x-forwarded-for': ip() },
      payload: payload ?? {},
    });
  const verificar = (valor: string, codigo: string) =>
    json(valor, '/api/v1/auth/2fa/verificar', { codigo });
  /** Login + 2FA con un TOTP válido; devuelve la cookie de la sesión completa. */
  const entrar = async (email: string) => {
    const l = await login(credenciales(email));
    expect(l.statusCode).toBe(200);
    // el anti-replay impediría reutilizar el mismo paso de 30 s en varios casos seguidos
    await conTransaccion(drizzle(dueno), tenantId, (tx) =>
      tx.update(usuario).set({ totpUltimoPaso: null }).where(eq(usuario.email, email)),
    );
    const v = await verificar(cookieDe(l).valor, codigoTotp(email));
    expect(v.statusCode).toBe(200);
    return cookieDe(v).valor;
  };
  const filaUsuario = async (id: string) => {
    const [u] = await conTransaccion(drizzle(dueno), tenantId, (tx) =>
      tx.select().from(usuario).where(eq(usuario.id, id)),
    );
    return u!;
  };
  const ultimaSesion = async (usuarioId: string) => {
    const [f] = await conTransaccion(drizzle(dueno), tenantId, (tx) =>
      tx
        .select()
        .from(sesion)
        .where(eq(sesion.usuarioId, usuarioId))
        .orderBy(sql`creada_en desc`)
        .limit(1),
    );
    return f!;
  };
  const credenciales = (email: string, contrasena = CONTRASENA) => ({
    tenant: slug,
    email,
    contrasena,
  });
  const cookieDe = (r: { headers: Record<string, unknown> }) => {
    const sc = r.headers['set-cookie'];
    const linea = Array.isArray(sc) ? String(sc[0]) : String(sc);
    return { linea, valor: /^sesion=([^;]*)/.exec(linea)?.[1] ?? '' };
  };
  const conCookie = (metodo: 'GET' | 'POST', url: string, valor: string) =>
    app.inject({
      method: metodo,
      url,
      headers: { 'x-requested-with': 'test', cookie: `sesion=${valor}`, 'x-forwarded-for': ip() },
    });

  beforeAll(async () => {
    const config = cargarConfig({ ...process.env, LOG_NIVEL: 'error' });
    prefijo = config.redis.prefijo;
    claveTotp = config.totpClaveCifrado;
    dueno = new pg.Pool({ connectionString: process.env['DATABASE_URL_MIGRACIONES'], max: 2 });
    redis = new Redis(config.redis.url);

    const modulo = await Test.createTestingModule({ imports: [AppModule.con(config)] }).compile();
    app = await configurarAppHttp(
      modulo.createNestApplication<NestFastifyApplication>(
        new FastifyAdapter({ trustProxy: true }),
        {
          logger: false,
        },
      ),
    );
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    const hash = await hashearContrasena(CONTRASENA);
    for (const [id, s] of [
      [tenantId, slug],
      [tenantOtroId, slugOtro],
    ] as const)
      await conTransaccion(drizzle(dueno), id, (tx) =>
        tx.insert(tenant).values({ id, nombre: `T ${s}`, slug: s }),
      );
    await conTransaccion(drizzle(dueno), tenantId, async (tx) => {
      const [admin] = await tx.select().from(rol).where(eq(rol.codigo, 'administrador'));
      for (const c of Object.values(cuentas)) {
        await tx.insert(usuario).values({
          id: c.id,
          tenantId,
          email: c.email,
          nombre: 'Prueba',
          apellidos: 'Auth',
          passwordHash: hash,
          ...(secretos.has(c.email) && {
            totpActivo: true,
            totpSecretoCifrado: cifrar(secretos.get(c.email)!, claveTotp),
            codigosRecuperacionHash: codigosRecup.map(hashDeCodigo),
          }),
        });
        await tx.insert(usuarioRol).values({ tenantId, usuarioId: c.id, rolId: admin!.id });
      }
    });
  });

  afterAll(async () => {
    try {
      const claves = await redis.keys(`${prefijo}:*`);
      const mias = claves.filter((k) => {
        return (
          [...ips].some((i) => k.endsWith(`:${i}`)) || k.includes(slug) || k.includes(slugOtro)
        );
      });
      // sesiones y actividad de esta prueba: se localizan por sesión en BD
      const ids = await conTransaccion(drizzle(dueno), tenantId, (tx) =>
        tx.select({ id: sesion.id, h: sesion.tokenHash }).from(sesion),
      );
      for (const s of ids)
        mias.push(
          `${prefijo}:sesion:${s.h}`,
          `${prefijo}:sesion-actividad:${s.id}`,
          `${prefijo}:limite:api:${s.id}`,
          `${prefijo}:limite:2fa:${s.id}`,
        );
      if (mias.length > 0) await redis.del(...mias);

      await limpiarAuditoria(dueno, tenantId, tenantOtroId);
      for (const t of [tenantId, tenantOtroId])
        await conTransaccion(drizzle(dueno), t, async (tx) => {
          await tx.delete(sesion).where(eq(sesion.tenantId, t));
          await tx.delete(usuarioRol).where(eq(usuarioRol.tenantId, t));
          await tx.delete(usuario).where(eq(usuario.tenantId, t));
          await tx.delete(tenant).where(eq(tenant.id, t));
        });
    } finally {
      await app.close();
      redis.disconnect();
      await dueno.end();
    }
  });

  it('login correcto: 200, usuario público y cookie con los atributos de seguridad', async () => {
    const r = await login(credenciales(cuentas.principal.email.toUpperCase()));
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({
      segundoFactor: 'verificar',
      pasoPendiente: 'verificar_2fa',
      usuario: {
        id: cuentas.principal.id,
        nombre: 'Prueba',
        apellidos: 'Auth',
        email: cuentas.principal.email,
        idioma: 'es',
      },
    });
    const { linea, valor } = cookieDe(r);
    expect(valor).toMatch(/^[\w-]{43}$/); // 32 bytes en base64url
    expect(linea).toMatch(/HttpOnly/i);
    expect(linea).toMatch(/Secure/i);
    expect(linea).toMatch(/SameSite=Strict/i);
    expect(linea).toMatch(/Path=\/api(;|$)/);
    expect(linea).not.toMatch(/Max-Age|Expires/i);
    expect(r.body).not.toMatch(/hash|token|argon/i);
  });

  it('guarda solo el hash en BD y la sesión con la inactividad del rol (30 min)', async () => {
    const r = await login(credenciales(cuentas.principal.email));
    const { valor } = cookieDe(r);
    const filas = await conTransaccion(drizzle(dueno), tenantId, (tx) =>
      tx.select().from(sesion).where(eq(sesion.usuarioId, cuentas.principal.id)),
    );
    expect(filas.length).toBeGreaterThan(0);
    expect(filas.some((f) => f.tokenHash === valor)).toBe(false);
    const claves = await redis.keys(`${prefijo}:sesion:*`);
    const f = filas.at(-1)!;
    const ttl = await redis.ttl(`${prefijo}:sesion:${f.tokenHash}`);
    expect(claves.length).toBeGreaterThan(0);
    expect(ttl).toBeGreaterThan(29 * 60);
    expect(ttl).toBeLessThanOrEqual(30 * 60);
    expect(f.segundoFactorEn).toBeNull(); // 2FA pendiente hasta verificar
  });

  it('GET /auth/yo con la cookie: 200; sin cookie o con basura: 401 NO_AUTENTICADO', async () => {
    const valor = await entrar(cuentas.principal.email);
    const ok = await conCookie('GET', '/api/v1/auth/yo', valor);
    expect(ok.statusCode).toBe(200);
    expect(ok.json<{ usuario: { email: string } }>().usuario.email).toBe(cuentas.principal.email);

    const sin = await app.inject({ method: 'GET', url: '/api/v1/auth/yo' });
    expect(sin.statusCode).toBe(401);
    expect(sin.json()).toMatchObject({ codigo: 'NO_AUTENTICADO' });
    expect((await conCookie('GET', '/api/v1/auth/yo', 'basura')).statusCode).toBe(401);
  });

  it('cada login rota el token', async () => {
    const a = cookieDe(await login(credenciales(cuentas.principal.email))).valor;
    const b = cookieDe(await login(credenciales(cuentas.principal.email))).valor;
    expect(a).not.toBe(b);
  });

  it('logout: 204 y la cookie deja de servir, también si Redis perdió la clave (manda la BD)', async () => {
    const valor = await entrar(cuentas.principal.email);
    const out = await conCookie('POST', '/api/v1/auth/logout', valor);
    expect(out.statusCode).toBe(204);
    expect(String(out.headers['set-cookie'])).toMatch(/sesion=;/);
    expect((await conCookie('GET', '/api/v1/auth/yo', valor)).statusCode).toBe(401);

    // sesión nueva, se borra la clave Redis a mano y luego se revoca solo en BD
    const otra = await entrar(cuentas.principal.email);
    const f = await ultimaSesion(cuentas.principal.id);
    await conTransaccion(drizzle(dueno), tenantId, (tx) =>
      tx.update(sesion).set({ revocadaEn: new Date() }).where(eq(sesion.id, f.id)),
    );
    await redis.del(`${prefijo}:sesion:${f.tokenHash}`);
    expect((await conCookie('GET', '/api/v1/auth/yo', otra)).statusCode).toBe(401);
  });

  it('contraseña mala, email inexistente y tenant inexistente dan la misma respuesta 401', async () => {
    const mala = await login(credenciales(cuentas.principal.email, 'incorrecta'));
    const noExiste = await login(credenciales('nadie@prueba.local'));
    const otroTenant = await login({
      ...credenciales(cuentas.principal.email),
      tenant: 'no-existe',
    });
    for (const r of [mala, noExiste, otroTenant]) {
      expect(r.statusCode).toBe(401);
      expect(r.json()).toMatchObject({ codigo: 'CREDENCIALES_INVALIDAS' });
      expect(r.headers['set-cookie']).toBeUndefined();
    }
    const { traceId: _a, ...x } = mala.json<Record<string, unknown>>();
    const { traceId: _b, ...y } = noExiste.json<Record<string, unknown>>();
    expect(x).toEqual(y);
  });

  it('un usuario de otro tenant no entra con el slug equivocado', async () => {
    const r = await login({ ...credenciales(cuentas.principal.email), tenant: slugOtro });
    expect(r.statusCode).toBe(401);
    expect(r.json()).toMatchObject({ codigo: 'CREDENCIALES_INVALIDAS' });
  });

  it('cuerpo inválido: 400 VALIDACION', async () => {
    const r = await login({ tenant: slug, email: 'no-es-correo' });
    expect(r.statusCode).toBe(400);
    expect(r.json()).toMatchObject({ codigo: 'VALIDACION' });
  });

  it('5 fallos bloquean: el 6.º intento, aun con la contraseña correcta, da 423', async () => {
    for (let i = 0; i < 5; i++) {
      const r = await login(credenciales(cuentas.bloqueo.email, 'incorrecta'));
      expect(r.statusCode).toBe(401);
    }
    // el límite por cuenta (5/min) respondería antes que el bloqueo: se reinicia para probar el bloqueo
    await redis.del(claveCuenta(slug, cuentas.bloqueo.email));
    const r = await login(credenciales(cuentas.bloqueo.email));
    expect(r.statusCode).toBe(423);
    expect(r.json()).toMatchObject({ codigo: 'CUENTA_BLOQUEADA' });
    expect(r.json<{ detail: string }>().detail).toMatch(/15 minuto/);
    const [u] = await conTransaccion(drizzle(dueno), tenantId, (tx) =>
      tx.select().from(usuario).where(eq(usuario.id, cuentas.bloqueo.id)),
    );
    expect(u?.intentosFallidos).toBe(5);

    // al vencer el bloqueo y acertar, los contadores se reinician
    await conTransaccion(drizzle(dueno), tenantId, (tx) =>
      tx
        .update(usuario)
        .set({ bloqueadoHasta: new Date(Date.now() - 1000) })
        .where(eq(usuario.id, cuentas.bloqueo.id)),
    );
    await redis.del(claveCuenta(slug, cuentas.bloqueo.email));
    expect((await login(credenciales(cuentas.bloqueo.email))).statusCode).toBe(200);
    // el login solo no reinicia el contador: eso ocurre al completar el 2FA
    expect(await filaUsuario(cuentas.bloqueo.id)).toMatchObject({ intentosFallidos: 5 });
    await entrar(cuentas.bloqueo.email);
    const v = await filaUsuario(cuentas.bloqueo.id);
    expect(v).toMatchObject({ intentosFallidos: 0, bloqueadoHasta: null });
    expect(v.ultimoAccesoEn).not.toBeNull();
  });

  it('límite por cuenta: el 6.º intento en un minuto da 429 con Retry-After (sin bloqueo aún)', async () => {
    const intento = (c: string) => login(credenciales(cuentas.limite.email, c), ip(), false);
    for (let i = 0; i < 4; i++) expect((await intento('incorrecta')).statusCode).toBe(401);
    expect((await intento(CONTRASENA)).statusCode).toBe(200); // 5.º
    const r = await intento(CONTRASENA);
    expect(r.statusCode).toBe(429);
    expect(r.json()).toMatchObject({ codigo: 'DEMASIADAS_PETICIONES' });
    expect(Number(r.headers['retry-after'])).toBeGreaterThan(0);
    expect(Number(r.headers['retry-after'])).toBeLessThanOrEqual(60);
  });

  it('límite por IP: la petición 11 desde la misma IP da 429', async () => {
    const mia = ip();
    for (let i = 0; i < 10; i++)
      expect(
        (await login({ tenant: slug, email: `x${String(i)}@prueba.local`, contrasena: 'x' }, mia))
          .statusCode,
      ).toBe(401);
    const r = await login({ tenant: slug, email: 'x@prueba.local', contrasena: 'x' }, mia);
    expect(r.statusCode).toBe(429);
    expect(r.headers['retry-after']).toBeDefined();
  });

  it('límite general por sesión: pasado el tope responde 429', async () => {
    const valor = await entrar(cuentas.principal.email);
    const f = await ultimaSesion(cuentas.principal.id);
    await redis.set(`${prefijo}:limite:api:${f.id}`, '300', 'EX', 60);
    const r = await conCookie('GET', '/api/v1/auth/yo', valor);
    expect(r.statusCode).toBe(429);
    expect(r.json()).toMatchObject({ codigo: 'DEMASIADAS_PETICIONES' });
    expect(r.headers['retry-after']).toBeDefined();
  });

  it('POST sin X-Requested-With: 403 CABECERA_REQUERIDA; GET y /salud no se ven afectados', async () => {
    const r = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { 'content-type': 'application/json' },
      payload: credenciales(cuentas.principal.email),
    });
    expect(r.statusCode).toBe(403);
    expect(r.json()).toMatchObject({ codigo: 'CABECERA_REQUERIDA', status: 403 });
    expect(r.headers['content-type']).toContain('application/problem+json');
    expect((await app.inject({ method: 'GET', url: '/salud/vivo' })).statusCode).toBe(200);
  });

  it('sesión inactiva más allá del límite del rol: 401 aunque Redis ya no la tenga', async () => {
    const valor = await entrar(cuentas.principal.email);
    const f = await ultimaSesion(cuentas.principal.id);
    await conTransaccion(drizzle(dueno), tenantId, (tx) =>
      tx
        .update(sesion)
        .set({ ultimaActividadEn: new Date(Date.now() - 31 * 60_000) })
        .where(eq(sesion.id, f.id)),
    );
    await redis.del(`${prefijo}:sesion:${f.tokenHash}`);
    expect((await conCookie('GET', '/api/v1/auth/yo', valor)).statusCode).toBe(401);
  });

  it('sesión con expiración absoluta vencida: 401', async () => {
    const valor = await entrar(cuentas.principal.email);
    const f = await ultimaSesion(cuentas.principal.id);
    await conTransaccion(drizzle(dueno), tenantId, (tx) =>
      tx
        .update(sesion)
        .set({ expiraEn: new Date(Date.now() - 1000) })
        .where(eq(sesion.id, f.id)),
    );
    await redis.del(`${prefijo}:sesion:${f.tokenHash}`);
    expect((await conCookie('GET', '/api/v1/auth/yo', valor)).statusCode).toBe(401);
  });

  describe('segundo factor (2FA)', () => {
    const secretoDeUri = (uri: string) => new URL(uri).searchParams.get('secret')!;

    it('flujo de activación: sesión pendiente, configurar, verificar, rotación del token y 10 códigos', async () => {
      const email = cuentas.nuevo.email;
      const l = await login(credenciales(email));
      expect(l.json()).toMatchObject({ segundoFactor: 'configurar' });
      const vieja = cookieDe(l).valor;

      const bloqueada = await conCookie('GET', '/api/v1/auth/yo', vieja);
      expect(bloqueada.statusCode).toBe(403);
      expect(bloqueada.json()).toMatchObject({ codigo: 'SEGUNDO_FACTOR_REQUERIDO' });

      await json(vieja, '/api/v1/auth/2fa/configurar'); // regenerar antes de confirmar sobrescribe
      const c = await json(vieja, '/api/v1/auth/2fa/configurar');
      expect(c.statusCode).toBe(200);
      expect(Object.keys(c.json<object>())).toEqual(['uri']);
      const { uri } = c.json<{ uri: string }>();
      expect(uri).toMatch(/^otpauth:\/\/totp\/CMP:/);
      expect(new URL(uri).searchParams.get('issuer')).toBe('CMP');
      expect(decodeURIComponent(uri)).toContain(email);
      const secreto = secretoDeUri(uri);
      // antes de confirmar el 2FA sigue inactivo y el secreto va cifrado
      const previo = await filaUsuario(cuentas.nuevo.id);
      expect(previo.totpActivo).toBe(false);
      expect(previo.totpSecretoCifrado![0]).toBe(1);
      expect(previo.totpSecretoCifrado!.includes(Buffer.from(secreto))).toBe(false);

      const mal = await verificar(vieja, '000000');
      expect(mal.statusCode).toBe(401);
      expect(mal.json()).toMatchObject({ codigo: 'CODIGO_INVALIDO' });

      const v = await verificar(vieja, generateSync({ secret: secreto }));
      expect(v.statusCode).toBe(200);
      const cuerpo = v.json<{ usuario: { email: string }; codigosRecuperacion: string[] }>();
      expect(cuerpo.usuario.email).toBe(email);
      expect(cuerpo.codigosRecuperacion).toHaveLength(10);
      for (const x of cuerpo.codigosRecuperacion) expect(x).toMatch(/^[A-Z2-7]{8}-[A-Z2-7]{8}$/);

      const nueva = cookieDe(v).valor;
      expect(nueva).not.toBe(vieja);
      expect(cookieDe(v).linea).toMatch(/HttpOnly/i);
      expect(cookieDe(v).linea).toMatch(/Secure/i);
      expect((await conCookie('GET', '/api/v1/auth/yo', vieja)).statusCode).toBe(401);
      expect((await conCookie('GET', '/api/v1/auth/yo', nueva)).statusCode).toBe(200);

      const u = await filaUsuario(cuentas.nuevo.id);
      expect(u).toMatchObject({ totpActivo: true, intentosFallidos: 0 });
      expect(u.totpUltimoPaso).toBeGreaterThan(0);
      expect(u.codigosRecuperacionHash).toEqual(cuerpo.codigosRecuperacion.map(hashDeCodigo));
      expect(u.codigosRecuperacionHash).toHaveLength(10);
      expect((await ultimaSesion(cuentas.nuevo.id)).segundoFactorEn).not.toBeNull();

      // con el 2FA activo y sesión completa ya no se puede configurar ni verificar de nuevo
      expect((await json(nueva, '/api/v1/auth/2fa/configurar')).statusCode).toBe(409);
      expect((await verificar(nueva, '123456')).statusCode).toBe(409);
      // un login posterior pide verificar
      expect((await login(credenciales(email))).json()).toMatchObject({
        segundoFactor: 'verificar',
      });
    });

    it('configurar con el 2FA ya activo: 409 CONFLICTO', async () => {
      const l = await login(credenciales(cuentas.principal.email));
      const r = await json(cookieDe(l).valor, '/api/v1/auth/2fa/configurar');
      expect(r.statusCode).toBe(409);
      expect(r.json()).toMatchObject({ codigo: 'CONFLICTO' });
    });

    it('verificar sin haber configurado un secreto: 409', async () => {
      const l = await login(credenciales(cuentas.nuevo2.email));
      expect((await verificar(cookieDe(l).valor, '123456')).statusCode).toBe(409);
    });

    it('anti-replay: el mismo código no sirve en otra sesión', async () => {
      const email = cuentas.replay.email;
      const codigo = codigoTotp(email);
      const a = await verificar(cookieDe(await login(credenciales(email))).valor, codigo);
      expect(a.statusCode).toBe(200);
      expect(Object.keys(a.json<object>())).toEqual(['usuario']);
      const b = await verificar(cookieDe(await login(credenciales(email))).valor, codigo);
      expect(b.statusCode).toBe(401);
      expect(b.json()).toMatchObject({ codigo: 'CODIGO_INVALIDO' });
    });

    it('código de recuperación: entra una vez, tolera formato y ya no sirve de nuevo', async () => {
      const email = cuentas.recup.email;
      const r = await verificar(
        cookieDe(await login(credenciales(email))).valor,
        ' abcdefgh 23456723 ',
      );
      expect(r.statusCode).toBe(200);
      expect(r.json()).toMatchObject({ codigosRestantes: 1 });
      expect((await filaUsuario(cuentas.recup.id)).codigosRecuperacionHash).toHaveLength(1);
      const otra = await verificar(
        cookieDe(await login(credenciales(email))).valor,
        'ABCDEFGH-23456723',
      );
      expect(otra.statusCode).toBe(401);
      expect(otra.json()).toMatchObject({ codigo: 'CODIGO_INVALIDO' });
    });

    it('límite 5/min por sesión (429) y 5 fallos bloquean la cuenta (423)', async () => {
      const email = cuentas.bloq2fa.email;
      const valor = cookieDe(await login(credenciales(email))).valor;
      for (let i = 0; i < 5; i++)
        expect((await verificar(valor, 'ZZZZZZZZ-ZZZZZZZZ')).statusCode).toBe(401);
      const l = await verificar(valor, codigoTotp(email));
      expect(l.statusCode).toBe(429);
      expect(l.headers['retry-after']).toBeDefined();

      await redis.del(`${prefijo}:limite:2fa:${(await ultimaSesion(cuentas.bloq2fa.id)).id}`);
      const b = await verificar(valor, codigoTotp(email));
      expect(b.statusCode).toBe(423);
      expect(b.json()).toMatchObject({ codigo: 'CUENTA_BLOQUEADA' });
      expect((await filaUsuario(cuentas.bloq2fa.id)).intentosFallidos).toBe(5);
    });

    it('sin sesión: configurar y verificar dan 401; logout con sesión pendiente da 204', async () => {
      for (const url of ['/api/v1/auth/2fa/configurar', '/api/v1/auth/2fa/verificar'])
        expect(
          (await app.inject({ method: 'POST', url, headers: { ...H }, payload: {} })).statusCode,
        ).toBe(401);
      const valor = cookieDe(await login(credenciales(cuentas.principal.email))).valor;
      expect((await json(valor, '/api/v1/auth/logout')).statusCode).toBe(204);
      expect((await json(valor, '/api/v1/auth/2fa/verificar', { codigo: '1' })).statusCode).toBe(
        401,
      );
    });

    it('verificar con cuerpo inválido: 400 VALIDACION', async () => {
      const valor = cookieDe(await login(credenciales(cuentas.principal.email))).valor;
      const r = await json(valor, '/api/v1/auth/2fa/verificar', { codigo: 123 });
      expect(r.statusCode).toBe(400);
      expect(r.json()).toMatchObject({ codigo: 'VALIDACION' });
    });
  });
});

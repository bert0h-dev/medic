/**
 * Escritura de catálogos (E2E HTTP: AppModule + Fastify inject) contra PostgreSQL y Redis.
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
import { configurarAppHttp } from '../../src/plataforma/http/configurar-app.js';
import { limpiarAuditoria } from './auditoria-ayuda.js';

const hay = Boolean(
  process.env['DATABASE_URL'] &&
  process.env['DATABASE_URL_MIGRACIONES'] &&
  process.env['REDIS_URL'],
);
if (!hay) console.warn('Integración admin-catalogos omitida: faltan DATABASE_URL*, REDIS_URL');

const CONTRASENA = 'Contrasena-De-Prueba-123';
const H = { 'x-requested-with': 'test', 'content-type': 'application/json' };
type Metodo = 'GET' | 'POST' | 'PATCH';

describe.skipIf(!hay)('administración de catálogos (E2E)', () => {
  const slug = `k${randomUUID().slice(0, 8)}`;
  const A = randomUUID();
  const B = randomUUID(); // segundo tenant, solo para RLS
  const sede1 = randomUUID();
  const sedeB = randomUUID();
  const espB = randomUUID();
  const listaB = randomUUID();
  const admin = { id: randomUUID(), email: `adm-${randomUUID().slice(0, 6)}@prueba.local` };
  const recep = { id: randomUUID(), email: `rec-${randomUUID().slice(0, 6)}@prueba.local` };
  const secretos = new Map([admin, recep].map((u) => [u.email, generateSecret()]));

  let app: NestFastifyApplication;
  let dueno: pg.Pool;
  let redis: Redis;
  let prefijo: string;
  let n = 0;
  let c = ''; // cookie del administrador
  const bd = <T>(t: string, fn: Parameters<typeof conTransaccion<T>>[2]) =>
    conTransaccion(drizzle(dueno), t, fn);

  const ip = () =>
    `10.${String(Date.now() % 250)}.${String(n++ % 250)}.${String(Math.floor(Math.random() * 250))}`;
  const cookieDe = (r: { headers: Record<string, unknown> }) => {
    const sc = r.headers['set-cookie'];
    return /^sesion=([^;]*)/.exec(Array.isArray(sc) ? String(sc[0]) : String(sc))?.[1] ?? '';
  };
  const peticion = (metodo: Metodo, url: string, cookie: string, payload?: object) =>
    app.inject({
      method: metodo,
      url: `/api/v1${url}`,
      headers: { ...H, cookie: `sesion=${cookie}`, 'x-forwarded-for': ip() },
      ...((payload ?? metodo !== 'GET') && { payload: payload ?? {} }),
    });
  const entrar = async (email: string) => {
    const headers = (cookie?: string) => ({
      ...H,
      ...(cookie && { cookie: `sesion=${cookie}` }),
      'x-forwarded-for': ip(),
    });
    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: headers(),
      payload: { tenant: slug, email, contrasena: CONTRASENA },
    });
    expect(login.statusCode).toBe(200);
    const v = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/2fa/verificar',
      headers: headers(cookieDe(login)),
      payload: { codigo: generateSync({ secret: secretos.get(email)! }) },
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
  const json = async <T = Record<string, unknown>>(
    metodo: Metodo,
    url: string,
    payload?: object,
    esperado = 200,
  ) => {
    const r = await peticion(metodo, url, c, payload);
    expect(r.statusCode, `${metodo} ${url}: ${r.body}`).toBe(esperado);
    return r.json<T>();
  };
  const crearServicio = (codigo: string) =>
    json<{ id: string }>(
      'POST',
      '/catalogos/servicios',
      { codigo, nombreEs: codigo, tipo: 'consulta' },
      201,
    );
  const crearLista = (codigo: string, moneda = 'MXN') =>
    json<{ id: string }>(
      'POST',
      '/catalogos/listas-precio',
      { codigo, nombre: codigo, moneda },
      201,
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
    await bd(B, async (tx) => {
      await tx.insert(tenant).values({ id: B, nombre: `T B ${slug}`, slug: `${slug}b` });
      await tx.insert(sede).values({
        id: sedeB,
        tenantId: B,
        codigo: 'SB',
        nombre: 'Sede B',
        zonaHoraria: 'America/Tijuana',
        monedaBase: 'MXN',
      });
      await tx.insert(especialidad).values({ id: espB, tenantId: B, codigo: 'x', nombreEs: 'X' });
      await tx
        .insert(listaPrecio)
        .values({ id: listaB, tenantId: B, codigo: 'b', nombre: 'B', moneda: 'MXN' });
    });
    await bd(A, async (tx) => {
      await tx.insert(sede).values({
        id: sede1,
        tenantId: A,
        codigo: 'S1',
        nombre: 'Sede 1',
        zonaHoraria: 'America/Tijuana',
        monedaBase: 'MXN',
      });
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
          apellidos: 'AdminCatalogos',
          passwordHash: hash,
          totpActivo: true,
          totpSecretoCifrado: cifrar(secretos.get(u.email)!, config.totpClaveCifrado),
        });
        await tx
          .insert(usuarioRol)
          .values({ tenantId: A, usuarioId: u.id, rolId: roles.get(codigo)!, sedeId: sede1 });
      }
    });
    c = await entrar(admin.email);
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
          `${prefijo}:permisos:${s.id}:0:0`,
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
        await tx.delete(especialidad).where(eq(especialidad.tenantId, A));
        await tx.delete(sede).where(eq(sede.tenantId, A));
        await tx.delete(tenant).where(eq(tenant.id, A));
      });
      await bd(B, async (tx) => {
        await tx.delete(listaPrecio).where(eq(listaPrecio.tenantId, B));
        await tx.delete(especialidad).where(eq(especialidad.tenantId, B));
        await tx.delete(sede).where(eq(sede.tenantId, B));
        await tx.delete(tenant).where(eq(tenant.id, B));
      });
    } finally {
      await app.close();
      redis.disconnect();
      await dueno.end();
    }
  });

  it('sin permiso: 403 en los endpoints de administración', async () => {
    const r = await entrar(recep.email);
    const id = randomUUID();
    const rutas: [Metodo, string][] = [
      ['POST', '/catalogos/especialidades'],
      ['PATCH', `/catalogos/especialidades/${id}`],
      ['POST', '/catalogos/servicios'],
      ['PATCH', `/catalogos/servicios/${id}`],
      ['POST', `/catalogos/servicios/${id}/activar`],
      ['POST', `/catalogos/servicios/${id}/desactivar`],
      ['POST', '/catalogos/listas-precio'],
      ['PATCH', `/catalogos/listas-precio/${id}`],
      ['POST', `/catalogos/listas-precio/${id}/default`],
      ['POST', '/catalogos/precios'],
      ['POST', '/catalogos/precios/cambiar'],
      ['POST', `/catalogos/precios/${id}/cerrar`],
      ['GET', '/catalogos/tasas-impuesto'],
      ['POST', '/catalogos/tasas-impuesto'],
      ['POST', `/catalogos/tasas-impuesto/${id}/cerrar`],
    ];
    for (const [m, url] of rutas) {
      const res = await peticion(m, url, r, {});
      expect(res.statusCode, `${m} ${url}`).toBe(403);
      expect(res.json()).toMatchObject({ codigo: 'ACCESO_DENEGADO' });
    }
  });

  describe('especialidades y servicios', () => {
    let esp = '';
    it('especialidades: crea, edita, rechaza duplicado y audita', async () => {
      const e = await json<{ id: string }>(
        'POST',
        '/catalogos/especialidades',
        { codigo: 'cardio', nombreEs: 'Cardiología' },
        201,
      );
      esp = e.id;
      await json('POST', '/catalogos/especialidades', { codigo: 'cardio', nombreEs: 'Otra' }, 409);
      await json('PATCH', `/catalogos/especialidades/${esp}`, { nombreEn: 'Cardiology' });
      await json('PATCH', `/catalogos/especialidades/${randomUUID()}`, { nombreEn: 'x' }, 404);
      const lista = await json<{ codigo: string }[]>('GET', '/catalogos/especialidades');
      expect(lista.map((x) => x.codigo)).toEqual(['cardio']); // la de otro tenant no aparece
      expect((await eventos('especialidad')).map((x) => x.accion)).toEqual(['crear', 'actualizar']);
    });

    it('servicios: valida, no acepta especialidad de otro tenant, activa/desactiva y filtra', async () => {
      const s = await json<{ id: string; activo: boolean }>(
        'POST',
        '/catalogos/servicios',
        {
          codigo: 'ecg',
          nombreEs: 'Electrocardiograma',
          tipo: 'procedimiento',
          especialidadId: esp,
          duracionMin: 20,
        },
        201,
      );
      expect(s.activo).toBe(true);
      await json(
        'POST',
        '/catalogos/servicios',
        { codigo: 'ecg', nombreEs: 'Dup', tipo: 'consulta' },
        409,
      );
      await json(
        'POST',
        '/catalogos/servicios',
        { codigo: 'a', nombreEs: 'A', tipo: 'rarisimo' },
        400,
      );
      await json(
        'POST',
        '/catalogos/servicios',
        { codigo: 'a', nombreEs: 'A', tipo: 'consulta', duracionMin: 0 },
        400,
      );
      await json(
        'POST',
        '/catalogos/servicios',
        { codigo: 'a', nombreEs: 'A', tipo: 'consulta', especialidadId: espB },
        400,
      );
      await json('PATCH', `/catalogos/servicios/${s.id}`, { especialidadId: espB }, 400);
      await json('PATCH', `/catalogos/servicios/${s.id}`, { codigo: 'nuevo' }, 400); // el código no cambia

      expect(await json('POST', `/catalogos/servicios/${s.id}/desactivar`)).toMatchObject({
        activo: false,
      });
      expect(await json<unknown[]>('GET', '/catalogos/servicios?activo=true')).toHaveLength(0);
      expect(await json<unknown[]>('GET', '/catalogos/servicios?activo=false')).toHaveLength(1);
      expect(await json<unknown[]>('GET', '/catalogos/servicios')).toHaveLength(1);
      await json('GET', '/catalogos/servicios?activo=quizas', undefined, 400);
      await json('POST', `/catalogos/servicios/${s.id}/activar`);
      await json('PATCH', `/catalogos/servicios/${s.id}`, { nombreEs: 'ECG', duracionMin: 30 });
      const ev = await eventos('servicio');
      expect(ev.map((x) => x.accion)).toEqual(['crear', 'desactivar', 'activar', 'actualizar']);
      expect(ev[3]).toMatchObject({
        antes: { nombreEs: 'Electrocardiograma', duracionMin: 20 },
        despues: { nombreEs: 'ECG', duracionMin: 30 },
      });
    });
  });

  describe('listas de precio', () => {
    it('crea, valida y cambia la moneda solo si no tiene precios', async () => {
      const l = await crearLista('l-moneda');
      await json(
        'POST',
        '/catalogos/listas-precio',
        { codigo: 'l-moneda', nombre: 'x', moneda: 'MXN' },
        409,
      );
      await json(
        'POST',
        '/catalogos/listas-precio',
        { codigo: 'z', nombre: 'x', moneda: 'EUR' },
        400,
      );
      expect(
        await json('PATCH', `/catalogos/listas-precio/${l.id}`, { moneda: 'USD' }),
      ).toMatchObject({ moneda: 'USD' });

      const svc = await crearServicio('svc-moneda');
      await json(
        'POST',
        '/catalogos/precios',
        { listaPrecioId: l.id, servicioId: svc.id, monto: '10.00', desde: '2026-01-01' },
        201,
      );
      await json('PATCH', `/catalogos/listas-precio/${l.id}`, { moneda: 'MXN' }, 409);
      await json('PATCH', `/catalogos/listas-precio/${l.id}`, {
        nombre: 'Renombrada',
        moneda: 'USD',
      }); // misma moneda: sí
    });

    it('es_default es único por tenant (también con peticiones simultáneas); no sirve una inactiva', async () => {
      const [x, y, z] = await Promise.all([
        crearLista('d-x'),
        crearLista('d-y'),
        crearLista('d-z'),
      ]);
      const defaults = async () =>
        (await json<{ id: string; esDefault: boolean }[]>('GET', '/catalogos/listas-precio'))
          .filter((l) => l.esDefault)
          .map((l) => l.id);
      await json('POST', `/catalogos/listas-precio/${x.id}/default`);
      expect(await defaults()).toEqual([x.id]);
      await json('POST', `/catalogos/listas-precio/${y.id}/default`);
      expect(await defaults()).toEqual([y.id]);
      await Promise.all([
        json('POST', `/catalogos/listas-precio/${x.id}/default`),
        json('POST', `/catalogos/listas-precio/${z.id}/default`),
      ]);
      expect(await defaults()).toHaveLength(1);

      await json('PATCH', `/catalogos/listas-precio/${y.id}`, { activa: false });
      await json('POST', `/catalogos/listas-precio/${y.id}/default`, undefined, 409);
      const actual = (await defaults())[0]!;
      await json('PATCH', `/catalogos/listas-precio/${actual}`, { activa: false }, 409); // la default no se desactiva
      await json('POST', `/catalogos/listas-precio/${listaB}/default`, undefined, 404); // de otro tenant
      expect((await eventos('lista_precio')).length).toBeGreaterThan(5);
    });
  });

  describe('precios', () => {
    let lista = '';
    let svc = '';
    const p = (o: object) => ({
      listaPrecioId: lista,
      servicioId: svc,
      monto: '100.00',
      desde: '2026-01-01',
      ...o,
    });
    const monto = async (fecha: string) =>
      (
        await json<{ precio: { monto: string } | null }>(
          'GET',
          `/catalogos/precio?listaPrecioId=${lista}&servicioId=${svc}&fecha=${fecha}`,
        )
      ).precio?.monto ?? null;

    it('crea, lista con filtros; traslape 409; referencias de otro tenant 400', async () => {
      lista = (await crearLista('p-mxn')).id;
      svc = (await crearServicio('p-svc')).id;
      const cerrado = await json<{ id: string }>(
        'POST',
        '/catalogos/precios',
        p({ hasta: '2026-06-30' }),
        201,
      );
      expect(cerrado).toMatchObject({
        monto: '100.00',
        vigenteDesde: '2026-01-01',
        vigenteHasta: '2026-06-30',
      });

      const t = await peticion('POST', '/catalogos/precios', c, p({ desde: '2026-06-30' }));
      expect(t.statusCode).toBe(409);
      expect(t.json()).toMatchObject({ codigo: 'VIGENCIA_TRASLAPADA' });
      await json('POST', '/catalogos/precios', p({ sedeId: sede1, monto: '90.00' }), 201); // otra combinación: sí
      await json('POST', '/catalogos/precios', p({ desde: '2026-07-01', monto: '120.00' }), 201);

      await json('POST', '/catalogos/precios', p({ monto: '-1' }), 400);
      await json('POST', '/catalogos/precios', p({ monto: '10.123' }), 400);
      await json(
        'POST',
        '/catalogos/precios',
        p({ desde: '2026-02-01', hasta: '2026-01-01' }),
        400,
      );
      await json(
        'POST',
        '/catalogos/precios',
        p({ listaPrecioId: listaB, desde: '2030-01-01' }),
        400,
      );
      await json('POST', '/catalogos/precios', p({ sedeId: sedeB, desde: '2030-01-01' }), 400);

      const todos = await json<unknown[]>(
        'GET',
        `/catalogos/precios?listaPrecioId=${lista}&servicioId=${svc}`,
      );
      expect(todos).toHaveLength(3);
      const vigentes = await json<{ monto: string; sedeId: string | null }[]>(
        'GET',
        `/catalogos/precios?listaPrecioId=${lista}&vigentesEn=2026-08-01`,
      );
      expect(vigentes.map((v) => v.monto)).toEqual(['90.00', '120.00']);
      await json('GET', '/catalogos/precios?vigentesEn=ayer', undefined, 400);
    });

    it('cerrar: hasta >= desde, solo vigencias abiertas, 404 si es de otro tenant', async () => {
      const abierto = await json<{ id: string }>(
        'POST',
        '/catalogos/precios',
        p({ medicoId: randomUUID(), desde: '2027-01-01', monto: '95.00' }),
        201,
      );
      await json('POST', `/catalogos/precios/${abierto.id}/cerrar`, { hasta: '2026-12-31' }, 400);
      await json('POST', `/catalogos/precios/${abierto.id}/cerrar`, { hasta: 'mañana' }, 400);
      expect(
        await json('POST', `/catalogos/precios/${abierto.id}/cerrar`, { hasta: '2027-01-01' }),
      ).toMatchObject({ vigenteHasta: '2027-01-01' });
      await json('POST', `/catalogos/precios/${abierto.id}/cerrar`, { hasta: '2027-02-01' }, 409);
      await json('POST', `/catalogos/precios/${randomUUID()}/cerrar`, { hasta: '2027-02-01' }, 404);
      expect((await eventos('precio')).map((e) => e.accion)).toContain('cerrar');
    });

    it('cambiar: cierra el vigente y crea el nuevo en una transacción; resolverPrecio lo ve desde la fecha', async () => {
      const [vigente] = (
        await json<{ id: string; sedeId: string | null; vigenteHasta: string | null }[]>(
          'GET',
          `/catalogos/precios?listaPrecioId=${lista}&servicioId=${svc}&vigentesEn=2026-08-01`,
        )
      ).filter((x) => x.sedeId === null);
      expect(vigente!.vigenteHasta).toBeNull();
      expect(await monto('2026-12-31')).toBe('120.00');

      const r = await json<{
        cerrado: { vigenteHasta: string };
        nuevo: { monto: string; vigenteDesde: string; vigenteHasta: string | null };
      }>('POST', '/catalogos/precios/cambiar', {
        precioId: vigente!.id,
        monto: '150.00',
        desde: '2027-01-01',
      });
      expect(r.cerrado.vigenteHasta).toBe('2026-12-31');
      expect(r.nuevo).toMatchObject({
        monto: '150.00',
        vigenteDesde: '2027-01-01',
        vigenteHasta: null,
      });
      expect(await monto('2026-12-31')).toBe('120.00');
      expect(await monto('2027-01-01')).toBe('150.00');

      // el precio ya cerrado no se cambia
      await json(
        'POST',
        '/catalogos/precios/cambiar',
        { precioId: vigente!.id, monto: '1.00', desde: '2028-01-01' },
        409,
      );
    });

    it('cambiar con desde inválido no deja nada a medias', async () => {
      const generales = async () =>
        (
          await json<
            {
              id: string;
              sedeId: string | null;
              vigenteDesde: string;
              vigenteHasta: string | null;
              monto: string;
            }[]
          >(
            'GET',
            `/catalogos/precios?listaPrecioId=${lista}&servicioId=${svc}&vigentesEn=2027-06-01`,
          )
        ).filter((x) => x.sedeId === null);
      const [abierto] = await generales();
      // desde == vigente_desde: el cierre quedaría antes de empezar
      await json(
        'POST',
        '/catalogos/precios/cambiar',
        { precioId: abierto!.id, monto: '1.00', desde: abierto!.vigenteDesde },
        400,
      );
      expect(await generales()).toMatchObject([
        { id: abierto!.id, vigenteHasta: null, monto: '150.00' },
      ]);
      await json(
        'POST',
        '/catalogos/precios/cambiar',
        { precioId: randomUUID(), monto: '1.00', desde: '2030-01-01' },
        404,
      );
    });
  });

  describe('tasas de impuesto', () => {
    const t = (o: object) => ({
      categoriaFiscal: 'insumo',
      tipoFactor: 'Tasa',
      tasa: '0.080000',
      desde: '2026-01-01',
      ...o,
    });

    it('crea, traslape 409, validaciones, cierra y audita', async () => {
      const a = await json<{ id: string; tasa: string }>(
        'POST',
        '/catalogos/tasas-impuesto',
        t({}),
        201,
      );
      expect(a.tasa).toBe('0.080000');
      await json('POST', '/catalogos/tasas-impuesto', t({ desde: '2026-06-01' }), 409);
      await json('POST', '/catalogos/tasas-impuesto', t({ sedeId: sede1 }), 201); // por sede no choca
      await json(
        'POST',
        '/catalogos/tasas-impuesto',
        t({ tipoFactor: 'Exento', categoriaFiscal: 'otro' }),
        400,
      ); // Exento con tasa
      await json(
        'POST',
        '/catalogos/tasas-impuesto',
        t({ tasa: null, categoriaFiscal: 'otro' }),
        400,
      ); // Tasa sin tasa
      await json(
        'POST',
        '/catalogos/tasas-impuesto',
        t({ tasa: '1.5', categoriaFiscal: 'otro' }),
        400,
      );
      await json(
        'POST',
        '/catalogos/tasas-impuesto',
        t({ sedeId: sedeB, categoriaFiscal: 'otro' }),
        400,
      );
      await json(
        'POST',
        '/catalogos/tasas-impuesto',
        t({ tipoFactor: 'Exento', tasa: null, categoriaFiscal: 'servicio_medico' }),
        201,
      );

      await json('POST', `/catalogos/tasas-impuesto/${a.id}/cerrar`, { hasta: '2025-12-31' }, 400);
      await json('POST', `/catalogos/tasas-impuesto/${a.id}/cerrar`, { hasta: '2026-12-31' });
      await json('POST', `/catalogos/tasas-impuesto/${a.id}/cerrar`, { hasta: '2027-12-31' }, 409);
      await json(
        'POST',
        '/catalogos/tasas-impuesto',
        t({ desde: '2027-01-01', tasa: '0.160000' }),
        201,
      ); // contigua
      expect(await json<unknown[]>('GET', '/catalogos/tasas-impuesto')).toHaveLength(4);
      expect((await eventos('tasa_impuesto')).map((e) => e.accion)).toContain('cerrar');
    });
  });
});

/**
 * Verifica que la infraestructura de desarrollo esté lista (tarea 1.2 · ADR-010).
 *
 * Uso: pnpm infra:verificar [--estricto]
 *  - Sin --estricto, los servicios sin configurar (p. ej. Neon sin DATABASE_URL) se reportan
 *    como pendientes y no hacen fallar el comando; con --estricto, sí.
 */
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { Redis } from 'ioredis';
import pg from 'pg';

import { config, ocultarCredenciales } from './config.ts';
import { crearClienteS3 } from './s3.ts';

type Estado = 'ok' | 'pendiente' | 'error';
interface Resultado {
  servicio: string;
  estado: Estado;
  detalle: string;
  avisos?: string[];
}

const VERSION_MAYOR_PG = 18;
const EXTENSIONES = ['pg_trgm', 'unaccent', 'btree_gist', 'pgcrypto', 'citext'];

const pendiente = (servicio: string, variable: string): Resultado => ({
  servicio,
  estado: 'pendiente',
  detalle: `falta ${variable} en .env (ver .env.example)`,
});

const mensajeError = (e: unknown): string => (e instanceof Error ? e.message : String(e));

// ── Neon: conexión con pooler (la que usa la aplicación) ──────────────────────
const verificarNeonPooler = async (): Promise<Resultado> => {
  const servicio = 'Neon · app (pooler)';
  const url = config.db.url;
  if (!url) return pendiente(servicio, 'DATABASE_URL');

  const avisos: string[] = [];
  if (!new URL(url).hostname.includes('-pooler')) {
    avisos.push('DATABASE_URL no usa el endpoint con pooler (el host debería contener "-pooler")');
  }

  const cliente = new pg.Client({ connectionString: url, connectionTimeoutMillis: 10_000 });
  try {
    await cliente.connect();
    const { rows } = await cliente.query<{ version: string; usuario: string; bd: string }>(
      `SELECT current_setting('server_version_num') AS version,
              current_user AS usuario, current_database() AS bd`,
    );
    const fila = rows[0];
    if (!fila) throw new Error('Sin respuesta de la base de datos');
    const mayor = Math.floor(Number(fila.version) / 10_000);
    if (mayor !== VERSION_MAYOR_PG) {
      avisos.push(`PostgreSQL ${mayor}; se esperaba ${VERSION_MAYOR_PG} (ADR-010)`);
    }

    // El contexto de tenant debe vivir solo dentro de la transacción (compatible con el pooler)
    const tenant = '00000000-0000-0000-0000-000000000001';
    await cliente.query('BEGIN');
    await cliente.query(`SELECT set_config('app.tenant_id', $1, true)`, [tenant]);
    const dentro = await cliente.query<{ t: string | null }>(
      `SELECT current_setting('app.tenant_id', true) AS t`,
    );
    await cliente.query('COMMIT');
    const fuera = await cliente.query<{ t: string | null }>(
      `SELECT current_setting('app.tenant_id', true) AS t`,
    );
    if (dentro.rows[0]?.t !== tenant)
      throw new Error('set_config no aplicó dentro de la transacción');
    if (fuera.rows[0]?.t)
      throw new Error('El contexto de tenant sobrevivió fuera de la transacción');

    return {
      servicio,
      estado: 'ok',
      detalle: `PostgreSQL ${mayor} · bd ${fila.bd} · rol ${fila.usuario} · contexto de tenant por transacción ✓`,
      avisos,
    };
  } catch (e) {
    return { servicio, estado: 'error', detalle: mensajeError(e), avisos };
  } finally {
    await cliente.end().catch(() => undefined);
  }
};

// ── Neon: conexión directa (migraciones) ──────────────────────────────────────
const verificarNeonDirecta = async (): Promise<Resultado> => {
  const servicio = 'Neon · migraciones (directa)';
  const url = config.db.urlMigraciones;
  if (!url) return pendiente(servicio, 'DATABASE_URL_MIGRACIONES');

  const avisos: string[] = [];
  if (new URL(url).hostname.includes('-pooler')) {
    avisos.push(
      'DATABASE_URL_MIGRACIONES usa el pooler; las migraciones deben ir por el endpoint directo',
    );
  }

  const cliente = new pg.Client({ connectionString: url, connectionTimeoutMillis: 10_000 });
  try {
    await cliente.connect();
    const { rows } = await cliente.query<{ name: string }>(
      'SELECT name FROM pg_available_extensions WHERE name = ANY($1)',
      [EXTENSIONES],
    );
    const disponibles = new Set(rows.map((r) => r.name));
    const faltantes = EXTENSIONES.filter((x) => !disponibles.has(x));
    if (faltantes.length > 0) {
      return {
        servicio,
        estado: 'error',
        detalle: `extensiones no disponibles: ${faltantes.join(', ')}`,
        avisos,
      };
    }
    return {
      servicio,
      estado: 'ok',
      detalle: `${ocultarCredenciales(url).replace(/\?.*$/, '')} · extensiones disponibles ✓`,
      avisos,
    };
  } catch (e) {
    return { servicio, estado: 'error', detalle: mensajeError(e), avisos };
  } finally {
    await cliente.end().catch(() => undefined);
  }
};

// ── Upstash Redis ─────────────────────────────────────────────────────────────
const verificarRedis = async (): Promise<Resultado> => {
  const servicio = 'Upstash Redis';
  const url = config.redis.url;
  if (!url) return pendiente(servicio, 'REDIS_URL');

  const avisos: string[] = [];
  if (!url.startsWith('rediss://')) {
    avisos.push(
      new URL(url).hostname.endsWith('.upstash.io')
        ? 'Upstash exige TLS: cambia redis:// por rediss:// en REDIS_URL'
        : 'REDIS_URL no usa TLS (rediss://)',
    );
  }

  const redis = new Redis(url, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    connectTimeout: 10_000,
  });
  try {
    await redis.connect();
    const inicio = performance.now();
    await redis.ping();
    const latencia = Math.round(performance.now() - inicio);
    const clave = `${config.redis.prefijo}:verificacion`;
    await redis.set(clave, 'ok', 'EX', 30);
    const valor = await redis.get(clave);
    await redis.del(clave);
    if (valor !== 'ok') throw new Error('El valor leído de Redis no coincide con el escrito');
    return {
      servicio,
      estado: 'ok',
      detalle: `PING ${latencia} ms · escritura/lectura con prefijo "${config.redis.prefijo}" ✓`,
      avisos,
    };
  } catch (e) {
    return { servicio, estado: 'error', detalle: mensajeError(e), avisos };
  } finally {
    redis.disconnect();
  }
};

// ── Almacenamiento S3 (MinIO local) ───────────────────────────────────────────
const verificarS3 = async (): Promise<Resultado> => {
  const servicio = 'S3 (MinIO local)';
  const s3 = crearClienteS3();
  const clave = `verificacion/${String(Date.now())}.txt`;
  try {
    await s3.send(
      new PutObjectCommand({
        Bucket: config.s3.bucket,
        Key: clave,
        Body: 'ok',
        ContentType: 'text/plain',
      }),
    );
    const obj = await s3.send(new GetObjectCommand({ Bucket: config.s3.bucket, Key: clave }));
    const contenido = await obj.Body?.transformToString();
    await s3.send(new DeleteObjectCommand({ Bucket: config.s3.bucket, Key: clave }));
    if (contenido !== 'ok') throw new Error('El objeto leído no coincide con el escrito');
    return {
      servicio,
      estado: 'ok',
      detalle: `bucket "${config.s3.bucket}" · escritura/lectura ✓`,
    };
  } catch (e) {
    const sugerencia = ' (¿corriste pnpm dev:infra y pnpm infra:preparar?)';
    return { servicio, estado: 'error', detalle: mensajeError(e) + sugerencia };
  } finally {
    s3.destroy();
  }
};

// ── Gotenberg: genera un PDF real ─────────────────────────────────────────────
const verificarGotenberg = async (): Promise<Resultado> => {
  const servicio = 'Gotenberg (PDF)';
  try {
    const html = '<!doctype html><html><body><h1>Receta de prueba · ñáé</h1></body></html>';
    const form = new FormData();
    form.append('files', new Blob([html], { type: 'text/html' }), 'index.html');
    const resp = await fetch(`${config.gotenbergUrl}/forms/chromium/convert/html`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(30_000),
    });
    if (!resp.ok) throw new Error(`HTTP ${String(resp.status)}`);
    const pdf = Buffer.from(await resp.arrayBuffer());
    if (pdf.subarray(0, 4).toString() !== '%PDF') throw new Error('La respuesta no es un PDF');
    return { servicio, estado: 'ok', detalle: `HTML → PDF (${String(pdf.length)} bytes) ✓` };
  } catch (e) {
    return { servicio, estado: 'error', detalle: mensajeError(e) };
  }
};

// ── Mailpit ───────────────────────────────────────────────────────────────────
const verificarMailpit = async (): Promise<Resultado> => {
  const servicio = 'Mailpit (correo)';
  try {
    const resp = await fetch(`${config.mailpitUrl}/api/v1/info`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) throw new Error(`HTTP ${String(resp.status)}`);
    const info = (await resp.json()) as { Version?: string };
    return {
      servicio,
      estado: 'ok',
      detalle: `versión ${info.Version ?? '?'} · UI en ${config.mailpitUrl}`,
    };
  } catch (e) {
    return { servicio, estado: 'error', detalle: mensajeError(e) };
  }
};

// ── Ejecución ─────────────────────────────────────────────────────────────────
const estricto = process.argv.includes('--estricto');
const resultados = await Promise.all([
  verificarS3(),
  verificarGotenberg(),
  verificarMailpit(),
  verificarNeonPooler(),
  verificarNeonDirecta(),
  verificarRedis(),
]);

const icono: Record<Estado, string> = { ok: '✓', pendiente: '…', error: '✗' };
console.log('\nInfraestructura de desarrollo\n');
for (const r of resultados) {
  console.log(`  ${icono[r.estado]} ${r.servicio.padEnd(30)} ${r.detalle}`);
  for (const aviso of r.avisos ?? []) console.log(`      ⚠ ${aviso}`);
}

const errores = resultados.filter((r) => r.estado === 'error').length;
const pendientes = resultados.filter((r) => r.estado === 'pendiente').length;
console.log(
  `\n  ${String(resultados.length - errores - pendientes)} ok · ${String(pendientes)} pendientes · ${String(errores)} con error\n`,
);
process.exitCode = errores > 0 || (estricto && pendientes > 0) ? 1 : 0;

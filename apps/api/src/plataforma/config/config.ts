/**
 * Configuración del backend leída de variables de entorno y validada con Zod.
 * Si falta algo o es inválido, el proceso no arranca (falla rápido y con un mensaje claro).
 * Variables documentadas en .env.example (raíz del monorepo).
 */
import { z } from 'zod';

const urlCon = (protocolo: RegExp) => z.url({ protocol: protocolo });

export const NIVELES_LOG = ['error', 'warn', 'log', 'debug', 'verbose'] as const;
export type NivelLog = (typeof NIVELES_LOG)[number];

const esquemaEntorno = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().min(1).default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  LOG_NIVEL: z.enum(NIVELES_LOG).default('log'),

  // Intervalo del despachador del outbox (mínimo 200 ms para no saturar la BD)
  OUTBOX_INTERVALO_MS: z.coerce.number().int().min(200).default(1000),

  DATABASE_URL: urlCon(/^postgres(ql)?$/),

  REDIS_URL: urlCon(/^rediss?$/),
  REDIS_PREFIJO: z.string().min(1).default('medic:dev'),

  // Sin S3_ENDPOINT se usa el endpoint propio del proveedor (AWS S3)
  S3_ENDPOINT: z.url().optional(),
  S3_REGION: z.string().min(1).default('us-east-1'),
  S3_BUCKET: z.string().min(3),
  S3_ACCESS_KEY: z.string().min(1),
  S3_SECRET_KEY: z.string().min(1),

  // AES-256-GCM del secreto TOTP: 32 bytes en base64 (openssl rand -base64 32)
  TOTP_CLAVE_CIFRADO: z
    .base64()
    .refine((v) => Buffer.from(v, 'base64').length === 32, 'debe decodificar a 32 bytes'),

  GOTENBERG_URL: urlCon(/^https?$/),
  SMTP_URL: urlCon(/^smtps?$/),
});

export interface Config {
  entorno: 'development' | 'test' | 'production';
  http: { host: string; puerto: number };
  logNivel: NivelLog;
  bd: { url: string };
  outbox: { intervaloMs: number };
  redis: { url: string; prefijo: string };
  s3: {
    endpoint: string | undefined;
    region: string;
    bucket: string;
    accessKey: string;
    secretKey: string;
  };
  totpClaveCifrado: Buffer;
  gotenbergUrl: string;
  smtpUrl: string;
}

export class ErrorConfiguracion extends Error {
  override readonly name = 'ErrorConfiguracion';
}

/** Las variables vacías (`VAR=`) cuentan como no definidas. */
const sinVacias = (env: NodeJS.ProcessEnv): Record<string, string> =>
  Object.fromEntries(
    Object.entries(env).filter((par): par is [string, string] => (par[1] ?? '').trim() !== ''),
  );

export function cargarConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const resultado = esquemaEntorno.safeParse(sinVacias(env));
  if (!resultado.success) {
    throw new ErrorConfiguracion(
      `Configuración inválida (revisa .env; ver .env.example):\n${z.prettifyError(resultado.error)}`,
    );
  }
  const e = resultado.data;
  return {
    entorno: e.NODE_ENV,
    http: { host: e.HOST, puerto: e.PORT },
    logNivel: e.LOG_NIVEL,
    bd: { url: e.DATABASE_URL },
    outbox: { intervaloMs: e.OUTBOX_INTERVALO_MS },
    redis: { url: e.REDIS_URL, prefijo: e.REDIS_PREFIJO },
    s3: {
      endpoint: e.S3_ENDPOINT,
      region: e.S3_REGION,
      bucket: e.S3_BUCKET,
      accessKey: e.S3_ACCESS_KEY,
      secretKey: e.S3_SECRET_KEY,
    },
    totpClaveCifrado: Buffer.from(e.TOTP_CLAVE_CIFRADO, 'base64'),
    gotenbergUrl: e.GOTENBERG_URL,
    smtpUrl: e.SMTP_URL,
  };
}

/** Para los arranques: si la configuración es inválida, explica qué falta y termina. */
export function cargarConfigOSalir(): Config {
  try {
    return cargarConfig();
  } catch (error) {
    if (error instanceof ErrorConfiguracion) {
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }
}

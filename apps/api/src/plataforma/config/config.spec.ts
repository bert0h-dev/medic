import { describe, expect, it } from 'vitest';

import { cargarConfig, ErrorConfiguracion } from './config.js';

const minimo = {
  DATABASE_URL: 'postgresql://u:p@ep-x-pooler.neon.tech/neondb?sslmode=verify-full',
  REDIS_URL: 'rediss://default:p@x.upstash.io:6379',
  S3_BUCKET: 'medic-dev',
  S3_ACCESS_KEY: 'minio',
  S3_SECRET_KEY: 'minio-secreto',
  TOTP_CLAVE_CIFRADO: Buffer.alloc(32, 7).toString('base64'),
  GOTENBERG_URL: 'http://localhost:3001',
  SMTP_URL: 'smtp://localhost:1025',
};

describe('cargarConfig', () => {
  it('aplica valores por defecto', () => {
    const c = cargarConfig(minimo);
    expect(c.entorno).toBe('development');
    expect(c.http).toEqual({ host: '0.0.0.0', puerto: 3000 });
    expect(c.redis.prefijo).toBe('medic:dev');
    expect(c.s3.endpoint).toBeUndefined();
  });

  it('convierte PORT a número', () => {
    expect(cargarConfig({ ...minimo, PORT: '8080' }).http.puerto).toBe(8080);
  });

  it('valida el intervalo del outbox (entero, mínimo 200)', () => {
    expect(cargarConfig(minimo).outbox.intervaloMs).toBe(1000);
    expect(cargarConfig({ ...minimo, OUTBOX_INTERVALO_MS: '500' }).outbox.intervaloMs).toBe(500);
    for (const malo of ['abc', '0', '199', '1.5'])
      expect(() => cargarConfig({ ...minimo, OUTBOX_INTERVALO_MS: malo })).toThrow(
        /OUTBOX_INTERVALO_MS/,
      );
  });

  it('trata las variables vacías como no definidas', () => {
    expect(cargarConfig({ ...minimo, S3_ENDPOINT: '', PORT: ' ' }).http.puerto).toBe(3000);
  });

  it('falla con un mensaje que nombra las variables faltantes', () => {
    const { DATABASE_URL: _bd, ...sinBd } = minimo;
    expect(() => cargarConfig(sinBd)).toThrow(ErrorConfiguracion);
    expect(() => cargarConfig(sinBd)).toThrow(/DATABASE_URL/);
  });

  it('exige una clave TOTP de exactamente 32 bytes', () => {
    expect(cargarConfig(minimo).totpClaveCifrado).toHaveLength(32);
    const corta = Buffer.alloc(16).toString('base64');
    expect(() => cargarConfig({ ...minimo, TOTP_CLAVE_CIFRADO: corta })).toThrow(
      /TOTP_CLAVE_CIFRADO/,
    );
  });

  it('rechaza protocolos equivocados', () => {
    expect(() => cargarConfig({ ...minimo, REDIS_URL: 'http://x' })).toThrow(/REDIS_URL/);
    expect(() => cargarConfig({ ...minimo, DATABASE_URL: 'mysql://x/y' })).toThrow(/DATABASE_URL/);
  });

  it('no incluye secretos en el mensaje de error', () => {
    expect(() => cargarConfig({ ...minimo, PORT: 'x' })).not.toThrow(/minio-secreto/);
  });
});

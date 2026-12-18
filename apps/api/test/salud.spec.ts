/**
 * Prueba HTTP de los endpoints de salud sobre Fastify real, sin infraestructura:
 * las dependencias se sustituyen por verificadores controlados.
 */
import { Module } from '@nestjs/common';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ContextoModule } from '../src/plataforma/contexto/contexto.module.js';
import { configurarAppHttp } from '../src/plataforma/http/configurar-app.js';
import { SaludController } from '../src/plataforma/salud/salud.controller.js';
import {
  SaludService,
  VERIFICADORES_SALUD,
  type VerificadorSalud,
} from '../src/plataforma/salud/salud.service.js';

let app: NestFastifyApplication | undefined;

async function crearApp(verificadores: VerificadorSalud[]): Promise<NestFastifyApplication> {
  @Module({
    imports: [ContextoModule.http],
    controllers: [SaludController],
    providers: [SaludService, { provide: VERIFICADORES_SALUD, useValue: verificadores }],
  })
  class SaludPruebaModule {}

  const modulo = await Test.createTestingModule({ imports: [SaludPruebaModule] }).compile();
  app = await configurarAppHttp(
    modulo.createNestApplication<NestFastifyApplication>(new FastifyAdapter(), { logger: false }),
  );
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}

const ok = (nombre: string): VerificadorSalud => ({ nombre, verificar: () => Promise.resolve() });

afterEach(async () => {
  await app?.close();
  app = undefined;
});

describe('GET /salud/vivo', () => {
  it('responde 200 fuera del prefijo /api/v1', async () => {
    const a = await crearApp([]);
    const r = await a.inject({ method: 'GET', url: '/salud/vivo' });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ estado: 'vivo' });
    expect((await a.inject({ method: 'GET', url: '/api/v1/salud/vivo' })).statusCode).toBe(404);
  });
});

describe('GET /salud/listo', () => {
  it('200 cuando todas las dependencias responden', async () => {
    const a = await crearApp([ok('bd'), ok('redis'), ok('s3')]);
    const r = await a.inject({ method: 'GET', url: '/salud/listo' });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({
      estado: 'listo',
      verificaciones: { bd: { estado: 'ok' }, redis: { estado: 'ok' }, s3: { estado: 'ok' } },
    });
  });

  it('503 sin revelar el detalle del error', async () => {
    const fallo: VerificadorSalud = {
      nombre: 'bd',
      verificar: () => Promise.reject(new Error('password authentication failed for neondb_owner')),
    };
    const a = await crearApp([fallo, ok('redis')]);
    const r = await a.inject({ method: 'GET', url: '/salud/listo' });
    expect(r.statusCode).toBe(503);
    expect(r.json()).toMatchObject({
      estado: 'no_listo',
      verificaciones: { bd: { estado: 'error' }, redis: { estado: 'ok' } },
    });
    expect(r.body).not.toMatch(/password|neondb/);
  });
});

describe('SaludService', () => {
  it('marca como error una dependencia que no responde a tiempo', async () => {
    vi.useFakeTimers();
    try {
      const nunca = new Promise<void>(() => undefined);
      const colgado: VerificadorSalud = { nombre: 'bd', verificar: () => nunca };
      const servicio = new SaludService([colgado]);
      const promesa = servicio.listo(100);
      await vi.advanceTimersByTimeAsync(100);
      expect((await promesa).verificaciones['bd']).toMatchObject({ estado: 'error' });
    } finally {
      vi.useRealTimers();
    }
  });
});

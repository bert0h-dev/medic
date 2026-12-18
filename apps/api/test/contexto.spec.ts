/** El contexto CLS debe estar activo dentro del handler con Fastify (middleware montado). */
import { Controller, Get, Module } from '@nestjs/common';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { ClsService } from 'nestjs-cls';
import { describe, expect, it } from 'vitest';

import { ContextoModule } from '../src/plataforma/contexto/contexto.module.js';

@Controller('contexto-prueba')
class ContextoPruebaController {
  constructor(private readonly cls: ClsService) {}

  @Get()
  leer(): { activo: boolean } {
    return { activo: this.cls.isActive() };
  }
}

@Module({ imports: [ContextoModule.http], controllers: [ContextoPruebaController] })
class ContextoPruebaModule {}

describe('ContextoModule.http', () => {
  it('propaga el contexto CLS hasta el handler', async () => {
    const modulo = await Test.createTestingModule({ imports: [ContextoPruebaModule] }).compile();
    const app = modulo.createNestApplication<NestFastifyApplication>(new FastifyAdapter(), {
      logger: false,
    });
    try {
      await app.init();
      await app.getHttpAdapter().getInstance().ready();
      const r = await app.inject({ method: 'GET', url: '/contexto-prueba' });
      expect(r.json()).toEqual({ activo: true });
    } finally {
      await app.close();
    }
  });
});

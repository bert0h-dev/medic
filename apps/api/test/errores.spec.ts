/** Respuestas problem+json del filtro global sobre Fastify real. */
import { type CodigoError } from '@medic/shared';
import { Controller, Get, Module, NotFoundException } from '@nestjs/common';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { ClsService } from 'nestjs-cls';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { ContextoModule } from '../src/plataforma/contexto/contexto.module.js';
import { ErrorNegocio } from '../src/plataforma/errores/error-negocio.js';
import { configurarAppHttp } from '../src/plataforma/http/configurar-app.js';

@Controller('prueba')
class PruebaController {
  constructor(private readonly cls: ClsService) {}

  @Get('negocio')
  negocio(): never {
    throw new ErrorNegocio('REGLA_DE_NEGOCIO');
  }
  @Get('sin-textos')
  sinTextos(): never {
    throw new ErrorNegocio('CITA_EMPALMADA' as CodigoError, 409);
  }
  @Get('zod')
  zod(): never {
    z.object({ paciente: z.object({ edad: z.number() }) }).parse({ paciente: { edad: 'x' } });
    throw new Error('inalcanzable');
  }
  @Get('404')
  noEncontrado(): never {
    throw new NotFoundException('detalle interno');
  }
  @Get('boom')
  boom(): never {
    throw new Error('secreto-interno');
  }
  @Get('en')
  en(): never {
    this.cls.set('idioma', 'en');
    throw new NotFoundException();
  }
}

@Module({ imports: [ContextoModule.http], controllers: [PruebaController] })
class PruebaModule {}

let app: NestFastifyApplication;

beforeAll(async () => {
  const modulo = await Test.createTestingModule({ imports: [PruebaModule] }).compile();
  app = await configurarAppHttp(
    modulo.createNestApplication<NestFastifyApplication>(new FastifyAdapter(), { logger: false }),
  );
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
});
afterAll(() => app.close());

const get = async (ruta: string) => {
  const r = await app.inject({ method: 'GET', url: `/api/v1/prueba/${ruta}?x=1` });
  expect(r.headers['content-type']).toContain('application/problem+json');
  const cuerpo = r.json<Record<string, unknown>>();
  expect(cuerpo['traceId']).toMatch(
    /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/,
  );
  expect(cuerpo['instance']).toBe(`/api/v1/prueba/${ruta}`);
  return { status: r.statusCode, cuerpo, texto: r.body };
};

describe('FiltroErrores', () => {
  it('ErrorNegocio -> su status y código', async () => {
    const { status, cuerpo } = await get('negocio');
    expect(status).toBe(422);
    expect(cuerpo).toMatchObject({
      codigo: 'REGLA_DE_NEGOCIO',
      title: 'Regla de negocio',
      type: 'https://cmp.local/errores/regla-de-negocio',
    });
  });

  it('código de negocio sin textos -> textos del genérico de su status', async () => {
    const { status, cuerpo } = await get('sin-textos');
    expect(status).toBe(409);
    expect(cuerpo).toMatchObject({ codigo: 'CITA_EMPALMADA', title: 'Conflicto' });
  });

  it('ZodError -> 400 VALIDACION con errores[]', async () => {
    const { status, cuerpo } = await get('zod');
    expect(status).toBe(400);
    expect(cuerpo).toMatchObject({
      codigo: 'VALIDACION',
      title: 'Datos inválidos',
      errores: [{ campo: 'paciente.edad', codigo: 'invalid_type' }],
    });
  });

  it('HttpException -> código genérico del status, sin errores[]', async () => {
    const { status, cuerpo } = await get('404');
    expect(status).toBe(404);
    expect(cuerpo).toMatchObject({ codigo: 'NO_ENCONTRADO', title: 'No encontrado' });
    expect(cuerpo).not.toHaveProperty('errores');
  });

  it('error desconocido -> 500 genérico sin filtrar el mensaje', async () => {
    const { status, cuerpo, texto } = await get('boom');
    expect(status).toBe(500);
    expect(cuerpo).toMatchObject({ codigo: 'ERROR_INTERNO' });
    expect(texto).not.toContain('secreto-interno');
  });

  it('usa el idioma del contexto', async () => {
    expect((await get('en')).cuerpo).toMatchObject({ title: 'Not found' });
  });
});

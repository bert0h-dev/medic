import { fastifyCookie } from '@fastify/cookie';
import { type NestFastifyApplication } from '@nestjs/platform-fastify';
import { ClsService } from 'nestjs-cls';

import { FiltroErrores } from '../errores/filtro-errores.js';
import { exigirCabeceraCsrf } from './csrf.js';

export const PREFIJO_API = 'api/v1';

/**
 * Configuración HTTP común a main.api.ts y a las pruebas, para que ambos
 * expongan exactamente las mismas rutas.
 */
export async function configurarAppHttp(
  app: NestFastifyApplication,
): Promise<NestFastifyApplication> {
  // /salud/* queda fuera del prefijo: lo consultan el balanceador y el monitor externo
  app.setGlobalPrefix(PREFIJO_API, { exclude: ['salud/vivo', 'salud/listo'] });
  const filtro = new FiltroErrores(app.get(ClsService));
  app.useGlobalFilters(filtro);
  // as never: @nestjs/platform-fastify trae su propio fastify (5.12.8) y los tipos del plugin son los del nuestro; en ejecución es el mismo contrato
  await app
    .getHttpAdapter()
    .getInstance()
    .register(fastifyCookie as never);
  exigirCabeceraCsrf(app, filtro);
  app.enableShutdownHooks();
  return app;
}

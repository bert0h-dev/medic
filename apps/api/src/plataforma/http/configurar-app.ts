import { type NestFastifyApplication } from '@nestjs/platform-fastify';
import { ClsService } from 'nestjs-cls';

import { FiltroErrores } from '../errores/filtro-errores.js';

export const PREFIJO_API = 'api/v1';

/**
 * Configuración HTTP común a main.api.ts y a las pruebas, para que ambos
 * expongan exactamente las mismas rutas.
 */
export function configurarAppHttp(app: NestFastifyApplication): NestFastifyApplication {
  // /salud/* queda fuera del prefijo: lo consultan el balanceador y el monitor externo
  app.setGlobalPrefix(PREFIJO_API, { exclude: ['salud/vivo', 'salud/listo'] });
  app.useGlobalFilters(new FiltroErrores(app.get(ClsService)));
  app.enableShutdownHooks();
  return app;
}

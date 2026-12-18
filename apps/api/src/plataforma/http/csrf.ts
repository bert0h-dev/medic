import { type ArgumentsHost } from '@nestjs/common';
import { type NestFastifyApplication } from '@nestjs/platform-fastify';

import { ErrorNegocio } from '../errores/error-negocio.js';
import { type FiltroErrores } from '../errores/filtro-errores.js';

const METODOS_QUE_MODIFICAN = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Defensa CSRF complementaria a SameSite=Strict (arquitectura/03 §2): las peticiones que modifican
 * bajo /api/ exigen `X-Requested-With`, cabecera que un formulario cruzado no puede enviar.
 */
export function exigirCabeceraCsrf(app: NestFastifyApplication, filtro: FiltroErrores): void {
  app
    .getHttpAdapter()
    .getInstance()
    .addHook('onRequest', async (req, reply) => {
      if (!METODOS_QUE_MODIFICAN.has(req.method) || !req.url.startsWith('/api/')) return;
      if (req.headers['x-requested-with']) return;
      // Un hook de Fastify queda fuera de los filtros de Nest: se reutiliza el mismo para el formato de error
      const host = {
        switchToHttp: () => ({ getRequest: () => req, getResponse: () => reply }),
      } as ArgumentsHost;
      filtro.catch(new ErrorNegocio('CABECERA_REQUERIDA', 403), host);
      return reply;
    });
}

import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import { type CodigoErrorGenerico, type Idioma, STATUS_DE_CODIGO } from '@medic/shared';
import { type FastifyReply, type FastifyRequest } from 'fastify';
import { ClsService } from 'nestjs-cls';
import { ZodError } from 'zod';

import { type ContextoPeticion } from '../contexto/contexto.module.js';
import { MENSAJES } from '../i18n/mensajes.js';
import { traducir } from '../i18n/traducir.js';
import { ErrorNegocio } from './error-negocio.js';

/** Código genérico de un status; los 4xx sin código propio se tratan como petición inválida. */
const codigoGenerico = (status: number): CodigoErrorGenerico =>
  (Object.keys(STATUS_DE_CODIGO) as CodigoErrorGenerico[]).find(
    (c) => STATUS_DE_CODIGO[c] === status,
  ) ?? (status >= 500 ? 'ERROR_INTERNO' : 'VALIDACION');

/** kebab-case minúsculas: CITA_EMPALMADA -> cita-empalmada */
const aKebab = (codigo: string): string => codigo.toLowerCase().replaceAll('_', '-');

/** Respuestas `application/problem+json` (RFC 9457). Nunca expone mensajes internos. */
@Catch()
export class FiltroErrores implements ExceptionFilter {
  private readonly logger = new Logger('Errores');

  constructor(private readonly cls: ClsService<ContextoPeticion>) {}

  catch(excepcion: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<FastifyRequest>();
    const res = http.getResponse<FastifyReply>();
    const idioma = this.cls.get<Idioma | undefined>('idioma') ?? 'es';

    let status = 500;
    let codigo = 'ERROR_INTERNO';
    let params: Record<string, string | number> | undefined;
    let errores: { campo: string; codigo: string }[] | undefined;
    let cabeceras: Record<string, string> | undefined;

    if (excepcion instanceof ErrorNegocio) {
      ({ status, codigo, params, cabeceras } = excepcion);
    } else if (excepcion instanceof ZodError) {
      status = 400;
      codigo = 'VALIDACION';
      errores = excepcion.issues.map((i) => ({ campo: i.path.join('.'), codigo: i.code }));
    } else if (excepcion instanceof HttpException) {
      status = excepcion.getStatus();
      codigo = codigoGenerico(status);
    } else {
      this.logger.error(
        excepcion instanceof Error ? (excepcion.stack ?? excepcion.message) : String(excepcion),
      );
    }

    // código de negocio sin textos propios: usa los del código genérico de su status
    const base = `error.${codigo}.title` in MENSAJES.es ? codigo : codigoGenerico(status);

    void res
      .headers(cabeceras ?? {})
      .status(status)
      .type('application/problem+json')
      .send({
        type: `https://cmp.local/errores/${aKebab(codigo)}`,
        title: traducir(idioma, `error.${base}.title`),
        status,
        codigo,
        detail: traducir(idioma, `error.${base}.detail`, params),
        instance: req.url.split('?')[0],
        traceId: this.cls.getId(),
        ...(errores && { errores }),
      });
  }
}

import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { type FastifyRequest } from 'fastify';
import { type Observable, mergeMap } from 'rxjs';

import { BaseDatos } from '../../../plataforma/bd/bd.module.js';
import { AuditoriaService } from '../aplicacion/auditoria.service.js';

const AUDITAR_LECTURA = Symbol('auditarLectura');

/** Marca un endpoint de lectura clínica: tras responder con éxito se registra `accion = 'leer'`. */
export const AuditarLectura = (entidad: string) => SetMetadata(AUDITAR_LECTURA, entidad);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (v: unknown): string | undefined =>
  typeof v === 'string' && UUID.test(v) ? v : undefined;

@Injectable()
export class AuditarLecturaInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly bd: BaseDatos,
    private readonly auditoria: AuditoriaService,
  ) {}

  intercept(contexto: ExecutionContext, siguiente: CallHandler): Observable<unknown> {
    const entidad = this.reflector.get<string | undefined>(AUDITAR_LECTURA, contexto.getHandler());
    if (!entidad) return siguiente.handle();
    const params = contexto.switchToHttp().getRequest<FastifyRequest>().params as
      Record<string, unknown> | undefined;
    // Transacción propia, y sin devolver la respuesta si no se pudo registrar: no hay lectura sin huella
    return siguiente.handle().pipe(
      mergeMap(async (respuesta: unknown) => {
        await this.bd.conTransaccion((tx) =>
          this.auditoria.registrar(tx, {
            accion: 'leer',
            entidad,
            entidadId: uuid(params?.['id']),
            pacienteId: uuid(params?.['pacienteId']),
          }),
        );
        return respuesta;
      }),
    );
  }
}

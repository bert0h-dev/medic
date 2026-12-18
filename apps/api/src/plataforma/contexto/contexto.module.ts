import { Module } from '@nestjs/common';
import type { Idioma } from '@medic/shared';
import { randomUUIDv7 } from 'node:crypto';

import { type FastifyRequest } from 'fastify';
import { ClsModule, type ClsStore } from 'nestjs-cls';

/** Datos que viajan con cada petición/job. Tenant, usuario y sesión los asigna el middleware de sesión. */
export interface ContextoPeticion extends ClsStore {
  tenantId?: string;
  usuarioId?: string;
  sesionId?: string;
  /** true mientras la sesión no haya completado el 2FA. */
  segundoFactorPendiente?: boolean;
  /** Lo fija la sesión; sin valor se usa `es`. */
  idioma?: Idioma;
  /** Sede con la que trabaja la sesión; sin valor hasta elegirla (varias sedes permitidas). */
  sedeActivaId?: string;
  sedesPermitidas?: string[];
  /** Permisos efectivos del usuario en la sede activa (`modulo.recurso.accion`). */
  permisos?: string[];
  roles?: string[];
  /** Origen de la petición HTTP (para la bitácora de auditoría). */
  ip?: string;
  userAgent?: string;
  /** Mayor descuento entre sus roles; string porque es numeric (ADR-006). */
  descuentoMaxPct?: string;
}

/** Contexto por petición (AsyncLocalStorage). En el worker no se monta middleware: los jobs usan `cls.run()`. */
@Module({})
export class ContextoModule {
  static http = ClsModule.forRoot({
    global: true,
    middleware: { mount: true, generateId: true, idGenerator: () => randomUUIDv7() },
    // El middleware de Nest recibe el request crudo (sin `ip` con trustProxy): el origen se toma en el guard
    guard: {
      mount: true,
      setup: (cls, contexto) => {
        const req = contexto.switchToHttp().getRequest<FastifyRequest>();
        cls.set('ip', req.ip);
        cls.set('userAgent', req.headers['user-agent']);
      },
    },
  });
  static worker = ClsModule.forRoot({ global: true });
}

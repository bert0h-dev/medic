import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ClsService } from 'nestjs-cls';

import { type ContextoPeticion } from '../../../plataforma/contexto/contexto.module.js';
import { ErrorNegocio } from '../../../plataforma/errores/error-negocio.js';
import { PENDIENTE_PERMITIDA } from './sesion-pendiente-permitida.js';

/**
 * Exige sesión válida con el 2FA cumplido, salvo en las rutas marcadas con
 * `@SesionPendientePermitida()`. Los permisos (@RequierePermiso) son la tarea 2.5.
 */
@Injectable()
export class SesionRequerida implements CanActivate {
  constructor(
    private readonly cls: ClsService<ContextoPeticion>,
    private readonly reflector: Reflector,
  ) {}

  canActivate(contexto: ExecutionContext): boolean {
    if (!this.cls.get('usuarioId')) throw new ErrorNegocio('NO_AUTENTICADO', 401);
    const permitePendiente = this.reflector.getAllAndOverride<boolean | undefined>(
      PENDIENTE_PERMITIDA,
      [contexto.getHandler(), contexto.getClass()],
    );
    if (this.cls.get('segundoFactorPendiente') && !permitePendiente)
      throw new ErrorNegocio('SEGUNDO_FACTOR_REQUERIDO', 403);
    return true;
  }
}

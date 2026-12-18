import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ClsService } from 'nestjs-cls';

import { type ContextoPeticion } from '../../../plataforma/contexto/contexto.module.js';
import { ErrorNegocio } from '../../../plataforma/errores/error-negocio.js';
import { PUBLICA } from '../../../plataforma/http/publica.js';
import { PERMISOS_REQUERIDOS } from './requiere-permiso.js';
import { PENDIENTE_PERMITIDA } from './sesion-pendiente-permitida.js';

/**
 * Guard global, seguro por defecto: toda ruta exige sesión con el 2FA cumplido salvo que declare
 * `@Publica()` o `@SesionPendientePermitida()`; `@RequierePermiso(...)` añade sede activa y permisos.
 */
@Injectable()
export class AccesoGuard implements CanActivate {
  constructor(
    private readonly cls: ClsService<ContextoPeticion>,
    private readonly reflector: Reflector,
  ) {}

  canActivate(contexto: ExecutionContext): boolean {
    const objetivos = [contexto.getHandler(), contexto.getClass()];
    if (this.reflector.getAllAndOverride<boolean | undefined>(PUBLICA, objetivos)) return true;
    if (!this.cls.get('usuarioId')) throw new ErrorNegocio('NO_AUTENTICADO', 401);
    if (this.cls.get('segundoFactorPendiente')) {
      if (this.reflector.getAllAndOverride<boolean | undefined>(PENDIENTE_PERMITIDA, objetivos))
        return true;
      throw new ErrorNegocio('SEGUNDO_FACTOR_REQUERIDO', 403);
    }
    const requeridos = this.reflector.getAllAndOverride<string[] | undefined>(
      PERMISOS_REQUERIDOS,
      objetivos,
    );
    if (!requeridos?.length) return true;
    if (!this.cls.get('sedeActivaId')) throw new ErrorNegocio('SEDE_ACTIVA_REQUERIDA', 403);
    const tiene = new Set(this.cls.get('permisos'));
    if (!requeridos.every((c) => tiene.has(c))) throw new ErrorNegocio('ACCESO_DENEGADO', 403);
    return true;
  }
}

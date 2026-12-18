import { type CanActivate, Injectable } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';

import { type ContextoPeticion } from '../../../plataforma/contexto/contexto.module.js';
import { ErrorNegocio } from '../../../plataforma/errores/error-negocio.js';

/** Exige sesión válida. Los permisos (@RequierePermiso) son la tarea 2.5. */
@Injectable()
export class SesionRequerida implements CanActivate {
  constructor(private readonly cls: ClsService<ContextoPeticion>) {}

  canActivate(): boolean {
    if (!this.cls.get('usuarioId')) throw new ErrorNegocio('NO_AUTENTICADO', 401);
    return true;
  }
}

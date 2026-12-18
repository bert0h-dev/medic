import { SetMetadata } from '@nestjs/common';
import type { CodigoPermiso } from '@medic/shared';

export const PERMISOS_REQUERIDOS = 'identidad:permisos-requeridos';

/** Además de sesión completa, exige sede activa y TODOS los permisos (`modulo.recurso.accion`). */
export const RequierePermiso = (...codigos: CodigoPermiso[]) =>
  SetMetadata(PERMISOS_REQUERIDOS, codigos);

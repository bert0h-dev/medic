import { SetMetadata } from '@nestjs/common';

export const PERMISOS_REQUERIDOS = 'identidad:permisos-requeridos';

/** Además de sesión completa, exige sede activa y TODOS los permisos (`modulo.recurso.accion`). */
export const RequierePermiso = (...codigos: string[]) => SetMetadata(PERMISOS_REQUERIDOS, codigos);

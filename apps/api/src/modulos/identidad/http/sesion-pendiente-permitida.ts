import { SetMetadata } from '@nestjs/common';

export const PENDIENTE_PERMITIDA = 'identidad:sesion-pendiente-permitida';

/** La ruta acepta una sesión con el 2FA pendiente (las del 2FA y el logout). */
export const SesionPendientePermitida = () => SetMetadata(PENDIENTE_PERMITIDA, true);

import { SetMetadata } from '@nestjs/common';

export const PUBLICA = 'plataforma:publica';

/** La ruta no exige sesión (login, salud). Sin esta marca, el guard global exige sesión completa. */
export const Publica = () => SetMetadata(PUBLICA, true);

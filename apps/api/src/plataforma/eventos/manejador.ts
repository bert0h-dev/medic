import { SetMetadata } from '@nestjs/common';

import { type Tx } from '../bd/transaccion.js';
import { type EventoDominio } from './evento.js';

export const CLAVE_MANEJADOR = 'medic:manejador-evento';

export interface OpcionesManejador {
  /** Nombre estable del handler: es la llave de idempotencia en `outbox_consumo`. No renombrar. */
  nombre: string;
}

export interface MetaManejador extends OpcionesManejador {
  tipo: string;
}

/** Firma de un handler: debe escribir solo vía `tx` para que sus efectos y su consumo sean atómicos. */
export type FirmaManejador = (evento: EventoDominio, tx: Tx) => Promise<void>;

/** Suscribe un método de un provider al tipo de evento; lo descubre el despachador del worker. */
export const ManejadorEvento = (tipo: string, opciones: OpcionesManejador): MethodDecorator =>
  SetMetadata<string, MetaManejador>(CLAVE_MANEJADOR, { tipo, ...opciones });

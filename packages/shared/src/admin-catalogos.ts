import { z } from 'zod';

import {
  CATEGORIAS_FISCALES,
  EMISORES_POR_DEFECTO,
  IMPUESTOS,
  TIPOS_FACTOR,
  TIPOS_SERVICIO,
} from './catalogos.js';
import { esquemaMonto } from './dinero.js';
import { MONEDAS } from './localizacion.js';
import { TIPOS_AREA } from './admin-organizacion.js';

const texto = z.string().trim().min(1).max(200);
const codigo = z.string().trim().min(1).max(50);
const fecha = z.iso.date();
const montoNoNegativo = esquemaMonto.refine(
  (m) => !m.startsWith('-'),
  'El monto no puede ser negativo',
);

export const esquemaEspecialidadCrear = z.strictObject({
  codigo,
  nombreEs: texto,
  nombreEn: texto.nullable().optional(),
  confidencialPorDefecto: z.boolean().optional(),
});
export const esquemaEspecialidadEditar = esquemaEspecialidadCrear.partial();

export const esquemaServicioCrear = z.strictObject({
  codigo,
  nombreEs: texto,
  nombreEn: texto.nullable().optional(),
  tipo: z.enum(TIPOS_SERVICIO),
  especialidadId: z.uuid().nullable().optional(),
  areaTipo: z.enum(TIPOS_AREA).nullable().optional(),
  duracionMin: z.int().positive().nullable().optional(),
  agendable: z.boolean().optional(),
  claveProdServSat: codigo.nullable().optional(),
  claveUnidadSat: codigo.nullable().optional(),
  objetoImpuesto: codigo.nullable().optional(),
  categoriaFiscal: z.enum(CATEGORIAS_FISCALES).optional(),
  emisorPorDefecto: z.enum(EMISORES_POR_DEFECTO).optional(),
});
export const esquemaServicioEditar = esquemaServicioCrear.omit({ codigo: true }).partial();

export const esquemaListaPrecioCrear = z.strictObject({
  codigo,
  nombre: texto,
  moneda: z.enum(MONEDAS),
});
export const esquemaListaPrecioEditar = esquemaListaPrecioCrear
  .partial()
  .extend({ activa: z.boolean().optional() });

export const esquemaPrecioCrear = z
  .strictObject({
    listaPrecioId: z.uuid(),
    servicioId: z.uuid(),
    medicoId: z.uuid().nullable().optional(),
    sedeId: z.uuid().nullable().optional(),
    monto: montoNoNegativo,
    desde: fecha,
    hasta: fecha.nullable().optional(),
  })
  .refine((p) => !p.hasta || p.hasta >= p.desde, { path: ['hasta'], error: 'hasta < desde' });

export const esquemaCerrarVigencia = z.strictObject({ hasta: fecha });
export const esquemaCambiarPrecio = z.strictObject({
  precioId: z.uuid(),
  monto: montoNoNegativo,
  desde: fecha,
});

export const esquemaTasaCrear = z
  .strictObject({
    sedeId: z.uuid().nullable().optional(),
    categoriaFiscal: z.enum(CATEGORIAS_FISCALES),
    impuesto: z.enum(IMPUESTOS).optional(),
    tipoFactor: z.enum(TIPOS_FACTOR),
    /** Fracción en [0, 1] ("0.080000" = 8 %); null si es Exento. */
    tasa: z
      .string()
      .regex(/^(0(\.\d{1,6})?|1(\.0{1,6})?)$/, 'Tasa entre 0 y 1 con hasta 6 decimales')
      .nullable()
      .optional(),
    desde: fecha,
    hasta: fecha.nullable().optional(),
  })
  .refine((t) => (t.tipoFactor === 'Exento' ? t.tasa == null : t.tasa != null), {
    path: ['tasa'],
    error: 'Exento no lleva tasa; Tasa la exige',
  })
  .refine((t) => !t.hasta || t.hasta >= t.desde, { path: ['hasta'], error: 'hasta < desde' });

/** Filtros de GET /catalogos/precios; `vigentesEn` es un día civil. */
export const esquemaFiltroPrecios = z.object({
  listaPrecioId: z.uuid().optional(),
  servicioId: z.uuid().optional(),
  vigentesEn: fecha.optional(),
});

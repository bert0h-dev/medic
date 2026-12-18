/** Valores de los catálogos de negocio (docs/arquitectura/02-modelo-de-datos.md §4.4); la BD los fuerza con CHECK. */
export const TIPOS_SERVICIO = [
  'consulta',
  'procedimiento',
  'estudio_lab',
  'estudio_imagen',
  'paquete',
  'cargo_no_show',
  'otro',
] as const;
export type TipoServicio = (typeof TIPOS_SERVICIO)[number];

export const CATEGORIAS_FISCALES = ['servicio_medico', 'insumo', 'medicamento', 'otro'] as const;
export type CategoriaFiscal = (typeof CATEGORIAS_FISCALES)[number];

export const EMISORES_POR_DEFECTO = ['centro', 'medico'] as const;
export type EmisorPorDefecto = (typeof EMISORES_POR_DEFECTO)[number];

export const TIPOS_FACTOR = ['Tasa', 'Exento'] as const;
export type TipoFactor = (typeof TIPOS_FACTOR)[number];

export const IMPUESTOS = ['IVA'] as const;
export type Impuesto = (typeof IMPUESTOS)[number];

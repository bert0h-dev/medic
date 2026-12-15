/**
 * Monedas e idiomas soportados (ADR-006 y analisis/18 RF-INT-01, RF-INT-04).
 */

export const MONEDAS = ['MXN', 'USD'] as const;
export type Moneda = (typeof MONEDAS)[number];

export const IDIOMAS = ['es', 'en'] as const;
export type Idioma = (typeof IDIOMAS)[number];

export const esMoneda = (valor: unknown): valor is Moneda =>
  typeof valor === 'string' && (MONEDAS as readonly string[]).includes(valor);

export const esIdioma = (valor: unknown): valor is Idioma =>
  typeof valor === 'string' && (IDIOMAS as readonly string[]).includes(valor);

import type { Idioma } from '@medic/shared';

import { MENSAJES } from './mensajes.js';

/** Texto en el idioma pedido (cae a `es`, y a la propia clave si no existe) con `{param}` interpolado. */
export function traducir(
  idioma: Idioma,
  clave: string,
  params: Record<string, string | number> = {},
): string {
  const texto = MENSAJES[idioma][clave] ?? MENSAJES.es[clave] ?? clave;
  return texto.replace(/\{(\w+)\}/g, (completo, nombre: string) =>
    nombre in params ? String(params[nombre]) : completo,
  );
}

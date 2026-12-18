// Lo que nunca debe llegar a la bitácora (03 §6): contraseñas, secretos TOTP, códigos de recuperación y tokens.
// Lista negra por prefijo de clave, sin distinguir mayúsculas; se aplica recursivamente.
const SENSIBLE = /^(contrasena|password|totp|codigosrecuperacion|token|secreto)/i;

export function limpiarSensibles(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(limpiarSensibles);
  if (valor !== null && typeof valor === 'object' && !(valor instanceof Date)) {
    return Object.fromEntries(
      Object.entries(valor)
        .filter(([k]) => !SENSIBLE.test(k))
        .map(([k, v]) => [k, limpiarSensibles(v)]),
    );
  }
  return valor;
}

const igual = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Solo los campos que cambiaron (comparación superficial por clave). */
export function soloCambios(
  antes: Record<string, unknown>,
  despues: Record<string, unknown>,
): { antes: Record<string, unknown>; despues: Record<string, unknown> } {
  const a: Record<string, unknown> = {};
  const d: Record<string, unknown> = {};
  for (const k of new Set([...Object.keys(antes), ...Object.keys(despues)])) {
    if (igual(antes[k], despues[k])) continue;
    if (k in antes) a[k] = antes[k];
    if (k in despues) d[k] = despues[k];
  }
  return { antes: a, despues: d };
}

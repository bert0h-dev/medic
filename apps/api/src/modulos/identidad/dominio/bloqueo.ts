// Bloqueo progresivo por intentos fallidos (arquitectura/03 §2). Lógica pura.
const INTENTOS_POR_BLOQUEO = 5;
const MINUTOS_BASE = 15;
const MINUTOS_TOPE = 24 * 60;

export interface ResultadoFallo {
  intentosFallidos: number;
  /** null si este fallo no activa un bloqueo. */
  bloqueadoHasta: Date | null;
}

/** Cada múltiplo de 5 fallos bloquea 15 min * 2^(n/5 - 1): 15, 30, 60… con tope de 24 h. */
export function registrarFallo(intentosPrevios: number, ahora: Date): ResultadoFallo {
  const intentosFallidos = intentosPrevios + 1;
  if (intentosFallidos % INTENTOS_POR_BLOQUEO !== 0)
    return { intentosFallidos, bloqueadoHasta: null };
  const exponente = intentosFallidos / INTENTOS_POR_BLOQUEO - 1;
  const minutos = Math.min(MINUTOS_BASE * 2 ** Math.min(exponente, 20), MINUTOS_TOPE);
  return { intentosFallidos, bloqueadoHasta: new Date(ahora.getTime() + minutos * 60_000) };
}

/** Minutos que faltan para el fin del bloqueo (redondeado hacia arriba); 0 si no está bloqueado. */
export function minutosDeBloqueo(bloqueadoHasta: Date | null, ahora: Date): number {
  if (!bloqueadoHasta || bloqueadoHasta <= ahora) return 0;
  return Math.ceil((bloqueadoHasta.getTime() - ahora.getTime()) / 60_000);
}

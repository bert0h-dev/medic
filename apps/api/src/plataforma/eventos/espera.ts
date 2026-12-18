export const MAX_INTENTOS = 10;
const BASE_MS = 5_000;
const TOPE_MS = 60 * 60 * 1000;

/** Espera antes del siguiente intento: 2^intentos × 5 s con tope de 1 h y jitter ±20%. */
export const esperaMs = (intentos: number, azar: () => number = Math.random): number =>
  Math.min(2 ** intentos * BASE_MS, TOPE_MS) * (0.8 + azar() * 0.4);

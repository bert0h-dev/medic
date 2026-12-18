// Cadena de hashes de la bitácora (03 §6). Lógica pura.
import { createHash } from 'node:crypto';

/** Hash previo del primer evento de cada tenant. */
export const HASH_INICIAL = '0'.repeat(64);

/** Evento tal como se sella: solo columnas de negocio (sin secuencia ni columnas de sellado). */
export type EventoCanonico = Record<string, unknown>;

const canonico = (v: unknown): string => {
  if (v instanceof Date) return JSON.stringify(v.toISOString());
  if (Array.isArray(v)) return `[${v.map(canonico).join(',')}]`;
  if (v !== null && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    const claves = Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort();
    return `{${claves.map((k) => `${JSON.stringify(k)}:${canonico(o[k])}`).join(',')}}`;
  }
  return JSON.stringify(v);
};

/** JSON determinista: claves ordenadas recursivamente, fechas ISO con milisegundos, sin espacios. */
export const jsonCanonico = (evento: EventoCanonico): string => canonico(evento);

export const hashEvento = (hashPrevio: string, evento: EventoCanonico): string =>
  createHash('sha256')
    .update(hashPrevio + jsonCanonico(evento))
    .digest('hex');

export interface EventoSellado {
  secuencia: number;
  hashPrevio: string;
  hash: string;
  evento: EventoCanonico;
}

export type ResultadoVerificacion =
  | { ok: true; eventos: number }
  | { ok: false; secuencia: number; motivo: 'hash' | 'hueco' | 'previo' };

export interface EstadoCadena {
  secuencia: number;
  hash: string;
}
export const ESTADO_INICIAL: EstadoCadena = { secuencia: 0, hash: HASH_INICIAL };

/** Revisa el siguiente evento de la cadena: sin hueco de secuencia, enlazado al anterior y con hash correcto. */
export function verificarSiguiente(
  estado: EstadoCadena,
  e: EventoSellado,
):
  | { ok: true; estado: EstadoCadena }
  | { ok: false; secuencia: number; motivo: 'hash' | 'hueco' | 'previo' } {
  if (e.secuencia !== estado.secuencia + 1)
    return { ok: false, secuencia: estado.secuencia + 1, motivo: 'hueco' };
  if (e.hashPrevio !== estado.hash) return { ok: false, secuencia: e.secuencia, motivo: 'previo' };
  if (hashEvento(e.hashPrevio, e.evento) !== e.hash)
    return { ok: false, secuencia: e.secuencia, motivo: 'hash' };
  return { ok: true, estado: { secuencia: e.secuencia, hash: e.hash } };
}

const PAGINA = 1000;

/** Recorre la cadena completa leyendo páginas en orden de secuencia (`leerPagina(desde, limite)`). */
export async function verificarCadena(
  leerPagina: (desdeSecuencia: number, limite: number) => Promise<EventoSellado[]>,
): Promise<ResultadoVerificacion> {
  let estado = ESTADO_INICIAL;
  for (;;) {
    const pagina = await leerPagina(estado.secuencia, PAGINA);
    for (const e of pagina) {
      const r = verificarSiguiente(estado, e);
      if (!r.ok) return r;
      estado = r.estado;
    }
    if (pagina.length < PAGINA) return { ok: true, eventos: estado.secuencia };
  }
}

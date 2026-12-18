/**
 * Fechas: los instantes viajan y se guardan en UTC (`Date`/ISO); solo se presentan en la zona de la sede.
 * `Temporal` existe en Node 26 pero no en los tipos de TS 6 (lib ES2023) ni en todos los navegadores
 * objetivo: se usa `@date-fns/tz` para los límites de día e `Intl` para dar formato.
 */
import { TZDate } from '@date-fns/tz';
import { startOfDay } from 'date-fns';

import type { Idioma } from './localizacion.js';

export const ZONA_SEDE_PREDETERMINADA = 'America/Tijuana';

export type EstiloFecha = 'corta' | 'media' | 'larga' | 'completa';
const ESTILO = { corta: 'short', media: 'medium', larga: 'long', completa: 'full' } as const;
const LOCALE: Record<Idioma, string> = { es: 'es-MX', en: 'en-US' };

const FECHA_LOCAL = /^(\d{4})-(\d{2})-(\d{2})$/;
export type FechaLocal = string; // 'YYYY-MM-DD'

const partes = (f: FechaLocal): [number, number, number] => {
  const m = FECHA_LOCAL.exec(f);
  if (!m) throw new Error(`Fecha local inválida: "${f}" (se espera YYYY-MM-DD)`);
  return [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
};

export const formatearFecha = (
  instante: Date,
  zona: string,
  idioma: Idioma,
  estilo: EstiloFecha = 'media',
): string =>
  new Intl.DateTimeFormat(LOCALE[idioma], { dateStyle: ESTILO[estilo], timeZone: zona }).format(
    instante,
  );

export const formatearHora = (instante: Date, zona: string, idioma: Idioma): string =>
  new Intl.DateTimeFormat(LOCALE[idioma], { timeStyle: 'short', timeZone: zona }).format(instante);

/** Hora (0-23) del instante en la zona. */
export const horaLocal = (instante: Date, zona: string): number =>
  new TZDate(instante, zona).getHours();

/** 'YYYY-MM-DD' del instante en la zona (no en UTC). */
export const fechaLocal = (instante: Date, zona: string): FechaLocal => {
  const t = new TZDate(instante, zona);
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${t.getFullYear()}-${dos(t.getMonth() + 1)}-${dos(t.getDate())}`;
};

/** Medianoche local (como instante UTC) del día del instante, o de la fecha local 'YYYY-MM-DD'. */
export const inicioDelDia = (valor: Date | FechaLocal, zona: string): Date => {
  if (typeof valor !== 'string') return new Date(startOfDay(new TZDate(valor, zona)).getTime());
  const [a, m, d] = partes(valor);
  return new Date(new TZDate(a, m, d, zona).getTime());
};

/** Día local completo como intervalo semiabierto [desde, hasta) en UTC; dura 23, 24 o 25 h según el DST. */
export const rangoDelDia = (fecha: FechaLocal, zona: string): { desde: Date; hasta: Date } => {
  const [a, m, d] = partes(fecha);
  return {
    desde: new Date(new TZDate(a, m, d, zona).getTime()),
    hasta: new Date(new TZDate(a, m, d + 1, zona).getTime()),
  };
};

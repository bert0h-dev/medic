/**
 * Dinero (ADR-006): `decimal.js` con redondeo bancario, nunca `number`. Un `Dinero` es inmutable y
 * siempre lleva su moneda. Los resultados intermedios conservan precisión; el redondeo a 2 decimales
 * es explícito (`redondear`, por línea) y `aCadena` lo aplica al serializar.
 */
import { Decimal } from 'decimal.js';
import { z } from 'zod';

import { type Idioma, type Moneda, MONEDAS } from './localizacion.js';

/** Instancia propia: no toca la configuración global de `Decimal`. */
const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_EVEN });
export type Monto = Decimal;

export interface Dinero {
  readonly monto: Monto;
  readonly moneda: Moneda;
}

export class ErrorDinero extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ErrorDinero';
  }
}

const DECIMAL = /^-?\d+(\.\d+)?$/;

/** Convierte a Decimal propio; rechaza `number` (también en runtime) y strings no decimales. */
function aDecimal(valor: string | Decimal): Decimal {
  if (typeof valor === 'string') {
    if (!DECIMAL.test(valor)) throw new ErrorDinero(`Monto no decimal: "${valor}"`);
    return new D(valor);
  }
  if (Decimal.isDecimal(valor)) return new D(valor);
  throw new ErrorDinero('El dinero se construye con string o Decimal, nunca con number');
}

export const dinero = (monto: string | Decimal, moneda: Moneda): Dinero =>
  Object.freeze({ monto: aDecimal(monto), moneda });

/** Valor leído de una columna `numeric` (el driver `pg` lo entrega como string). */
export const desdeBd = (valor: string, moneda: Moneda): Dinero => dinero(valor, moneda);

const mismaMoneda = (a: Dinero, b: Dinero): void => {
  if (a.moneda !== b.moneda) throw new ErrorDinero(`Monedas distintas: ${a.moneda} y ${b.moneda}`);
};

export const sumar = (a: Dinero, b: Dinero): Dinero => {
  mismaMoneda(a, b);
  return dinero(a.monto.plus(b.monto), a.moneda);
};

export const restar = (a: Dinero, b: Dinero): Dinero => {
  mismaMoneda(a, b);
  return dinero(a.monto.minus(b.monto), a.moneda);
};

/** Por una cantidad (p. ej. piezas). */
export const multiplicar = (d: Dinero, factor: string | Decimal): Dinero =>
  dinero(d.monto.times(aDecimal(factor)), d.moneda);

/** `pct` en porcentaje (16 = 16 %): sirve para IVA y descuentos. El resultado no se redondea. */
export const porcentaje = (d: Dinero, pct: string | Decimal): Dinero =>
  dinero(d.monto.times(aDecimal(pct)).div(100), d.moneda);

/** A 2 decimales, redondeo bancario (mitad al par). */
export const redondear = (d: Dinero): Dinero => dinero(d.monto.toDecimalPlaces(2), d.moneda);

/**
 * Convención: `tipoCambio` = MXN por 1 USD. USD -> MXN multiplica, MXN -> USD divide; el resultado
 * intermedio se fija a 6 decimales y se redondea a 2 al final (`redondear`/`aCadena`).
 */
export const convertir = (d: Dinero, a: Moneda, tipoCambio: string | Decimal): Dinero => {
  if (d.moneda === a) return d;
  const tc = aDecimal(tipoCambio);
  if (!tc.gt(0)) throw new ErrorDinero('El tipo de cambio debe ser mayor que cero');
  const convertido = a === 'MXN' ? d.monto.times(tc) : d.monto.div(tc);
  return dinero(convertido.toDecimalPlaces(6), a);
};

export const esCero = (d: Dinero): boolean => d.monto.isZero();

/** -1, 0 o 1; exige misma moneda. */
export const comparar = (a: Dinero, b: Dinero): -1 | 0 | 1 => {
  mismaMoneda(a, b);
  return a.monto.cmp(b.monto) as -1 | 0 | 1;
};

/** Reparte (a 2 decimales) en `n` partes que suman exactamente el total; los centavos sobrantes van a las primeras. */
export const repartir = (d: Dinero, n: number): Dinero[] => {
  if (!Number.isInteger(n) || n < 1) throw new ErrorDinero('n debe ser un entero >= 1');
  const centavos = redondear(d).monto.times(100);
  const signo = centavos.isNeg() ? -1 : 1;
  const abs = centavos.abs();
  const base = abs.divToInt(n);
  const resto = abs.minus(base.times(n)).toNumber();
  return Array.from({ length: n }, (_, i) =>
    dinero(
      base
        .plus(i < resto ? 1 : 0)
        .times(signo)
        .div(100),
      d.moneda,
    ),
  );
};

/** "123.45" (2 decimales, bancario): para JSON y columnas `numeric`. */
export const aCadena = (d: Dinero): string => d.monto.toDecimalPlaces(2).toFixed(2);

/** Montos en JSON: string decimal con hasta 2 decimales (el tipo de cambio usa hasta 6). */
export const esquemaMonto = z.string().regex(/^-?\d+(\.\d{1,2})?$/, 'Monto con hasta 2 decimales');
export const esquemaTipoCambio = z
  .string()
  .regex(/^\d+(\.\d{1,6})?$/, 'Tipo de cambio con hasta 6 decimales');
export const esquemaDinero = z.object({ monto: esquemaMonto, moneda: z.enum(MONEDAS) });
export type DineroJson = z.infer<typeof esquemaDinero>;

const LOCALE: Record<Idioma, string> = { es: 'es-MX', en: 'en-US' };

/**
 * Símbolo propio de cada locale, sin ambigüedad: es-MX -> "$1,234.50" (MXN) y "USD 1,234.50";
 * en-US -> "$1,234.50" (USD) y "MX$1,234.50".
 */
export const formatearDinero = (d: Dinero, idioma: Idioma): string =>
  new Intl.NumberFormat(LOCALE[idioma], { style: 'currency', currency: d.moneda }).format(
    aCadena(d) as `${number}`,
  );

// Lógica pura de resolución de precios e impuestos (sin BD ni Nest).
import {
  type CategoriaFiscal,
  type Dinero,
  type Moneda,
  type TipoFactor,
  desdeBd,
  dinero,
  multiplicar,
  redondear,
} from '@medic/shared';

/** Fechas 'YYYY-MM-DD'; vigencia con ambos extremos inclusivos y `vigenteHasta` null = abierta. */
interface Vigencia {
  vigenteDesde: string;
  vigenteHasta: string | null;
}

export interface PrecioCandidato extends Vigencia {
  servicioId: string;
  medicoId: string | null;
  sedeId: string | null;
  monto: string;
  moneda: Moneda;
}

export interface TasaCandidata extends Vigencia {
  sedeId: string | null;
  categoriaFiscal: CategoriaFiscal;
  tipoFactor: TipoFactor;
  tasa: string | null;
}

const vigente = (v: Vigencia, fecha: string): boolean =>
  v.vigenteDesde <= fecha && (v.vigenteHasta === null || fecha <= v.vigenteHasta);

/** Precio vigente más específico: médico+sede > médico > sede > general. Sin precio aplicable: null. */
export function resolverPrecio(
  candidatos: readonly PrecioCandidato[],
  p: {
    servicioId: string;
    medicoId?: string | null | undefined;
    sedeId?: string | null | undefined;
    fecha: string;
  },
): Dinero | null {
  let mejor: { c: PrecioCandidato; puntos: number } | null = null;
  for (const c of candidatos) {
    if (c.servicioId !== p.servicioId || !vigente(c, p.fecha)) continue;
    if (c.medicoId !== null && c.medicoId !== p.medicoId) continue;
    if (c.sedeId !== null && c.sedeId !== p.sedeId) continue;
    const puntos = (c.medicoId ? 2 : 0) + (c.sedeId ? 1 : 0);
    if (!mejor || puntos > mejor.puntos) mejor = { c, puntos };
  }
  return mejor && desdeBd(mejor.c.monto, mejor.c.moneda);
}

export interface TasaAplicable {
  tipoFactor: TipoFactor;
  /** Fracción como string ("0.080000"); null si es Exento. */
  tasa: string | null;
}

/** Tasa vigente: la de la sede gana sobre la de todas las sedes. Sin tasa: null. */
export function tasaImpuesto(
  candidatas: readonly TasaCandidata[],
  p: { sedeId: string; categoriaFiscal: CategoriaFiscal; fecha: string },
): TasaAplicable | null {
  const aplicables = candidatas.filter(
    (c) =>
      c.categoriaFiscal === p.categoriaFiscal &&
      (c.sedeId === null || c.sedeId === p.sedeId) &&
      vigente(c, p.fecha),
  );
  const t = aplicables.find((c) => c.sedeId !== null) ?? aplicables[0];
  return t ? { tipoFactor: t.tipoFactor, tasa: t.tasa } : null;
}

/** Impuesto de una base, redondeado a 2 decimales (bancario). Exento: cero. */
export function calcularImpuesto(base: Dinero, t: TasaAplicable): Dinero {
  if (t.tipoFactor === 'Exento' || t.tasa === null) return dinero('0', base.moneda);
  return redondear(multiplicar(base, t.tasa));
}

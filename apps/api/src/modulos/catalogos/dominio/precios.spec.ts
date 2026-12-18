import { aCadena, dinero } from '@medic/shared';
import { describe, expect, it } from 'vitest';

import {
  calcularImpuesto,
  type PrecioCandidato,
  resolverPrecio,
  type TasaCandidata,
  tasaImpuesto,
} from './precios.js';

const S = 'servicio-1';
const M = 'medico-1';
const R = 'sede-R';
const Z = 'sede-Z';

const p = (monto: string, o: Partial<PrecioCandidato> = {}): PrecioCandidato => ({
  servicioId: S,
  medicoId: null,
  sedeId: null,
  monto,
  moneda: 'MXN',
  vigenteDesde: '2026-01-01',
  vigenteHasta: null,
  ...o,
});
const monto = (d: ReturnType<typeof resolverPrecio>) => d && aCadena(d);

describe('resolverPrecio', () => {
  const todos = [
    p('100'),
    p('110', { sedeId: R }),
    p('120', { medicoId: M }),
    p('130', { medicoId: M, sedeId: R }),
  ];
  const q = { servicioId: S, fecha: '2026-06-01' };

  it('médico+sede > médico > sede > general', () => {
    expect(monto(resolverPrecio(todos, { ...q, medicoId: M, sedeId: R }))).toBe('130.00');
    expect(monto(resolverPrecio(todos, { ...q, medicoId: M, sedeId: Z }))).toBe('120.00');
    expect(monto(resolverPrecio(todos, { ...q, sedeId: R }))).toBe('110.00');
    expect(monto(resolverPrecio(todos, { ...q, sedeId: Z }))).toBe('100.00');
    expect(monto(resolverPrecio(todos, q))).toBe('100.00');
  });

  it('con niveles faltantes cae al siguiente más específico', () => {
    expect(
      monto(
        resolverPrecio([p('100'), p('130', { medicoId: M, sedeId: R })], {
          ...q,
          medicoId: M,
          sedeId: Z,
        }),
      ),
    ).toBe('100.00');
    expect(
      monto(
        resolverPrecio([p('110', { sedeId: R }), p('120', { medicoId: M })], {
          ...q,
          medicoId: M,
          sedeId: R,
        }),
      ),
    ).toBe('120.00');
    expect(monto(resolverPrecio([p('110', { sedeId: R })], { ...q, sedeId: R }))).toBe('110.00');
  });

  it('servicio sin precio o de otro servicio: null', () => {
    expect(resolverPrecio([], q)).toBeNull();
    expect(resolverPrecio([p('100', { servicioId: 'otro' })], q)).toBeNull();
    expect(resolverPrecio([p('130', { medicoId: M, sedeId: R })], q)).toBeNull();
  });

  it('vigencias: antes, primer día, último día, después y abierta', () => {
    const c = [p('100', { vigenteDesde: '2026-03-01', vigenteHasta: '2026-03-31' })];
    const en = (fecha: string) => resolverPrecio(c, { servicioId: S, fecha });
    expect(en('2026-02-28')).toBeNull();
    expect(monto(en('2026-03-01'))).toBe('100.00');
    expect(monto(en('2026-03-31'))).toBe('100.00');
    expect(en('2026-04-01')).toBeNull();
    expect(monto(resolverPrecio([p('90')], { servicioId: S, fecha: '2099-12-31' }))).toBe('90.00');
  });

  it('cambio de precio a mitad de periodo', () => {
    const c = [p('100', { vigenteHasta: '2026-06-30' }), p('120', { vigenteDesde: '2026-07-01' })];
    expect(monto(resolverPrecio(c, { servicioId: S, fecha: '2026-06-30' }))).toBe('100.00');
    expect(monto(resolverPrecio(c, { servicioId: S, fecha: '2026-07-01' }))).toBe('120.00');
  });

  it('devuelve Dinero en la moneda de la lista', () => {
    const d = resolverPrecio([p('25.50', { moneda: 'USD' })], q);
    expect(d?.moneda).toBe('USD');
    expect(aCadena(d!)).toBe('25.50');
  });
});

const t = (o: Partial<TasaCandidata>): TasaCandidata => ({
  sedeId: null,
  categoriaFiscal: 'insumo',
  tipoFactor: 'Tasa',
  tasa: '0.160000',
  vigenteDesde: '2026-01-01',
  vigenteHasta: null,
  ...o,
});

describe('tasaImpuesto', () => {
  const q = { sedeId: R, categoriaFiscal: 'insumo', fecha: '2026-06-01' } as const;

  it('la tasa de la sede gana sobre la de todas las sedes', () => {
    const c = [t({}), t({ sedeId: R, tasa: '0.080000' })];
    expect(tasaImpuesto(c, q)?.tasa).toBe('0.080000');
    expect(tasaImpuesto(c, { ...q, sedeId: Z })?.tasa).toBe('0.160000');
  });

  it('respeta categoría, vigencia y devuelve null si no hay', () => {
    expect(tasaImpuesto([], q)).toBeNull();
    expect(tasaImpuesto([t({ categoriaFiscal: 'medicamento' })], q)).toBeNull();
    expect(tasaImpuesto([t({ vigenteHasta: '2026-05-31' })], q)).toBeNull();
    expect(tasaImpuesto([t({ vigenteDesde: '2026-06-02' })], q)).toBeNull();
  });
});

describe('calcularImpuesto', () => {
  const imp = (base: string, tasa: string) =>
    aCadena(calcularImpuesto(dinero(base, 'MXN'), { tipoFactor: 'Tasa', tasa }));

  it('Exento es cero y conserva la moneda', () => {
    const r = calcularImpuesto(dinero('500.00', 'USD'), { tipoFactor: 'Exento', tasa: null });
    expect(aCadena(r)).toBe('0.00');
    expect(r.moneda).toBe('USD');
  });

  it('8 % y 16 % sobre montos con centavos (redondeo bancario)', () => {
    expect(imp('123.45', '0.160000')).toBe('19.75'); // 19.752
    expect(imp('123.45', '0.080000')).toBe('9.88'); // 9.876
    expect(imp('10.25', '0.080000')).toBe('0.82'); // 0.82 exacto
    expect(imp('0.0625', '0.080000')).toBe('0.00'); // 0.005 -> al par (0.00)
    expect(imp('0.1875', '0.080000')).toBe('0.02'); // 0.015 -> al par (0.02)
  });
});

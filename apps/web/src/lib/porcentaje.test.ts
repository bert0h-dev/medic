import { describe, expect, it } from 'vitest';

import { porcentajeATasa, tasaAPorcentaje } from './porcentaje';

describe('tasa <-> porcentaje', () => {
  it.each([
    ['0.160000', '16'],
    ['0.080000', '8'],
    ['0.125000', '12.5'],
    ['1.000000', '100'],
    ['0.000000', '0'],
    ['0.000001', '0.0001'],
  ])('tasa %s = %s %%', (tasa, pct) => {
    expect(tasaAPorcentaje(tasa)).toBe(pct);
    expect(porcentajeATasa(pct)).toBe(tasa);
  });
  it('rechaza lo que no es un porcentaje válido', () => {
    for (const malo of ['', 'abc', '100.5', '101', '-1', '1.23456', '1,5']) {
      expect(porcentajeATasa(malo), malo).toBeNull();
    }
  });
});

import { describe, expect, it } from 'vitest';

import { esperaMs } from './espera.js';

describe('esperaMs', () => {
  it('crece de forma exponencial (sin jitter: azar 0.5)', () => {
    expect([1, 2, 3].map((n) => esperaMs(n, () => 0.5))).toEqual([10_000, 20_000, 40_000]);
  });
  it('tiene tope de 1 h', () => {
    expect(esperaMs(20, () => 0.5)).toBe(3_600_000);
  });
  it('el jitter es de ±20%', () => {
    expect(esperaMs(1, () => 0)).toBe(8_000);
    expect(esperaMs(1, () => 1)).toBeCloseTo(12_000);
  });
});

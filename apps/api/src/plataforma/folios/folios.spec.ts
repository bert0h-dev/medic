import { describe, expect, it } from 'vitest';

import { formatearFolio } from './folios.js';

describe('formatearFolio', () => {
  it('solo prefijo y número', () => {
    expect(formatearFolio({ prefijo: 'EXP', numero: 123 })).toBe('EXP-000123');
  });
  it('con sede y año', () => {
    expect(formatearFolio({ prefijo: 'CIT', sede: 'RS', anio: 2026, numero: 45 })).toBe(
      'CIT-RS-2026-000045',
    );
  });
  it('no trunca más de 6 dígitos', () => {
    expect(formatearFolio({ prefijo: 'EXP', numero: 1234567 })).toBe('EXP-1234567');
  });
});

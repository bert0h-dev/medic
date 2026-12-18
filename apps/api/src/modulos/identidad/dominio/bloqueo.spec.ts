import { describe, expect, it } from 'vitest';

import { minutosDeBloqueo, registrarFallo } from './bloqueo.js';

const ahora = new Date('2026-01-01T00:00:00Z');
const minutos = (r: { bloqueadoHasta: Date | null }) =>
  r.bloqueadoHasta && (r.bloqueadoHasta.getTime() - ahora.getTime()) / 60_000;

describe('registrarFallo', () => {
  it('no bloquea antes del quinto fallo', () => {
    for (const previos of [0, 1, 2, 3])
      expect(registrarFallo(previos, ahora)).toEqual({
        intentosFallidos: previos + 1,
        bloqueadoHasta: null,
      });
  });

  it('bloquea 15 min al quinto fallo y duplica en cada múltiplo de 5', () => {
    expect(minutos(registrarFallo(4, ahora))).toBe(15);
    expect(minutos(registrarFallo(9, ahora))).toBe(30);
    expect(minutos(registrarFallo(14, ahora))).toBe(60);
    expect(registrarFallo(5, ahora).bloqueadoHasta).toBeNull();
  });

  it('tiene tope de 24 h', () => {
    expect(minutos(registrarFallo(49, ahora))).toBe(24 * 60);
    expect(minutos(registrarFallo(999_999, ahora))).toBe(24 * 60);
  });
});

describe('minutosDeBloqueo', () => {
  it('redondea hacia arriba y devuelve 0 sin bloqueo vigente', () => {
    expect(minutosDeBloqueo(new Date(ahora.getTime() + 61_000), ahora)).toBe(2);
    expect(minutosDeBloqueo(new Date(ahora.getTime() + 15 * 60_000), ahora)).toBe(15);
    expect(minutosDeBloqueo(ahora, ahora)).toBe(0);
    expect(minutosDeBloqueo(null, ahora)).toBe(0);
  });
});

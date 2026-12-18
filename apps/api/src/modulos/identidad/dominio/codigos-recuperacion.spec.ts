import { describe, expect, it } from 'vitest';

import {
  CANTIDAD_CODIGOS,
  generarCodigos,
  hashDeCodigo,
  normalizarCodigo,
} from './codigos-recuperacion.js';

describe('codigos de recuperación', () => {
  it('genera 10 códigos únicos con formato XXXXXXXX-XXXXXXXX en base32', () => {
    const c = generarCodigos();
    expect(c).toHaveLength(CANTIDAD_CODIGOS);
    expect(new Set(c).size).toBe(CANTIDAD_CODIGOS);
    for (const x of c) expect(x).toMatch(/^[A-Z2-7]{8}-[A-Z2-7]{8}$/);
  });

  it('normaliza mayúsculas, guiones y espacios', () => {
    expect(normalizarCodigo(' abcd2345-efgh 6723 ')).toBe('ABCD2345EFGH6723');
  });

  it('el hash es SHA-256 hex y no depende del formato escrito', () => {
    expect(hashDeCodigo('abcd2345-efgh6723')).toBe(hashDeCodigo('ABCD2345EFGH6723'));
    expect(hashDeCodigo('ABCD2345EFGH6723')).toMatch(/^[0-9a-f]{64}$/);
  });
});

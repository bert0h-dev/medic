import { describe, expect, it } from 'vitest';

import { limpiarSensibles, soloCambios } from './sanitizar.js';

describe('limpiarSensibles', () => {
  it('elimina recursivamente claves sensibles, también dentro de arreglos', () => {
    const r = limpiarSensibles({
      nombre: 'x',
      contrasena: 'a',
      contrasenaHash: 'b',
      totpSecretoCifrado: 'c',
      totpActivo: true,
      codigosRecuperacionHash: ['d'],
      TokenHash: 'e',
      secretoX: 'f',
      password: 'g',
      anidado: { token: 'h', ok: 1, lista: [{ secreto: 'i', ok: 2 }] },
    });
    expect(r).toEqual({ nombre: 'x', anidado: { ok: 1, lista: [{ ok: 2 }] } });
  });
});

describe('soloCambios', () => {
  it('conserva únicamente lo modificado', () => {
    expect(soloCambios({ a: 1, b: 2, c: 3 }, { a: 1, b: 5, d: 4 })).toEqual({
      antes: { b: 2, c: 3 },
      despues: { b: 5, d: 4 },
    });
  });
});

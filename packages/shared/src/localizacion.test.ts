import { describe, expect, it } from 'vitest';

import { esIdioma, esMoneda } from './localizacion.js';

describe('localización', () => {
  it('reconoce las monedas soportadas', () => {
    expect(esMoneda('MXN')).toBe(true);
    expect(esMoneda('USD')).toBe(true);
    expect(esMoneda('EUR')).toBe(false);
    expect(esMoneda(10)).toBe(false);
  });

  it('reconoce los idiomas soportados', () => {
    expect(esIdioma('es')).toBe(true);
    expect(esIdioma('en')).toBe(true);
    expect(esIdioma('fr')).toBe(false);
  });
});

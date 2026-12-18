import { describe, expect, it } from 'vitest';

import { MENSAJES } from './mensajes.js';
import { traducir } from './traducir.js';

describe('traducir', () => {
  it('traduce según el idioma', () => {
    expect(traducir('es', 'error.NO_ENCONTRADO.title')).toBe('No encontrado');
    expect(traducir('en', 'error.NO_ENCONTRADO.title')).toBe('Not found');
  });

  it('interpola parámetros y deja intactos los que faltan', () => {
    MENSAJES.es['t.x'] = 'Hola {nombre} {otro}';
    expect(traducir('es', 't.x', { nombre: 'Ana' })).toBe('Hola Ana {otro}');
  });

  it('cae a es si el idioma no tiene el texto, y a la clave si no existe en ninguno', () => {
    MENSAJES.es['t.solo-es'] = 'solo es';
    expect(traducir('en', 't.solo-es')).toBe('solo es');
    expect(traducir('en', 't.nada')).toBe('t.nada');
  });
});

import { CODIGOS_ERROR } from '@medic/shared';
import { describe, expect, it } from 'vitest';

import { errores, recursos } from './index.js';

const claves = (o: unknown, base = ''): string[] =>
  typeof o === 'object' && o !== null
    ? Object.entries(o).flatMap(([k, v]) => claves(v, base ? `${base}.${k}` : k))
    : [base];

describe('traducciones web', () => {
  it('es y en tienen exactamente las mismas claves', () => {
    expect(claves(recursos.en.web).sort()).toEqual(claves(recursos.es.web).sort());
  });
});

describe('errores de la API', () => {
  it('todo código tiene mensaje es/en y no sobran claves', () => {
    const codigos = Object.keys(CODIGOS_ERROR).sort();
    for (const idioma of ['es', 'en'] as const) {
      const m = errores[idioma] as Record<string, { title: string; detail: string }>;
      expect(Object.keys(m).sort(), idioma).toEqual(codigos);
      for (const c of codigos) {
        expect(m[c]?.title, `${idioma}:${c}`).toBeTruthy();
        expect(m[c]?.detail, `${idioma}:${c}`).toBeTruthy();
      }
    }
  });
});

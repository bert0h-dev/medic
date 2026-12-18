import { describe, expect, it } from 'vitest';

import { recursos } from './index.js';

const claves = (o: unknown, base = ''): string[] =>
  typeof o === 'object' && o !== null
    ? Object.entries(o).flatMap(([k, v]) => claves(v, base ? `${base}.${k}` : k))
    : [base];

describe('traducciones web', () => {
  it('es y en tienen exactamente las mismas claves', () => {
    expect(claves(recursos.en.web).sort()).toEqual(claves(recursos.es.web).sort());
  });
});

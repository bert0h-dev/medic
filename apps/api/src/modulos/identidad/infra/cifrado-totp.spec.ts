import { randomBytes } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { cifrar, descifrar } from './cifrado-totp.js';

const clave = randomBytes(32);

describe('cifrado-totp', () => {
  it('ida y vuelta, con formato versión|iv|tag|texto y IV distinto en cada cifrado', () => {
    const a = cifrar('JBSWY3DPEHPK3PXP', clave);
    expect(a[0]).toBe(1);
    expect(a.length).toBe(1 + 12 + 16 + 'JBSWY3DPEHPK3PXP'.length);
    expect(descifrar(a, clave)).toBe('JBSWY3DPEHPK3PXP');
    expect(cifrar('JBSWY3DPEHPK3PXP', clave).equals(a)).toBe(false);
  });

  it('falla si se altera el tag, el texto o la versión, o con otra clave', () => {
    const a = cifrar('secreto', clave);
    for (const pos of [0, 5, 13, a.length - 1]) {
      const b = Buffer.from(a);
      b[pos] = (b[pos] ?? 0) ^ 1;
      expect(() => descifrar(b, clave)).toThrow();
    }
    expect(() => descifrar(a, randomBytes(32))).toThrow();
    expect(() => descifrar(a.subarray(0, 20), clave)).toThrow();
  });
});

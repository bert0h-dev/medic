import { pino } from 'pino';
import { describe, expect, it } from 'vitest';

import { opcionesPino } from './opciones-pino.js';

describe('opcionesPino', () => {
  it('redacta claves sensibles hasta 2 niveles y deja pasar el resto', () => {
    let salida = '';
    const logger = pino(opcionesPino('log'), { write: (s: string) => (salida += s) });
    logger.info({
      password: 'a',
      curp: 'b',
      paciente: { diagnostico: 'c', nombre: 'Ana' },
      a: { b: { token: 'd' } },
      req: { headers: { authorization: 'Bearer x' } },
    });
    const linea = JSON.parse(salida) as Record<string, unknown>;
    expect(linea).toMatchObject({
      password: '[REDACTADO]',
      curp: '[REDACTADO]',
      paciente: { diagnostico: '[REDACTADO]', nombre: 'Ana' },
      a: { b: { token: '[REDACTADO]' } },
      req: { headers: { authorization: '[REDACTADO]' } },
    });
  });
});

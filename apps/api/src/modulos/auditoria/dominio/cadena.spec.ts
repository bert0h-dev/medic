import { describe, expect, it } from 'vitest';

import {
  ESTADO_INICIAL,
  HASH_INICIAL,
  hashEvento,
  jsonCanonico,
  verificarSiguiente,
} from './cadena.js';

const evento = { id: 'a', accion: 'login', despues: { b: 1, a: [{ y: 2, x: 1 }] }, nulo: null };

describe('cadena de hashes', () => {
  it('el orden de las claves no altera el hash', () => {
    const otro = { nulo: null, despues: { a: [{ x: 1, y: 2 }], b: 1 }, accion: 'login', id: 'a' };
    expect(jsonCanonico(otro)).toBe(jsonCanonico(evento));
    expect(hashEvento(HASH_INICIAL, otro)).toBe(hashEvento(HASH_INICIAL, evento));
  });

  it('cambiar un campo o el hash previo cambia el hash', () => {
    const h = hashEvento(HASH_INICIAL, evento);
    expect(hashEvento(HASH_INICIAL, { ...evento, accion: 'logout' })).not.toBe(h);
    expect(hashEvento('1'.repeat(64), evento)).not.toBe(h);
  });

  it('las fechas van en ISO con milisegundos', () => {
    expect(jsonCanonico({ f: new Date('2026-01-02T03:04:05.006Z') })).toBe(
      '{"f":"2026-01-02T03:04:05.006Z"}',
    );
  });

  it('detecta hueco, previo incoherente y hash alterado', () => {
    const h1 = hashEvento(HASH_INICIAL, evento);
    const e1 = { secuencia: 1, hashPrevio: HASH_INICIAL, hash: h1, evento };
    const r1 = verificarSiguiente(ESTADO_INICIAL, e1);
    expect(r1).toEqual({ ok: true, estado: { secuencia: 1, hash: h1 } });
    expect(verificarSiguiente(ESTADO_INICIAL, { ...e1, secuencia: 2 })).toEqual({
      ok: false,
      secuencia: 1,
      motivo: 'hueco',
    });
    if (!r1.ok) return;
    const e2 = { secuencia: 2, hashPrevio: h1, hash: hashEvento(h1, evento), evento };
    expect(verificarSiguiente(r1.estado, { ...e2, hashPrevio: HASH_INICIAL })).toMatchObject({
      motivo: 'previo',
    });
    expect(verificarSiguiente(r1.estado, { ...e2, evento: { ...evento, id: 'z' } })).toMatchObject({
      motivo: 'hash',
    });
  });
});

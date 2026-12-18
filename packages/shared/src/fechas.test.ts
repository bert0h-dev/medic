import { describe, expect, it } from 'vitest';

import {
  ZONA_SEDE_PREDETERMINADA as Z,
  fechaLocal,
  formatearFecha,
  formatearHora,
  horaLocal,
  inicioDelDia,
  rangoDelDia,
} from './fechas.js';

const horas = (r: { desde: Date; hasta: Date }) => (r.hasta.getTime() - r.desde.getTime()) / 36e5;

describe('rangoDelDia en America/Tijuana', () => {
  it('día normal: 24 h, medianoche local = 08:00 UTC en invierno (PST)', () => {
    const r = rangoDelDia('2026-01-15', Z);
    expect(r.desde.toISOString()).toBe('2026-01-15T08:00:00.000Z');
    expect(r.hasta.toISOString()).toBe('2026-01-16T08:00:00.000Z');
  });
  it('verano: medianoche local = 07:00 UTC (PDT)', () => {
    expect(rangoDelDia('2026-07-01', Z).desde.toISOString()).toBe('2026-07-01T07:00:00.000Z');
  });
  it('marzo (adelanto): día de 23 horas', () => {
    const r = rangoDelDia('2026-03-08', Z);
    expect(horas(r)).toBe(23);
    expect(r.desde.toISOString()).toBe('2026-03-08T08:00:00.000Z');
    expect(r.hasta.toISOString()).toBe('2026-03-09T07:00:00.000Z');
  });
  it('noviembre (atraso): día de 25 horas', () => {
    const r = rangoDelDia('2026-11-01', Z);
    expect(horas(r)).toBe(25);
    expect(r.hasta.toISOString()).toBe('2026-11-02T08:00:00.000Z');
  });
  it('fecha inválida falla', () => {
    expect(() => rangoDelDia('2026-1-5', Z)).toThrow(/inválida/);
  });
});

describe('local vs UTC', () => {
  it('00:30 UTC todavía es el día anterior en Tijuana', () => {
    const i = new Date('2026-01-15T00:30:00Z');
    expect(fechaLocal(i, Z)).toBe('2026-01-14');
    expect(fechaLocal(i, 'UTC')).toBe('2026-01-15');
    expect(horaLocal(i, Z)).toBe(16);
    expect(inicioDelDia(i, Z).toISOString()).toBe('2026-01-14T08:00:00.000Z');
  });
  it('inicioDelDia acepta fecha local y coincide con rangoDelDia', () => {
    expect(inicioDelDia('2026-03-08', Z)).toEqual(rangoDelDia('2026-03-08', Z).desde);
  });
  it('instante a las 23:59 locales pertenece a su día', () => {
    const i = new Date('2026-01-16T07:59:00Z');
    expect(fechaLocal(i, Z)).toBe('2026-01-15');
    const r = rangoDelDia('2026-01-15', Z);
    expect(i >= r.desde && i < r.hasta).toBe(true);
  });
});

describe('formato', () => {
  const i = new Date('2026-01-15T20:30:00Z'); // 12:30 PST
  it('fecha y hora en la zona, por idioma', () => {
    expect(formatearFecha(i, Z, 'es', 'larga')).toBe('15 de enero de 2026');
    expect(formatearFecha(i, Z, 'en', 'larga')).toBe('January 15, 2026');
    expect(formatearHora(i, Z, 'en')).toMatch(/^12:30\sPM$/);
    expect(formatearHora(i, Z, 'es')).toMatch(/12:30/);
  });
});

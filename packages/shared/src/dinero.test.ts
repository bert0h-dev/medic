import { describe, expect, it } from 'vitest';

import {
  ErrorDinero,
  aCadena,
  comparar,
  convertir,
  desdeBd,
  dinero,
  esCero,
  esquemaDinero,
  esquemaMonto,
  formatearDinero,
  multiplicar,
  porcentaje,
  redondear,
  repartir,
  restar,
  sumar,
} from './dinero.js';

const mxn = (m: string) => dinero(m, 'MXN');
const r = (m: string) => aCadena(redondear(mxn(m)));

describe('redondeo bancario a 2 decimales', () => {
  it('lleva la mitad al par', () => {
    expect(r('0.005')).toBe('0.00');
    expect(r('0.015')).toBe('0.02');
    expect(r('0.025')).toBe('0.02');
    expect(r('0.125')).toBe('0.12');
    expect(r('0.135')).toBe('0.14');
  });
  it('en negativos', () => {
    expect(r('-0.005')).toBe('0.00');
    expect(r('-0.015')).toBe('-0.02');
    expect(r('-0.025')).toBe('-0.02');
    expect(r('-0.125')).toBe('-0.12');
  });
  it('fuera de la mitad redondea normal', () => {
    expect(r('1.2349')).toBe('1.23');
    expect(r('1.2351')).toBe('1.24');
  });
});

describe('aritmética', () => {
  it('0.1 + 0.2 es exacto', () => {
    expect(aCadena(sumar(mxn('0.1'), mxn('0.2')))).toBe('0.30');
    expect(sumar(mxn('0.1'), mxn('0.2')).monto.eq('0.3')).toBe(true);
  });
  it('resta, multiplica, compara y esCero', () => {
    expect(aCadena(restar(mxn('10'), mxn('0.01')))).toBe('9.99');
    expect(aCadena(multiplicar(mxn('33.33'), '3'))).toBe('99.99');
    expect(comparar(mxn('1'), mxn('2'))).toBe(-1);
    expect(comparar(mxn('2'), mxn('2.00'))).toBe(0);
    expect(esCero(restar(mxn('1.1'), mxn('1.10')))).toBe(true);
  });
  it('IVA 16 % sobre montos con centavos', () => {
    expect(aCadena(porcentaje(mxn('123.45'), '16'))).toBe('19.75'); // 19.752
    expect(aCadena(porcentaje(mxn('100.03'), '16'))).toBe('16.00'); // 16.0048
    expect(aCadena(porcentaje(mxn('0.03'), '16'))).toBe('0.00'); // 0.0048
    expect(aCadena(porcentaje(mxn('0.25'), '16'))).toBe('0.04'); // 0.04 exacto
  });
  it('descuento %', () => {
    const precio = mxn('850.50');
    const desc = redondear(porcentaje(precio, '10')); // 85.05
    expect(aCadena(desc)).toBe('85.05');
    expect(aCadena(restar(precio, desc))).toBe('765.45');
    expect(aCadena(redondear(porcentaje(mxn('10.25'), '50')))).toBe('5.12'); // 5.125 -> par
  });
  it('error tipado al mezclar monedas', () => {
    expect(() => sumar(mxn('1'), dinero('1', 'USD'))).toThrow(ErrorDinero);
    expect(() => restar(mxn('1'), dinero('1', 'USD'))).toThrow(/Monedas distintas/);
    expect(() => comparar(mxn('1'), dinero('1', 'USD'))).toThrow(ErrorDinero);
  });
});

describe('conversión (tipo de cambio = MXN por 1 USD)', () => {
  it('USD -> MXN', () => {
    const c = convertir(dinero('100', 'USD'), 'MXN', '17.2345');
    expect(c.moneda).toBe('MXN');
    expect(c.monto.toString()).toBe('1723.45');
    expect(aCadena(convertir(dinero('33.33', 'USD'), 'MXN', '17.123456'))).toBe('570.72'); // 570.7160...
  });
  it('MXN -> USD con 6 decimales intermedios y redondeo final', () => {
    const c = convertir(mxn('1000'), 'USD', '17.2345');
    expect(c.monto.decimalPlaces()).toBeLessThanOrEqual(6);
    expect(aCadena(c)).toBe('58.02');
    expect(aCadena(convertir(mxn('500'), 'USD', '16.9999'))).toBe('29.41');
  });
  it('misma moneda no cambia; tipo de cambio inválido falla', () => {
    expect(convertir(mxn('5'), 'MXN', '17').monto.toString()).toBe('5');
    expect(() => convertir(mxn('5'), 'USD', '0')).toThrow(ErrorDinero);
  });
});

describe('construcción y serialización', () => {
  it('rechaza number y strings no decimales', () => {
    expect(() => dinero(1.5 as unknown as string, 'MXN')).toThrow(/number/);
    expect(() => dinero('1e3', 'MXN')).toThrow(ErrorDinero);
    expect(() => dinero('', 'MXN')).toThrow(ErrorDinero);
    expect(() => dinero('1,000.00', 'MXN')).toThrow(ErrorDinero);
  });
  it('es inmutable y desdeBd/aCadena hacen ida y vuelta', () => {
    const d = desdeBd('1234.50', 'USD');
    expect(Object.isFrozen(d)).toBe(true);
    expect(aCadena(d)).toBe('1234.50');
    expect(aCadena(mxn('7'))).toBe('7.00');
  });
  it('esquemas Zod', () => {
    expect(esquemaMonto.safeParse('12.34').success).toBe(true);
    expect(esquemaMonto.safeParse('-12').success).toBe(true);
    expect(esquemaMonto.safeParse('12.345').success).toBe(false);
    expect(esquemaMonto.safeParse(12.3).success).toBe(false);
    expect(esquemaDinero.safeParse({ monto: '1.00', moneda: 'MXN' }).success).toBe(true);
    expect(esquemaDinero.safeParse({ monto: '1.00', moneda: 'EUR' }).success).toBe(false);
  });
});

describe('repartir', () => {
  it('no pierde centavos', () => {
    const partes = repartir(mxn('100'), 3).map(aCadena);
    expect(partes).toEqual(['33.34', '33.33', '33.33']);
    expect(aCadena(partes.map((p) => mxn(p)).reduce(sumar))).toBe('100.00');
  });
  it('negativos y n inválido', () => {
    expect(repartir(mxn('-0.05'), 2).map(aCadena)).toEqual(['-0.03', '-0.02']);
    expect(() => repartir(mxn('1'), 0)).toThrow(ErrorDinero);
  });
});

describe('formatearDinero', () => {
  it('es-MX y en-US', () => {
    expect(formatearDinero(mxn('1234.5'), 'es')).toBe('$1,234.50');
    expect(formatearDinero(dinero('1234.5', 'USD'), 'es')).toBe('USD\u00a01,234.50');
    expect(formatearDinero(dinero('1234.5', 'USD'), 'en')).toBe('$1,234.50');
    expect(formatearDinero(mxn('1234.5'), 'en')).toBe('MX$1,234.50');
  });
});

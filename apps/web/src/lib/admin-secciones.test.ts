import { describe, expect, it } from 'vitest';

import { seccionesPermitidas } from './admin-secciones';

const ids = (permisos: string[]) => seccionesPermitidas(permisos).map((s) => s.id);

describe('seccionesPermitidas', () => {
  it('sin permisos no hay secciones', () => {
    expect(ids([])).toEqual([]);
  });
  it('muestra solo las secciones cuyo permiso se tiene, en el orden del menú', () => {
    expect(ids(['catalogos.precio.leer', 'identidad.usuario.leer'])).toEqual([
      'usuarios',
      'precios',
    ]);
  });
  it('servicios y precios abren con leer o con administrar', () => {
    expect(ids(['catalogos.servicio.administrar'])).toEqual(['servicios']);
    expect(ids(['catalogos.precio.administrar'])).toEqual(['precios']);
  });
  it('permisos de escritura sin lectura no abren usuarios ni roles', () => {
    expect(ids(['identidad.usuario.crear', 'identidad.rol.administrar'])).toEqual([]);
  });
});

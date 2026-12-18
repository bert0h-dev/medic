import { describe, expect, it } from 'vitest';

import { modulosPermitidos } from './modulos';

const ids = (permisos: string[]) => modulosPermitidos(permisos).map((m) => m.id);

describe('modulosPermitidos', () => {
  it('sin permisos no hay módulos', () => {
    expect(ids([])).toEqual([]);
  });
  it('filtra por permiso exacto y conserva el orden del menú', () => {
    expect(ids(['caja.cargo.leer', 'agenda.cita.leer'])).toEqual(['agenda', 'caja']);
  });
  it('Reportes aparece con cualquier reportes.*.leer', () => {
    expect(ids(['reportes.ingresos.leer'])).toEqual(['reportes']);
    expect(ids(['reportes.ingresos.exportar'])).toEqual([]);
  });
  it('Administración aparece con el permiso de cualquiera de sus secciones', () => {
    for (const p of [
      'organizacion.sede.administrar',
      'identidad.usuario.leer',
      'identidad.rol.leer',
      'catalogos.servicio.administrar',
      'catalogos.precio.leer',
      'catalogos.impuesto.administrar',
    ])
      expect(ids([p])).toEqual(['administracion']);
  });
});

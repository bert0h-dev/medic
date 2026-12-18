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
  it('Administración aparece con cualquiera de sus tres permisos', () => {
    for (const p of [
      'organizacion.sede.administrar',
      'identidad.usuario.leer',
      'catalogos.servicio.administrar',
    ])
      expect(ids([p])).toEqual(['administracion']);
  });
});

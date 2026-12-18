import type { CodigoPermiso } from '@medic/shared';

/** Secciones de Administración y el permiso que las abre (basta con uno). */
export const SECCIONES = [
  { id: 'usuarios', ruta: '/administracion/usuarios', permisos: ['identidad.usuario.leer'] },
  { id: 'roles', ruta: '/administracion/roles', permisos: ['identidad.rol.leer'] },
  { id: 'sedes', ruta: '/administracion/sedes', permisos: ['organizacion.sede.administrar'] },
  {
    id: 'servicios',
    ruta: '/administracion/servicios',
    permisos: ['catalogos.servicio.leer', 'catalogos.servicio.administrar'],
  },
  {
    id: 'precios',
    ruta: '/administracion/precios',
    permisos: ['catalogos.precio.leer', 'catalogos.precio.administrar'],
  },
  {
    id: 'impuestos',
    ruta: '/administracion/impuestos',
    permisos: ['catalogos.impuesto.administrar'],
  },
] as const satisfies readonly { id: string; ruta: string; permisos: readonly CodigoPermiso[] }[];

export type SeccionId = (typeof SECCIONES)[number]['id'];

export const seccionesPermitidas = (permisos: readonly string[]) =>
  SECCIONES.filter((s) => s.permisos.some((p) => permisos.includes(p)));

export const puede = (permisos: readonly string[], permiso: CodigoPermiso) =>
  permisos.includes(permiso);

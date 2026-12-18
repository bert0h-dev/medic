/** Tipos y llamadas de la administración (usuarios, roles, sedes, catálogos). Contratos: docs/arquitectura/05 §2.1 y §2.2. */
import type {
  AsignacionRol,
  CategoriaFiscal,
  EmisorPorDefecto,
  Moneda,
  PaginaUsuarios,
  PermisoCatalogo,
  RolAdmin,
  TipoFactor,
  TipoServicio,
  UsuarioAdmin,
  UsuarioConContrasenaTemporal,
} from '@medic/shared';

import { api } from './api';

export interface SedeAdmin {
  id: string;
  codigo: string;
  nombre: string;
  zonaHoraria: string;
  monedaBase: Moneda;
  activa: boolean;
}
export interface AreaAdmin {
  id: string;
  sedeId: string;
  nombre: string;
  tipo: string;
}
export interface RecursoAdmin {
  id: string;
  sedeId: string;
  areaId: string;
  tipo: string;
  nombre: string;
  activo: boolean;
}
export interface EspecialidadAdmin {
  id: string;
  codigo: string;
  nombreEs: string;
  nombreEn: string | null;
  confidencialPorDefecto: boolean;
}
export interface ServicioAdmin {
  id: string;
  codigo: string;
  nombreEs: string;
  nombreEn: string | null;
  tipo: TipoServicio;
  especialidadId: string | null;
  areaTipo: string | null;
  duracionMin: number | null;
  agendable: boolean;
  claveProdServSat: string | null;
  claveUnidadSat: string | null;
  objetoImpuesto: string | null;
  categoriaFiscal: CategoriaFiscal;
  emisorPorDefecto: EmisorPorDefecto;
  activo: boolean;
}
export interface ListaPrecioAdmin {
  id: string;
  codigo: string;
  nombre: string;
  moneda: Moneda;
  esDefault: boolean;
  activa: boolean;
}
export interface PrecioAdmin {
  id: string;
  listaPrecioId: string;
  servicioId: string;
  medicoId: string | null;
  sedeId: string | null;
  monto: string;
  vigenteDesde: string;
  vigenteHasta: string | null;
}
export interface TasaAdmin {
  id: string;
  sedeId: string | null;
  categoriaFiscal: CategoriaFiscal;
  impuesto: string;
  tipoFactor: TipoFactor;
  tasa: string | null;
  vigenteDesde: string;
  vigenteHasta: string | null;
}

const enviar = <T>(metodo: 'POST' | 'PUT' | 'PATCH', ruta: string, cuerpo?: unknown) =>
  api<T>(ruta, { metodo, ...(cuerpo !== undefined && { cuerpo }) });

export const adminApi = {
  // usuarios
  usuarios: (q: {
    q?: string | undefined;
    estado?: string | undefined;
    cursor?: string | undefined;
  }) => {
    const p = new URLSearchParams({ limite: '25' });
    for (const [k, v] of Object.entries(q)) if (v) p.set(k, v);
    return api<PaginaUsuarios>(`/usuarios?${p.toString()}`);
  },
  usuario: (id: string) => api<UsuarioAdmin>(`/usuarios/${id}`),
  crearUsuario: (c: unknown) => enviar<UsuarioConContrasenaTemporal>('POST', '/usuarios', c),
  editarUsuario: (id: string, c: unknown) => enviar<UsuarioAdmin>('PATCH', `/usuarios/${id}`, c),
  asignarRoles: (id: string, roles: AsignacionRol[]) =>
    enviar<UsuarioAdmin>('PUT', `/usuarios/${id}/roles`, { roles }),
  accionUsuario: (id: string, accion: 'bloquear' | 'desbloquear' | 'restablecer-2fa') =>
    enviar<UsuarioAdmin>('POST', `/usuarios/${id}/${accion}`),
  restablecerContrasena: (id: string) =>
    enviar<UsuarioConContrasenaTemporal>('POST', `/usuarios/${id}/restablecer-contrasena`),
  // roles
  roles: () => api<RolAdmin[]>('/roles'),
  permisos: () => api<PermisoCatalogo[]>('/permisos'),
  crearRol: (c: unknown) => enviar<RolAdmin>('POST', '/roles', c),
  editarRol: (id: string, c: unknown) => enviar<RolAdmin>('PATCH', `/roles/${id}`, c),
  // organización
  sedes: () => api<SedeAdmin[]>('/sedes'),
  sede: (id: string) => api<SedeAdmin>(`/sedes/${id}`),
  crearSede: (c: unknown) => enviar<SedeAdmin>('POST', '/sedes', c),
  editarSede: (id: string, c: unknown) => enviar<SedeAdmin>('PATCH', `/sedes/${id}`, c),
  estadoSede: (id: string, accion: 'activar' | 'desactivar') =>
    enviar<SedeAdmin>('POST', `/sedes/${id}/${accion}`),
  areas: (sedeId: string) => api<AreaAdmin[]>(`/sedes/${sedeId}/areas`),
  crearArea: (sedeId: string, c: unknown) => enviar<AreaAdmin>('POST', `/sedes/${sedeId}/areas`, c),
  editarArea: (sedeId: string, id: string, c: unknown) =>
    enviar<AreaAdmin>('PATCH', `/sedes/${sedeId}/areas/${id}`, c),
  recursos: (sedeId: string) => api<RecursoAdmin[]>(`/sedes/${sedeId}/recursos`),
  crearRecurso: (sedeId: string, c: unknown) =>
    enviar<RecursoAdmin>('POST', `/sedes/${sedeId}/recursos`, c),
  editarRecurso: (sedeId: string, id: string, c: unknown) =>
    enviar<RecursoAdmin>('PATCH', `/sedes/${sedeId}/recursos/${id}`, c),
  // catálogos
  especialidades: () => api<EspecialidadAdmin[]>('/catalogos/especialidades'),
  crearEspecialidad: (c: unknown) =>
    enviar<EspecialidadAdmin>('POST', '/catalogos/especialidades', c),
  editarEspecialidad: (id: string, c: unknown) =>
    enviar<EspecialidadAdmin>('PATCH', `/catalogos/especialidades/${id}`, c),
  servicios: (activo?: boolean) =>
    api<ServicioAdmin[]>(
      `/catalogos/servicios${activo === undefined ? '' : `?activo=${String(activo)}`}`,
    ),
  crearServicio: (c: unknown) => enviar<ServicioAdmin>('POST', '/catalogos/servicios', c),
  editarServicio: (id: string, c: unknown) =>
    enviar<ServicioAdmin>('PATCH', `/catalogos/servicios/${id}`, c),
  estadoServicio: (id: string, accion: 'activar' | 'desactivar') =>
    enviar<ServicioAdmin>('POST', `/catalogos/servicios/${id}/${accion}`),
  listas: () => api<ListaPrecioAdmin[]>('/catalogos/listas-precio'),
  crearLista: (c: unknown) => enviar<ListaPrecioAdmin>('POST', '/catalogos/listas-precio', c),
  editarLista: (id: string, c: unknown) =>
    enviar<ListaPrecioAdmin>('PATCH', `/catalogos/listas-precio/${id}`, c),
  listaDefault: (id: string) =>
    enviar<ListaPrecioAdmin>('POST', `/catalogos/listas-precio/${id}/default`),
  precios: (listaPrecioId: string) =>
    api<PrecioAdmin[]>(`/catalogos/precios?listaPrecioId=${listaPrecioId}`),
  crearPrecio: (c: unknown) => enviar<PrecioAdmin>('POST', '/catalogos/precios', c),
  cambiarPrecio: (c: unknown) => enviar<unknown>('POST', '/catalogos/precios/cambiar', c),
  cerrarPrecio: (id: string, hasta: string) =>
    enviar<PrecioAdmin>('POST', `/catalogos/precios/${id}/cerrar`, { hasta }),
  tasas: () => api<TasaAdmin[]>('/catalogos/tasas-impuesto'),
  crearTasa: (c: unknown) => enviar<TasaAdmin>('POST', '/catalogos/tasas-impuesto', c),
  cerrarTasa: (id: string, hasta: string) =>
    enviar<TasaAdmin>('POST', `/catalogos/tasas-impuesto/${id}/cerrar`, { hasta }),
};

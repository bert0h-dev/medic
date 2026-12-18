import { queryOptions } from '@tanstack/react-query';
import { type Idioma } from '@medic/i18n';

import { api } from './api';

export interface Usuario {
  id: string;
  nombre: string;
  apellidos: string;
  email: string;
  idioma: Idioma;
}
export interface Sede {
  id: string;
  codigo: string;
  nombre: string;
}
export interface Yo {
  usuario: Usuario;
  sedeActiva: Sede | null;
  sedes: Sede[];
  roles: string[];
  permisos: string[];
  descuentoMaxPct: string;
}
export type PasoPendiente = 'cambiar_contrasena' | 'configurar_2fa' | 'verificar_2fa';
export interface RespuestaLogin {
  usuario: Usuario;
  segundoFactor: 'configurar' | 'verificar';
  pasoPendiente: PasoPendiente;
}
export interface RespuestaVerificar {
  usuario: Usuario;
  codigosRecuperacion?: string[];
  codigosRestantes?: number;
}

/** Tenant fijo por configuración: el usuario no lo escribe. */
export const TENANT = (import.meta.env['VITE_TENANT'] as string | undefined) ?? 'cmp';

export const consultaYo = queryOptions({
  queryKey: ['yo'],
  queryFn: () => api<Yo>('/auth/yo'),
  retry: false,
  staleTime: 60_000,
});

export const entrar = (correo: string, contrasena: string) =>
  api<RespuestaLogin>('/auth/login', {
    metodo: 'POST',
    cuerpo: { tenant: TENANT, email: correo, contrasena },
  });
export const configurar2fa = () => api<{ uri: string }>('/auth/2fa/configurar', { metodo: 'POST' });
export const verificar2fa = (codigo: string) =>
  api<RespuestaVerificar>('/auth/2fa/verificar', { metodo: 'POST', cuerpo: { codigo } });
export const cambiarSede = (sedeId: string) =>
  api<Yo>('/auth/sede-activa', { metodo: 'POST', cuerpo: { sedeId } });
export const salir = () => api<undefined>('/auth/logout', { metodo: 'POST' });
export const cambiarContrasena = (actual: string, nueva: string) =>
  api<{ pasoPendiente: PasoPendiente | null }>('/auth/contrasena', {
    metodo: 'POST',
    cuerpo: { actual, nueva },
  });

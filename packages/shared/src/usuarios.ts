import { z } from 'zod';

import { IDIOMAS } from './localizacion.js';
import { PERMISOS } from './permisos.js';

/** Esquemas de la administración de usuarios y roles (`/usuarios`, `/roles`, `/permisos`, `/auth/contrasena`). */

export const ESTADOS_USUARIO = ['activo', 'bloqueado', 'baja'] as const;
export type EstadoUsuario = (typeof ESTADOS_USUARIO)[number];

/** Pasos que quedan antes de tener una sesión completa. */
export const PASOS_PENDIENTES = ['cambiar_contrasena', 'configurar_2fa', 'verificar_2fa'] as const;
export type PasoPendiente = (typeof PASOS_PENDIENTES)[number];

const texto = (max: number) => z.string().trim().min(1).max(max);

export const esquemaAsignacionRol = z.object({
  rolId: z.uuid(),
  /** null = todas las sedes del usuario. */
  sedeId: z.uuid().nullable(),
});
export type AsignacionRol = z.infer<typeof esquemaAsignacionRol>;

const esquemaRoles = z.array(esquemaAsignacionRol).max(20);

export const esquemaCrearUsuario = z.object({
  nombre: texto(100),
  apellidos: texto(150),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  idioma: z.enum(IDIOMAS),
  roles: esquemaRoles,
});
export type EntradaCrearUsuario = z.infer<typeof esquemaCrearUsuario>;

export const esquemaEditarUsuario = z
  .object({ nombre: texto(100), apellidos: texto(150), idioma: z.enum(IDIOMAS) })
  .partial()
  .refine((v) => Object.keys(v).length > 0);
export type EntradaEditarUsuario = z.infer<typeof esquemaEditarUsuario>;

export const esquemaAsignarRoles = z.object({ roles: esquemaRoles });

export const esquemaListarUsuarios = z.object({
  q: z.string().trim().max(100).optional(),
  estado: z.enum(ESTADOS_USUARIO).optional(),
  limite: z.coerce.number().int().min(1).max(200).default(50),
  cursor: z.string().max(100).optional(),
});
export type ConsultaUsuarios = z.infer<typeof esquemaListarUsuarios>;

export const esquemaCambiarContrasena = z.object({
  actual: z.string().min(1).max(1024),
  nueva: z.string().min(1).max(1024),
});

export interface RolAsignado {
  rolId: string;
  codigo: string;
  nombre: string;
  sedeId: string | null;
  /** Código de la sede; null = todas. */
  sedeCodigo: string | null;
}

export interface UsuarioAdmin {
  id: string;
  nombre: string;
  apellidos: string;
  email: string;
  idioma: (typeof IDIOMAS)[number];
  estado: EstadoUsuario;
  totpActivo: boolean;
  debeCambiarContrasena: boolean;
  ultimoAccesoEn: string | null;
  roles: RolAsignado[];
}

export interface PaginaUsuarios {
  datos: UsuarioAdmin[];
  siguienteCursor: string | null;
}

/** La contraseña temporal se devuelve una sola vez, en esta respuesta. */
export interface UsuarioConContrasenaTemporal {
  usuario: UsuarioAdmin;
  contrasenaTemporal: string;
}

const esquemaPermisos = z.array(z.enum(PERMISOS)).max(PERMISOS.length);

export const esquemaCrearRol = z.object({
  codigo: z
    .string()
    .trim()
    .min(2)
    .max(50)
    .regex(/^[a-z][a-z0-9_]*$/),
  nombre: texto(100),
  /** numeric(5,2) como string: nunca number. */
  descuentoMaxPct: z.string().regex(/^(100(\.0{1,2})?|\d{1,2}(\.\d{1,2})?)$/),
  inactividadMin: z.number().int().min(1).max(480),
  permisos: esquemaPermisos,
});
export type EntradaCrearRol = z.infer<typeof esquemaCrearRol>;

/** El código no cambia una vez creado. */
export const esquemaEditarRol = esquemaCrearRol
  .omit({ codigo: true })
  .partial()
  .refine((v) => Object.keys(v).length > 0);
export type EntradaEditarRol = z.infer<typeof esquemaEditarRol>;

export interface RolAdmin {
  id: string;
  codigo: string;
  nombre: string;
  descuentoMaxPct: string;
  inactividadMin: number;
  esSistema: boolean;
  permisos: string[];
}

export interface PermisoCatalogo {
  codigo: string;
  modulo: string;
  descripcion: string;
}

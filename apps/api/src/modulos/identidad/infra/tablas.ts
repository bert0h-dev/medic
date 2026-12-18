import { randomUUIDv7 } from 'node:crypto';

import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  customType,
  foreignKey,
  inet,
  integer,
  numeric,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

import { identidad } from '../../../plataforma/bd/esquema/index.js';
import { sede, tenant } from '../../organizacion/index.js';

// Columnas comunes (docs/arquitectura/02-modelo-de-datos.md §1).
// creado_por/actualizado_por sin FK a usuario: evita acoplar cada módulo a tablas internas de identidad.
const comunes = () => ({
  id: uuid().primaryKey().$defaultFn(randomUUIDv7),
  creadoEn: timestamp('creado_en', { withTimezone: true }).notNull().defaultNow(),
  creadoPor: uuid('creado_por'),
  actualizadoEn: timestamp('actualizado_en', { withTimezone: true }),
  actualizadoPor: uuid('actualizado_por'),
  version: integer().notNull().default(1),
  eliminadoEn: timestamp('eliminado_en', { withTimezone: true }),
});

const citext = customType<{ data: string }>({ dataType: () => 'citext' });
const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });

const tenantFk = () =>
  uuid('tenant_id')
    .notNull()
    .references(() => tenant.id);

// Catálogo global sembrado por migración; medic_app solo tiene SELECT (sin RLS).
export const permiso = identidad.table('permiso', {
  codigo: text().primaryKey(),
  modulo: text().notNull(),
  descripcion: text().notNull(),
});

// tenant_id null = rol de sistema (reemplaza a es_sistema).
export const rol = identidad.table(
  'rol',
  {
    ...comunes(),
    tenantId: uuid('tenant_id').references(() => tenant.id),
    codigo: text().notNull(),
    nombre: text().notNull(),
    descuentoMaxPct: numeric('descuento_max_pct', { precision: 5, scale: 2 })
      .notNull()
      .default('0'),
    inactividadMin: integer('inactividad_min').notNull().default(15),
  },
  (t) => [
    unique().on(t.tenantId, t.codigo).nullsNotDistinct(),
    check('rol_inactividad_min_check', sql`${t.inactividadMin} > 0`),
    unique().on(t.id, t.tenantId), // destino de la FK compuesta de rol_permiso
    check('rol_descuento_max_pct_check', sql`${t.descuentoMaxPct} between 0 and 100`),
  ],
);

// tenant_id repite el de su rol (null en roles de sistema) para que la RLS no requiera join.
export const rolPermiso = identidad.table(
  'rol_permiso',
  {
    tenantId: uuid('tenant_id').references(() => tenant.id),
    rolId: uuid('rol_id')
      .notNull()
      .references(() => rol.id, { onDelete: 'cascade' }),
    permisoCodigo: text('permiso_codigo')
      .notNull()
      .references(() => permiso.codigo),
  },
  (t) => [
    primaryKey({ columns: [t.rolId, t.permisoCodigo] }),
    // MATCH SIMPLE: filas de sistema (tenant_id null) no se verifican; una fila de tenant solo apunta a un rol del mismo tenant
    foreignKey({ columns: [t.rolId, t.tenantId], foreignColumns: [rol.id, rol.tenantId] }),
  ],
);

export const usuario = identidad.table(
  'usuario',
  {
    ...comunes(),
    tenantId: tenantFk(),
    email: citext().notNull(),
    nombre: text().notNull(),
    apellidos: text().notNull(),
    telefono: text(),
    passwordHash: text('password_hash'), // null = aún sin contraseña (no puede entrar)
    totpSecretoCifrado: bytea('totp_secreto_cifrado'),
    totpUltimoPaso: bigint('totp_ultimo_paso', { mode: 'number' }), // anti-replay
    totpActivo: boolean('totp_activo').notNull().default(false),
    codigosRecuperacionHash: text('codigos_recuperacion_hash').array(),
    idioma: text().notNull().default('es'),
    estado: text().notNull().default('activo'),
    intentosFallidos: integer('intentos_fallidos').notNull().default(0),
    bloqueadoHasta: timestamp('bloqueado_hasta', { withTimezone: true }),
    ultimoAccesoEn: timestamp('ultimo_acceso_en', { withTimezone: true }),
    pinFirmaHash: text('pin_firma_hash'),
    debeCambiarContrasena: boolean('debe_cambiar_contrasena').notNull().default(false), // contraseña temporal
  },
  (t) => [
    unique().on(t.tenantId, t.email),
    check('usuario_idioma_check', sql`${t.idioma} in ('es','en')`),
    check('usuario_estado_check', sql`${t.estado} in ('activo','bloqueado','baja')`),
  ],
);

export const sesion = identidad.table('sesion', {
  id: uuid().primaryKey().$defaultFn(randomUUIDv7),
  tenantId: tenantFk(),
  usuarioId: uuid('usuario_id')
    .notNull()
    .references(() => usuario.id),
  tokenHash: text('token_hash').notNull().unique(),
  creadaEn: timestamp('creada_en', { withTimezone: true }).notNull().defaultNow(),
  ultimaActividadEn: timestamp('ultima_actividad_en', { withTimezone: true })
    .notNull()
    .defaultNow(),
  expiraEn: timestamp('expira_en', { withTimezone: true }).notNull(),
  ip: inet(),
  userAgent: text('user_agent'),
  revocadaEn: timestamp('revocada_en', { withTimezone: true }),
  // null = 2FA pendiente
  segundoFactorEn: timestamp('segundo_factor_en', { withTimezone: true }),
  sedeActivaId: uuid('sede_activa_id').references(() => sede.id),
});

// acceso_emergencia queda pendiente: requiere pacientes.
export const usuarioRol = identidad.table(
  'usuario_rol',
  {
    id: uuid().primaryKey().$defaultFn(randomUUIDv7),
    tenantId: tenantFk(),
    usuarioId: uuid('usuario_id')
      .notNull()
      .references(() => usuario.id, { onDelete: 'cascade' }),
    rolId: uuid('rol_id')
      .notNull()
      .references(() => rol.id),
    sedeId: uuid('sede_id').references(() => sede.id), // null = todas sus sedes
    creadoEn: timestamp('creado_en', { withTimezone: true }).notNull().defaultNow(),
    creadoPor: uuid('creado_por'),
  },
  (t) => [unique().on(t.usuarioId, t.rolId, t.sedeId).nullsNotDistinct()],
);

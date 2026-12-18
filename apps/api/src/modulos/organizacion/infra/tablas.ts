import { randomUUIDv7 } from 'node:crypto';

import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  integer,
  jsonb,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

import { organizacion } from '../../../plataforma/bd/esquema/index.js';

// Columnas comunes (docs/arquitectura/02-modelo-de-datos.md §1). creado_por/actualizado_por: FK a usuario en 2.2.
const comunes = () => ({
  id: uuid().primaryKey().$defaultFn(randomUUIDv7),
  creadoEn: timestamp('creado_en', { withTimezone: true }).notNull().defaultNow(),
  creadoPor: uuid('creado_por'),
  actualizadoEn: timestamp('actualizado_en', { withTimezone: true }),
  actualizadoPor: uuid('actualizado_por'),
  version: integer().notNull().default(1),
  eliminadoEn: timestamp('eliminado_en', { withTimezone: true }),
});

export const tenant = organizacion.table(
  'tenant',
  {
    ...comunes(),
    nombre: text().notNull(),
    slug: text().notNull().unique(),
    estado: text().notNull().default('activo'),
    configuracion: jsonb().notNull().default({}),
  },
  (t) => [check('tenant_estado_check', sql`${t.estado} in ('activo','suspendido')`)],
);

export const sede = organizacion.table(
  'sede',
  {
    ...comunes(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    nombre: text().notNull(),
    codigo: text().notNull(),
    zonaHoraria: text('zona_horaria').notNull(),
    monedaBase: text('moneda_base').notNull(),
    direccion: jsonb(),
    clues: text(),
    telefono: text(),
    activa: boolean().notNull().default(true),
  },
  (t) => [
    unique().on(t.tenantId, t.codigo),
    check('sede_moneda_base_check', sql`${t.monedaBase} in ('MXN','USD')`),
  ],
);

export const area = organizacion.table(
  'area',
  {
    ...comunes(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id')
      .notNull()
      .references(() => sede.id),
    nombre: text().notNull(),
    tipo: text().notNull(),
    centroCostos: text('centro_costos'),
  },
  (t) => [
    unique().on(t.tenantId, t.sedeId, t.nombre),
    unique().on(t.id, t.sedeId), // destino de la FK compuesta de recurso
    check(
      'area_tipo_check',
      sql`${t.tipo} in ('consulta','laboratorio','imagen','farmacia','administracion')`,
    ),
  ],
);

export const recurso = organizacion.table(
  'recurso',
  {
    ...comunes(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id')
      .notNull()
      .references(() => sede.id),
    areaId: uuid('area_id').notNull(),
    tipo: text().notNull(),
    nombre: text().notNull(),
    activo: boolean().notNull().default(true),
  },
  (t) => [
    // el área debe ser de la misma sede que el recurso
    foreignKey({ columns: [t.areaId, t.sedeId], foreignColumns: [area.id, area.sedeId] }),
    unique().on(t.tenantId, t.sedeId, t.nombre),
    check('recurso_tipo_check', sql`${t.tipo} in ('consultorio','equipo','sala')`),
  ],
);

export const configuracionSede = organizacion.table(
  'configuracion_sede',
  {
    ...comunes(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id')
      .notNull()
      .references(() => sede.id),
    clave: text().notNull(),
    valor: jsonb().notNull(),
  },
  (t) => [unique().on(t.tenantId, t.sedeId, t.clave)],
);

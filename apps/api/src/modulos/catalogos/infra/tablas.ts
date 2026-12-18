import { randomUUIDv7 } from 'node:crypto';

import {
  CATEGORIAS_FISCALES,
  EMISORES_POR_DEFECTO,
  IMPUESTOS,
  MONEDAS,
  TIPOS_FACTOR,
  TIPOS_SERVICIO,
} from '@medic/shared';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  integer,
  numeric,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

import { catalogos } from '../../../plataforma/bd/esquema/index.js';
import { sede, tenant } from '../../organizacion/index.js';

// Mismas columnas comunes que organizacion (docs/arquitectura/02-modelo-de-datos.md §1).
const comunes = () => ({
  id: uuid().primaryKey().$defaultFn(randomUUIDv7),
  creadoEn: timestamp('creado_en', { withTimezone: true }).notNull().defaultNow(),
  creadoPor: uuid('creado_por'),
  actualizadoEn: timestamp('actualizado_en', { withTimezone: true }),
  actualizadoPor: uuid('actualizado_por'),
  version: integer().notNull().default(1),
  eliminadoEn: timestamp('eliminado_en', { withTimezone: true }),
});

const lista = (valores: readonly string[]) => sql.raw(valores.map((v) => `'${v}'`).join(','));

export const especialidad = catalogos.table(
  'especialidad',
  {
    ...comunes(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    codigo: text().notNull(),
    nombreEs: text('nombre_es').notNull(),
    nombreEn: text('nombre_en'),
    confidencialPorDefecto: boolean('confidencial_por_defecto').notNull().default(false),
  },
  (t) => [unique().on(t.tenantId, t.codigo)],
);

export const servicio = catalogos.table(
  'servicio',
  {
    ...comunes(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    codigo: text().notNull(),
    nombreEs: text('nombre_es').notNull(),
    nombreEn: text('nombre_en'),
    tipo: text().notNull(),
    especialidadId: uuid('especialidad_id').references(() => especialidad.id),
    areaTipo: text('area_tipo'),
    duracionMin: integer('duracion_min'),
    agendable: boolean().notNull().default(false),
    claveProdServSat: text('clave_prod_serv_sat'),
    claveUnidadSat: text('clave_unidad_sat'),
    objetoImpuesto: text('objeto_impuesto'),
    categoriaFiscal: text('categoria_fiscal').notNull().default('servicio_medico'),
    emisorPorDefecto: text('emisor_por_defecto').notNull().default('centro'),
    activo: boolean().notNull().default(true),
  },
  (t) => [
    unique().on(t.tenantId, t.codigo),
    check('servicio_tipo_check', sql`${t.tipo} in (${lista(TIPOS_SERVICIO)})`),
    check(
      'servicio_categoria_fiscal_check',
      sql`${t.categoriaFiscal} in (${lista(CATEGORIAS_FISCALES)})`,
    ),
    check('servicio_emisor_check', sql`${t.emisorPorDefecto} in (${lista(EMISORES_POR_DEFECTO)})`),
    check(
      'servicio_area_tipo_check',
      sql`${t.areaTipo} is null or ${t.areaTipo} in ('consulta','laboratorio','imagen','farmacia','administracion')`,
    ),
    check('servicio_duracion_check', sql`${t.duracionMin} is null or ${t.duracionMin} > 0`),
  ],
);

export const listaPrecio = catalogos.table(
  'lista_precio',
  {
    ...comunes(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    codigo: text().notNull(),
    nombre: text().notNull(),
    moneda: text().notNull(),
    esDefault: boolean('es_default').notNull().default(false),
    activa: boolean().notNull().default(true),
  },
  (t) => [
    unique().on(t.tenantId, t.codigo),
    check('lista_precio_moneda_check', sql`${t.moneda} in (${lista(MONEDAS)})`),
  ],
);

// Vigencia en días civiles, ambos extremos INCLUSIVOS; vigente_hasta null = abierta.
// El EXCLUDE de no traslape (SQL manual, migración 0015) usa daterange(desde, hasta, '[]').
export const precio = catalogos.table(
  'precio',
  {
    ...comunes(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    listaPrecioId: uuid('lista_precio_id')
      .notNull()
      .references(() => listaPrecio.id),
    servicioId: uuid('servicio_id')
      .notNull()
      .references(() => servicio.id),
    // shortcut: sin FK porque aún no existe medicos.medico; añadirla cuando exista esa tabla (fase de medicos).
    medicoId: uuid('medico_id'),
    sedeId: uuid('sede_id').references(() => sede.id),
    monto: numeric({ precision: 12, scale: 2 }).notNull(),
    vigenteDesde: date('vigente_desde', { mode: 'string' }).notNull(),
    vigenteHasta: date('vigente_hasta', { mode: 'string' }),
  },
  (t) => [
    check('precio_monto_check', sql`${t.monto} >= 0`),
    check(
      'precio_vigencia_check',
      sql`${t.vigenteHasta} is null or ${t.vigenteHasta} >= ${t.vigenteDesde}`,
    ),
  ],
);

// Exento => tasa null; Tasa => tasa fracción en [0, 1] (0.080000 = 8 %; el 0 % es Tasa, no Exento, como en el CFDI).
export const tasaImpuesto = catalogos.table(
  'tasa_impuesto',
  {
    ...comunes(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').references(() => sede.id),
    categoriaFiscal: text('categoria_fiscal').notNull(),
    impuesto: text().notNull().default('IVA'),
    tipoFactor: text('tipo_factor').notNull(),
    tasa: numeric({ precision: 7, scale: 6 }),
    vigenteDesde: date('vigente_desde', { mode: 'string' }).notNull(),
    vigenteHasta: date('vigente_hasta', { mode: 'string' }),
  },
  (t) => [
    check(
      'tasa_categoria_fiscal_check',
      sql`${t.categoriaFiscal} in (${lista(CATEGORIAS_FISCALES)})`,
    ),
    check('tasa_impuesto_check', sql`${t.impuesto} in (${lista(IMPUESTOS)})`),
    check('tasa_tipo_factor_check', sql`${t.tipoFactor} in (${lista(TIPOS_FACTOR)})`),
    check(
      'tasa_exento_check',
      sql`(${t.tipoFactor} = 'Exento' and ${t.tasa} is null) or (${t.tipoFactor} = 'Tasa' and ${t.tasa} is not null and ${t.tasa} between 0 and 1)`,
    ),
    check(
      'tasa_vigencia_check',
      sql`${t.vigenteHasta} is null or ${t.vigenteHasta} >= ${t.vigenteDesde}`,
    ),
  ],
);

import { randomUUIDv7 } from 'node:crypto';

import { sql } from 'drizzle-orm';
import {
  bigint,
  index,
  integer,
  jsonb,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

import { plataforma } from './esquemas.js';

// Contador de folios por tenant/sede/tipo/año (docs/arquitectura/02-modelo-de-datos.md).
export const folioSecuencia = plataforma.table(
  'folio_secuencia',
  {
    id: uuid().primaryKey().$defaultFn(randomUUIDv7),
    tenantId: uuid('tenant_id').notNull(),
    sedeId: uuid('sede_id'),
    tipo: text().notNull(),
    anio: integer(),
    ultimo: bigint({ mode: 'number' }).notNull().default(0),
  },
  (t) => [unique().on(t.tenantId, t.sedeId, t.tipo, t.anio).nullsNotDistinct()],
);

// Outbox transaccional (docs/arquitectura/01-modulos-y-eventos.md §4): al menos una vez.
export const outbox = plataforma.table(
  'outbox',
  {
    id: uuid().primaryKey(), // UUIDv7 generado por la app
    tenantId: uuid('tenant_id').notNull(),
    tipo: text().notNull(),
    version: integer().notNull().default(1),
    sedeId: uuid('sede_id'),
    actorId: uuid('actor_id'),
    datos: jsonb().notNull(),
    ocurridoEn: timestamp('ocurrido_en', { withTimezone: true }).notNull().defaultNow(),
    disponibleEn: timestamp('disponible_en', { withTimezone: true }).notNull().defaultNow(),
    intentos: integer().notNull().default(0),
    ultimoError: text('ultimo_error'),
    procesadoEn: timestamp('procesado_en', { withTimezone: true }),
    fallidoEn: timestamp('fallido_en', { withTimezone: true }),
  },
  (t) => [
    index('outbox_pendientes_idx')
      .on(t.tenantId, t.disponibleEn)
      .where(sql`${t.procesadoEn} is null and ${t.fallidoEn} is null`),
  ],
);

// Idempotencia por handler: un evento se consume una sola vez por handler.
export const outboxConsumo = plataforma.table(
  'outbox_consumo',
  {
    eventoId: uuid('evento_id').notNull(),
    handler: text().notNull(),
    tenantId: uuid('tenant_id').notNull(),
    procesadoEn: timestamp('procesado_en', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.eventoId, t.handler] })],
);

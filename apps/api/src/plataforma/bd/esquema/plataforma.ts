import { randomUUIDv7 } from 'node:crypto';

import { bigint, integer, text, unique, uuid } from 'drizzle-orm/pg-core';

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

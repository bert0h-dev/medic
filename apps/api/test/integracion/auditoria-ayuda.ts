import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import type pg from 'pg';

import { conTransaccion } from '../../src/plataforma/bd/transaccion.js';

/** Las pruebas borran sus tenants sintéticos; sus eventos de auditoría se borran como dueño de la BD. */
export const limpiarAuditoria = (dueno: pg.Pool, ...tenantIds: string[]): Promise<unknown[]> =>
  Promise.all(
    tenantIds.map((id) =>
      conTransaccion(drizzle(dueno), id, (tx) =>
        tx.execute(sql`delete from auditoria.evento where tenant_id = ${id}`),
      ),
    ),
  );

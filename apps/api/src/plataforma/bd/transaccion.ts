import { sql } from 'drizzle-orm';
import { type NodePgDatabase } from 'drizzle-orm/node-postgres';

export type BaseDatosDrizzle = NodePgDatabase<Record<string, unknown>>;
export type Tx = Parameters<Parameters<BaseDatosDrizzle['transaction']>[0]>[0];

/**
 * Abre una transacción y fija `app.tenant_id` local a ella (ADR-002): sin estado de sesión,
 * compatible con el pooler de Neon. Sin tenantId no se fija nada y la RLS no devuelve filas.
 */
export const conTransaccion = <T>(
  db: BaseDatosDrizzle,
  tenantId: string | undefined,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> =>
  db.transaction(async (tx) => {
    if (tenantId) await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`);
    return fn(tx);
  });

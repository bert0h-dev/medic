import { eq, sql } from 'drizzle-orm';
import { type AnyPgColumn, type PgTable } from 'drizzle-orm/pg-core';

import { type Tx } from '../../../plataforma/bd/transaccion.js';
import { ErrorNegocio } from '../../../plataforma/errores/error-negocio.js';
import { type AuditoriaService } from '../../auditoria/index.js';

type TablaAdmin = PgTable & {
  id: AnyPgColumn;
  version: AnyPgColumn;
  actualizadoEn: AnyPgColumn;
  actualizadoPor: AnyPgColumn;
};

/** Primera fila de un INSERT/UPDATE ... RETURNING. */
export function primera<T>(filas: T[]): T {
  const [f] = filas;
  if (!f) throw new Error('La operación no devolvió fila');
  return f;
}

/** Violaciones de BD esperables -> errores de negocio (nunca 500): choque/unique 409; FK/CHECK 400. */
export async function traducirErrorPg<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    const code = (e as { cause?: { code?: string } }).cause?.code;
    if (code === '23P01') throw new ErrorNegocio('VIGENCIA_TRASLAPADA', 409); // único EXCLUDE: vigencias
    if (code === '23505') throw new ErrorNegocio('CONFLICTO', 409);
    if (code === '23503' || code === '23514') throw new ErrorNegocio('VALIDACION', 400);
    throw e;
  }
}

/** Bloqueo de aviso hasta el fin de la transacción: serializa operaciones "una sola por tenant". */
export const bloquear = (tx: Tx, clave: string) =>
  tx.execute(sql`select pg_advisory_xact_lock(hashtext(${clave}))`);

/**
 * UPDATE de configuración con su evento de auditoría (antes/despues solo con lo que cambió).
 * 404 si la fila no existe (o es de otro tenant: la RLS la oculta). Devuelve la fila nueva.
 */
export async function actualizarAuditado(
  tx: Tx,
  auditoria: AuditoriaService,
  usuarioId: string | undefined,
  tabla: TablaAdmin,
  entidad: string,
  id: string,
  cambios: Record<string, unknown>,
  accion = 'actualizar',
): Promise<Record<string, unknown>> {
  const [antes] = (await tx.select().from(tabla).where(eq(tabla.id, id))) as Record<
    string,
    unknown
  >[];
  if (!antes) throw new ErrorNegocio('NO_ENCONTRADO', 404);
  const [despues] = (await tx
    .update(tabla)
    .set({
      ...cambios,
      actualizadoEn: new Date(),
      actualizadoPor: usuarioId ?? null,
      version: sql`${tabla.version} + 1`,
    })
    .where(eq(tabla.id, id))
    .returning()) as Record<string, unknown>[];
  const previo = Object.fromEntries(Object.keys(cambios).map((k) => [k, antes[k]]));
  await auditoria.registrar(tx, {
    accion,
    entidad,
    entidadId: id,
    antes: previo,
    despues: cambios,
  });
  return primera(despues ? [despues] : []);
}

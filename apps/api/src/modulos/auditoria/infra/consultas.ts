// SQL del sellado y la verificación. Sin imports relativos en ejecución: lo usa también el script
// `db/auditoria-verificar.ts`, que corre con Node directo (no resuelve `.js` -> `.ts`).
import { type SQL, sql } from 'drizzle-orm';

import type { Tx } from '../../../plataforma/bd/transaccion.ts';

/** Fila lista para el hash: solo columnas de negocio; la fecha en ISO UTC con milisegundos. */
const COLUMNAS = sql`id, tenant_id as "tenantId",
  to_char(ocurrido_en at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "ocurridoEn",
  usuario_id as "usuarioId", roles, sede_id as "sedeId", host(ip) as ip, user_agent as "userAgent",
  sesion_id as "sesionId", accion, entidad, entidad_id as "entidadId", paciente_id as "pacienteId",
  antes, despues, motivo`;

export type FilaEvento = Record<string, unknown> & { id: string };

const filas = async <T>(tx: Tx, consulta: SQL): Promise<T[]> =>
  (await tx.execute(consulta)).rows as T[];

export async function ultimoSellado(
  tx: Tx,
  tenantId: string,
): Promise<{ secuencia: number; hash: string } | null> {
  // alias distinto: ORDER BY con el nombre de la columna de salida ordenaría el texto, no el número
  const [f] = await filas<{ sec: string; hash: string }>(
    tx,
    sql`select secuencia::text as sec, hash from auditoria.evento
        where tenant_id = ${tenantId} and secuencia is not null
        order by secuencia desc limit 1`,
  );
  return f ? { secuencia: Number(f.sec), hash: f.hash } : null;
}

/** Pendientes en orden de id (UUIDv7); `oc` es la fecha con precisión completa, para ubicar la fila. */
export const leerPendientes = (tx: Tx, tenantId: string, limite: number) =>
  filas<FilaEvento & { oc: string }>(
    tx,
    sql`select ${COLUMNAS}, ocurrido_en::text as oc from auditoria.evento
        where tenant_id = ${tenantId} and hash is null
        order by id limit ${limite} for update`,
  );

export interface Sello {
  id: string;
  oc: string;
  secuencia: number;
  hashPrevio: string;
  hash: string;
}

export async function guardarSellos(tx: Tx, tenantId: string, sellos: Sello[]): Promise<void> {
  await tx.execute(
    sql`update auditoria.evento e
        set secuencia = v.secuencia, hash_previo = v.hash_previo, hash = v.hash, sellado_en = now()
        from jsonb_to_recordset(${JSON.stringify(
          sellos.map((s) => ({
            id: s.id,
            oc: s.oc,
            secuencia: s.secuencia,
            hash_previo: s.hashPrevio,
            hash: s.hash,
          })),
        )}::jsonb) as v(id uuid, oc timestamptz, secuencia bigint, hash_previo text, hash text)
        where e.tenant_id = ${tenantId} and e.id = v.id and e.ocurrido_en = v.oc`,
  );
}

/** Página de eventos sellados con secuencia > `desde`, en orden. */
export async function leerSellados(tx: Tx, tenantId: string, desde: number, limite: number) {
  const r = await filas<FilaEvento & { sec: string; hashPrevio: string; hash: string }>(
    tx,
    sql`select ${COLUMNAS}, secuencia::text as sec, hash_previo as "hashPrevio", hash from auditoria.evento
        where tenant_id = ${tenantId} and secuencia > ${desde}
        order by auditoria.evento.secuencia limit ${limite}`,
  );
  return r.map(({ sec, hashPrevio, hash, ...evento }) => ({
    secuencia: Number(sec),
    hashPrevio,
    hash,
    evento,
  }));
}

/** Ids de todos los tenants (política `listar_para_worker`, solo lectura y solo en esta transacción). */
export async function listarTenants(tx: Tx): Promise<string[]> {
  await tx.execute(sql`select set_config('app.listar_tenants', 'on', true)`);
  return (await filas<{ id: string }>(tx, sql`select id from organizacion.tenant order by id`)).map(
    (f) => f.id,
  );
}

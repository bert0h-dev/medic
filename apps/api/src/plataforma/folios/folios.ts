import { sql } from 'drizzle-orm';

import { folioSecuencia } from '../bd/esquema/index.js';
import type { Tx } from '../bd/transaccion.js';

/**
 * Siguiente número de la serie. Sin huecos: el contador se incrementa dentro de la transacción
 * del documento (un rollback lo revierte) y la fila queda bloqueada hasta el commit.
 */
export async function siguienteFolio(
  tx: Tx,
  clave: { tipo: string; sedeId?: string; anio?: number },
): Promise<number> {
  const [fila] = await tx
    .insert(folioSecuencia)
    .values({
      tenantId: sql`nullif(current_setting('app.tenant_id', true), '')::uuid`,
      sedeId: clave.sedeId ?? null,
      tipo: clave.tipo,
      anio: clave.anio ?? null,
      ultimo: 1,
    })
    .onConflictDoUpdate({
      target: [
        folioSecuencia.tenantId,
        folioSecuencia.sedeId,
        folioSecuencia.tipo,
        folioSecuencia.anio,
      ],
      set: { ultimo: sql`${folioSecuencia.ultimo} + 1` },
    })
    .returning({ ultimo: folioSecuencia.ultimo });
  if (!fila) throw new Error('folio_secuencia no devolvió fila');
  return fila.ultimo;
}

/** `EXP-000123`, `CIT-RS-2026-000045`; más de 6 dígitos no se trunca. */
export function formatearFolio(f: {
  prefijo: string;
  sede?: string;
  anio?: number;
  numero: number;
}): string {
  return [f.prefijo, f.sede, f.anio, String(f.numero).padStart(6, '0')]
    .filter((p) => p !== undefined)
    .join('-');
}

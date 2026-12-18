// Verifica la cadena de hashes de la bitácora (03 §6). No imprime datos de eventos, solo el resultado.
// Uso: pnpm --filter @medic/api auditoria:verificar [slugDelTenant]   (sin slug: todos los tenants)
// Corre con DATABASE_URL (medic_app, sujeto a RLS). Sale con código 1 si alguna cadena no es íntegra.
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { z } from 'zod';

import { verificarCadena } from '../src/modulos/auditoria/dominio/cadena.ts';
import { leerSellados, listarTenants } from '../src/modulos/auditoria/infra/consultas.ts';
import { conTransaccion } from '../src/plataforma/bd/transaccion.ts';

const { DATABASE_URL } = z
  .object({ DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//) })
  .parse(process.env);
const slug = process.argv[2];

const pool = new Pool({ connectionString: DATABASE_URL, max: 1 });
const db = drizzle(pool);

try {
  // Resolución previa al tenant (ADR-011): por slug, o todos con la política del worker
  const tenants = await conTransaccion(db, undefined, async (tx) => {
    if (!slug) return listarTenants(tx);
    await tx.execute(sql`select set_config('app.tenant_slug', ${slug}, true)`);
    const r = await tx.execute(sql`select id from organizacion.tenant where slug = ${slug}`);
    return (r.rows as { id: string }[]).map((f) => f.id);
  });
  if (tenants.length === 0) {
    console.error(slug ? `No existe el tenant "${slug}".` : 'No hay tenants.');
    process.exitCode = 1;
  }
  for (const id of tenants) {
    const r = await conTransaccion(db, id, (tx) =>
      verificarCadena((desde, limite) => leerSellados(tx, id, desde, limite)),
    );
    console.log(
      r.ok
        ? `tenant ${id}: cadena íntegra (${String(r.eventos)} eventos)`
        : `tenant ${id}: CADENA ROTA en la secuencia ${String(r.secuencia)} (${r.motivo})`,
    );
    if (!r.ok) process.exitCode = 1;
  }
} finally {
  await pool.end();
}

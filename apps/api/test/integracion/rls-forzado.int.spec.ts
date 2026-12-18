import { randomUUID } from 'node:crypto';

import pg from 'pg';
import { afterAll, describe, expect, it } from 'vitest';

// ADR-002 punto 6: toda tabla con tenant_id debe tener RLS habilitado y forzado.
const url = process.env['DATABASE_URL_MIGRACIONES'];
if (!url) console.warn('Prueba de RLS forzado omitida: falta DATABASE_URL_MIGRACIONES');

const SIN_RLS_FORZADO = `
  select n.nspname || '.' || c.relname as tabla
  from pg_attribute a
  join pg_class c on c.oid = a.attrelid
  join pg_namespace n on n.oid = c.relnamespace
  where a.attname = 'tenant_id' and not a.attisdropped
    and c.relkind in ('r', 'p')
    and n.nspname not in ('pg_catalog', 'information_schema')
    and not (c.relrowsecurity and c.relforcerowsecurity)
  order by 1`;

describe.skipIf(!url)('RLS forzado en tablas con tenant_id', () => {
  const pool = new pg.Pool({ connectionString: url, max: 1 });
  const esquema = `prueba_sin_rls_${randomUUID().replaceAll('-', '').slice(0, 10)}`;

  afterAll(async () => {
    try {
      await pool.query(`drop schema if exists ${esquema} cascade`);
    } finally {
      await pool.end();
    }
  });

  it('ninguna tabla con tenant_id queda sin RLS habilitado y forzado', async () => {
    const { rows } = await pool.query<{ tabla: string }>(SIN_RLS_FORZADO);
    expect(rows.map((f) => f.tabla)).toEqual([]);
  });

  // Autoverificación: la consulta debe detectar una tabla sin FORCE.
  it('detecta una tabla con RLS habilitado pero no forzado', async () => {
    await pool.query(`create schema ${esquema}`);
    await pool.query(`create table ${esquema}.t (tenant_id uuid not null)`);
    await pool.query(`alter table ${esquema}.t enable row level security`);
    const { rows } = await pool.query<{ tabla: string }>(SIN_RLS_FORZADO);
    expect(rows.map((f) => f.tabla)).toContain(`${esquema}.t`);
  });
});

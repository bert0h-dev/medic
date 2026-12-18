import { randomUUID } from 'node:crypto';

import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { conTransaccion } from '../../src/plataforma/bd/transaccion.js';

const urlApp = process.env['DATABASE_URL'];
const urlDueno = process.env['DATABASE_URL_MIGRACIONES'];
const hay = Boolean(urlApp && urlDueno);
if (!hay) console.warn('Integración RLS omitida: faltan DATABASE_URL y/o DATABASE_URL_MIGRACIONES');

const esquema = `prueba_rls_${randomUUID().replaceAll('-', '').slice(0, 10)}`;
const tenantA = randomUUID();
const tenantB = randomUUID();
const expresion = `tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid`;

const sinPooler = (url: string): string => {
  const u = new URL(url);
  u.hostname = u.hostname.replace('-pooler', '');
  return u.toString();
};

describe.skipIf(!hay)('RLS con app.tenant_id', () => {
  const pools: pg.Pool[] = [];
  const nuevoPool = (url: string, max = 4): pg.Pool => {
    const pool = new pg.Pool({ connectionString: url, max });
    pools.push(pool);
    return pool;
  };

  beforeAll(async () => {
    const dueno = drizzle(nuevoPool(urlDueno!, 1));
    await dueno.execute(sql.raw(`create schema ${esquema}`));
    await dueno.execute(sql.raw(`grant usage on schema ${esquema} to medic_app`));
    await dueno.execute(
      sql.raw(
        `create table ${esquema}.nota (id uuid primary key default gen_random_uuid(), tenant_id uuid not null, texto text not null)`,
      ),
    );
    await dueno.execute(sql.raw(`grant select, insert on ${esquema}.nota to medic_app`));
    await dueno.execute(sql.raw(`alter table ${esquema}.nota enable row level security`));
    await dueno.execute(sql.raw(`alter table ${esquema}.nota force row level security`));
    await dueno.execute(
      sql.raw(
        `create policy aislamiento on ${esquema}.nota using (${expresion}) with check (${expresion})`,
      ),
    );
    // Se inserta con el tenant fijado: FORCE aplica también al dueño.
    for (const [tenant, texto] of [
      [tenantA, 'a1'],
      [tenantA, 'a2'],
      [tenantB, 'b1'],
    ] as const) {
      await conTransaccion(dueno, tenant, (tx) =>
        tx.execute(
          sql.raw(
            `insert into ${esquema}.nota (tenant_id, texto) values ('${tenant}', '${texto}')`,
          ),
        ),
      );
    }
  });

  afterAll(async () => {
    try {
      const limpio = new pg.Pool({ connectionString: urlDueno!, max: 1 });
      pools.push(limpio);
      await limpio.query(`drop schema if exists ${esquema} cascade`);
    } finally {
      await Promise.allSettled(pools.map((p) => p.end()));
    }
  });

  describe.each([
    ['pooler', () => urlApp!],
    ['directo', () => sinPooler(urlApp!)],
  ])('medic_app por %s', (_nombre, url) => {
    const leer = (db: ReturnType<typeof drizzle>, tenant: string | undefined) =>
      conTransaccion(db, tenant, async (tx) => {
        const r = await tx.execute(sql.raw(`select texto from ${esquema}.nota order by texto`));
        return r.rows.map((f) => f['texto']);
      });

    it('sin tenant no ve filas', async () => {
      expect(await leer(drizzle(nuevoPool(url())), undefined)).toEqual([]);
    });

    it('cada tenant ve solo las suyas', async () => {
      const db = drizzle(nuevoPool(url()));
      expect(await leer(db, tenantA)).toEqual(['a1', 'a2']);
      expect(await leer(db, tenantB)).toEqual(['b1']);
    });

    it('no puede insertar filas de otro tenant (WITH CHECK)', async () => {
      const db = drizzle(nuevoPool(url()));
      await expect(
        conTransaccion(db, tenantA, (tx) =>
          tx.execute(
            sql.raw(`insert into ${esquema}.nota (tenant_id, texto) values ('${tenantB}', 'x')`),
          ),
        ),
      ).rejects.toSatisfy(
        // drizzle envuelve el error de pg en `cause`
        (e: { cause?: { code?: string } }) => e.cause?.code === '42501',
      );
    });

    it('conexión reutilizada no conserva el tenant', async () => {
      const pool = nuevoPool(url(), 1);
      const db = drizzle(pool);
      expect(await leer(db, tenantA)).toEqual(['a1', 'a2']);
      expect(await leer(db, undefined)).toEqual([]);
      const r = await pool.query<{ v: string | null }>(
        `select current_setting('app.tenant_id', true) as v`,
      );
      expect([null, '']).toContain(r.rows[0]?.v);
    });
  });
});

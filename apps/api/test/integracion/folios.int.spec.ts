import { randomUUID } from 'node:crypto';

import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { afterAll, describe, expect, it } from 'vitest';

import { folioSecuencia } from '../../src/plataforma/bd/esquema/index.js';
import { siguienteFolio } from '../../src/plataforma/folios/folios.js';
import { conTransaccion } from '../../src/plataforma/bd/transaccion.js';

const urlApp = process.env['DATABASE_URL'];
const urlDueno = process.env['DATABASE_URL_MIGRACIONES'];
const hay = Boolean(urlApp && urlDueno);
if (!hay)
  console.warn('Integración folios omitida: faltan DATABASE_URL y/o DATABASE_URL_MIGRACIONES');

describe.skipIf(!hay)('folios', () => {
  const pools: pg.Pool[] = [];
  const tenants: string[] = [];
  const pool = new pg.Pool({ connectionString: urlApp, max: 4 });
  pools.push(pool);
  const db = drizzle(pool);
  const nuevoTenant = (): string => {
    const t = randomUUID();
    tenants.push(t);
    return t;
  };
  const folio = (t: string | undefined, clave: Parameters<typeof siguienteFolio>[1]) =>
    conTransaccion(db, t, (tx) => siguienteFolio(tx, clave));

  afterAll(async () => {
    try {
      // FORCE RLS aplica también al dueño: se borra con el tenant fijado.
      const dueno = new pg.Pool({ connectionString: urlDueno!, max: 1 });
      pools.push(dueno);
      for (const t of tenants) {
        await conTransaccion(drizzle(dueno), t, (tx) =>
          tx.delete(folioSecuencia).where(eq(folioSecuencia.tenantId, t)),
        );
      }
    } finally {
      await Promise.allSettled(pools.map((p) => p.end()));
    }
  });

  it('da 1, 2, 3 seguidos', async () => {
    const t = nuevoTenant();
    expect([
      await folio(t, { tipo: 'EXP' }),
      await folio(t, { tipo: 'EXP' }),
      await folio(t, { tipo: 'EXP' }),
    ]).toEqual([1, 2, 3]);
  });

  it('separa series por sede, tipo y año (ausentes = serie propia)', async () => {
    const t = nuevoTenant();
    const sede = randomUUID();
    expect(await folio(t, { tipo: 'CIT', sedeId: sede, anio: 2026 })).toBe(1);
    expect(await folio(t, { tipo: 'CIT', sedeId: sede, anio: 2026 })).toBe(2);
    expect(await folio(t, { tipo: 'CIT', sedeId: sede, anio: 2027 })).toBe(1);
    expect(await folio(t, { tipo: 'CIT', sedeId: randomUUID(), anio: 2026 })).toBe(1);
    expect(await folio(t, { tipo: 'OTRO', sedeId: sede, anio: 2026 })).toBe(1);
    expect(await folio(t, { tipo: 'CIT' })).toBe(1);
    expect(await folio(t, { tipo: 'CIT' })).toBe(2);
  });

  it('un rollback no consume número', async () => {
    const t = nuevoTenant();
    expect(await folio(t, { tipo: 'EXP' })).toBe(1);
    await expect(
      conTransaccion(db, t, async (tx) => {
        await siguienteFolio(tx, { tipo: 'EXP' });
        throw new Error('falla');
      }),
    ).rejects.toThrow('falla');
    expect(await folio(t, { tipo: 'EXP' })).toBe(2);
  });

  it('transacciones concurrentes obtienen números distintos y consecutivos', async () => {
    const t = nuevoTenant();
    await folio(t, { tipo: 'EXP' });
    const r = await Promise.all([folio(t, { tipo: 'EXP' }), folio(t, { tipo: 'EXP' })]);
    expect(r.sort()).toEqual([2, 3]);
  });

  it('sin tenant rechaza', async () => {
    await expect(folio(undefined, { tipo: 'EXP' })).rejects.toThrow();
  });

  it('un tenant no afecta el contador de otro', async () => {
    const a = nuevoTenant();
    const b = nuevoTenant();
    await folio(a, { tipo: 'EXP' });
    await folio(a, { tipo: 'EXP' });
    expect(await folio(b, { tipo: 'EXP' })).toBe(1);
    expect(await folio(a, { tipo: 'EXP' })).toBe(3);
  });
});

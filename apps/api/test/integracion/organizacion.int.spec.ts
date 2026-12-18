import { randomUUID } from 'node:crypto';

import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { area, recurso, sede, tenant } from '../../src/modulos/organizacion/infra/tablas.js';
import { conTransaccion } from '../../src/plataforma/bd/transaccion.js';

const urlApp = process.env['DATABASE_URL'];
const urlDueno = process.env['DATABASE_URL_MIGRACIONES'];
const hay = Boolean(urlApp && urlDueno);
if (!hay)
  console.warn(
    'Integración organizacion omitida: faltan DATABASE_URL y/o DATABASE_URL_MIGRACIONES',
  );

describe.skipIf(!hay)('organizacion', () => {
  const pools: pg.Pool[] = [];
  const pool = (url: string) => {
    const p = new pg.Pool({ connectionString: url, max: 2 });
    pools.push(p);
    return drizzle(p);
  };
  const app = pool(urlApp!);
  const dueno = pool(urlDueno!);
  const A = randomUUID();
  const B = randomUUID();
  const sedeA1 = randomUUID();
  const sedeA2 = randomUUID();
  const areaA1 = randomUUID();
  const sedeB = randomUUID();

  const crear = async (t: string, sedes: string[]) => {
    await conTransaccion(dueno, t, async (tx) => {
      await tx.insert(tenant).values({ id: t, nombre: `T ${t}`, slug: t });
      for (const [i, id] of sedes.entries())
        await tx.insert(sede).values({
          id,
          tenantId: t,
          nombre: `S${i}`,
          codigo: `C${i}`,
          zonaHoraria: 'America/Tijuana',
          monedaBase: 'MXN',
        });
    });
  };

  beforeAll(async () => {
    await crear(A, [sedeA1, sedeA2]);
    await crear(B, [sedeB]);
    await conTransaccion(dueno, A, (tx) =>
      tx
        .insert(area)
        .values({ id: areaA1, tenantId: A, sedeId: sedeA1, nombre: 'Consulta', tipo: 'consulta' }),
    );
  });

  afterAll(async () => {
    try {
      // Orden inverso por FKs; FORCE RLS aplica al dueño, así que se fija cada tenant.
      for (const t of [A, B]) {
        await conTransaccion(dueno, t, async (tx) => {
          await tx.delete(recurso).where(eq(recurso.tenantId, t));
          await tx.delete(area).where(eq(area.tenantId, t));
          await tx.delete(sede).where(eq(sede.tenantId, t));
          await tx.delete(tenant).where(eq(tenant.id, t));
        });
      }
    } finally {
      await Promise.allSettled(pools.map((p) => p.end()));
    }
  });

  it('sin tenant no se ve ninguna fila', async () => {
    expect(await conTransaccion(app, undefined, (tx) => tx.select().from(tenant))).toHaveLength(0);
    expect(await conTransaccion(app, undefined, (tx) => tx.select().from(sede))).toHaveLength(0);
  });

  it('un tenant solo ve lo suyo', async () => {
    const t = await conTransaccion(app, A, (tx) => tx.select().from(tenant));
    expect(t.map((f) => f.id)).toEqual([A]);
    const s = await conTransaccion(app, A, (tx) => tx.select().from(sede));
    expect(s.map((f) => f.id).sort()).toEqual([sedeA1, sedeA2].sort());
  });

  it('un recurso con área de otra sede viola la FK compuesta', async () => {
    await expect(
      conTransaccion(app, A, (tx) =>
        tx.insert(recurso).values({
          tenantId: A,
          sedeId: sedeA2,
          areaId: areaA1,
          tipo: 'consultorio',
          nombre: 'X',
        }),
      ),
    ).rejects.toMatchObject({ cause: { code: '23503' } });
  });

  it('el CHECK de tipo rechaza valores inválidos', async () => {
    await expect(
      conTransaccion(app, A, (tx) =>
        tx.insert(area).values({ tenantId: A, sedeId: sedeA1, nombre: 'Z', tipo: 'otro' }),
      ),
    ).rejects.toMatchObject({ cause: { code: '23514' } });
  });
});

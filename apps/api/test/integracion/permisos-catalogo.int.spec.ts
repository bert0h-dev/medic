import { PERMISOS } from '@medic/shared';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { afterAll, describe, expect, it } from 'vitest';

import { permiso } from '../../src/modulos/identidad/infra/tablas.js';
import { conTransaccion } from '../../src/plataforma/bd/transaccion.js';

const url = process.env['DATABASE_URL'];

describe.skipIf(!url)('catálogo de permisos', () => {
  const pool = new pg.Pool({ connectionString: url, max: 1 });
  afterAll(() => pool.end());

  it('PERMISOS de @medic/shared coincide exactamente con identidad.permiso', async () => {
    const filas = await conTransaccion(drizzle(pool), undefined, (tx) =>
      tx.select({ codigo: permiso.codigo }).from(permiso),
    );
    expect(filas.map((f) => f.codigo).sort()).toEqual([...PERMISOS].sort());
  });
});

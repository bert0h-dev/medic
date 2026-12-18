import { randomUUID } from 'node:crypto';

import { and, count, eq, isNull } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { permiso, rol, rolPermiso, usuario } from '../../src/modulos/identidad/infra/tablas.js';
import { tenant } from '../../src/modulos/organizacion/infra/tablas.js';
import { conTransaccion } from '../../src/plataforma/bd/transaccion.js';

const urlApp = process.env['DATABASE_URL'];
const urlDueno = process.env['DATABASE_URL_MIGRACIONES'];
const hay = Boolean(urlApp && urlDueno);
if (!hay)
  console.warn('Integración identidad omitida: faltan DATABASE_URL y/o DATABASE_URL_MIGRACIONES');

describe.skipIf(!hay)('identidad', () => {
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
  const rolA = randomUUID();

  beforeAll(async () => {
    for (const t of [A, B])
      await conTransaccion(dueno, t, (tx) =>
        tx.insert(tenant).values({ id: t, nombre: `T ${t}`, slug: t }),
      );
  });

  afterAll(async () => {
    try {
      // Orden inverso por FKs; FORCE RLS aplica al dueño, así que se fija cada tenant.
      for (const t of [A, B]) {
        await conTransaccion(dueno, t, async (tx) => {
          await tx.delete(rolPermiso).where(eq(rolPermiso.tenantId, t));
          await tx.delete(usuario).where(eq(usuario.tenantId, t));
          await tx.delete(rol).where(eq(rol.tenantId, t));
          await tx.delete(tenant).where(eq(tenant.id, t));
        });
      }
    } finally {
      await Promise.allSettled(pools.map((p) => p.end()));
    }
  });

  it('permiso tiene 73 filas; medic_app lee pero no escribe', async () => {
    const [n] = await conTransaccion(app, undefined, (tx) =>
      tx.select({ n: count() }).from(permiso),
    );
    expect(n?.n).toBe(73);
    await expect(
      conTransaccion(app, A, (tx) =>
        tx.insert(permiso).values({ codigo: 'x.y.z', modulo: 'x', descripcion: 'x' }),
      ),
    ).rejects.toMatchObject({ cause: { code: '42501' } });
  });

  it('el tenant ve los 9 roles de sistema y crea los suyos', async () => {
    const sistema = (t: string | undefined) =>
      conTransaccion(app, t, (tx) => tx.select().from(rol).where(isNull(rol.tenantId)));
    expect(await sistema(A)).toHaveLength(9);
    expect(await sistema(undefined)).toHaveLength(9);

    await conTransaccion(app, A, (tx) =>
      tx.insert(rol).values({ id: rolA, tenantId: A, codigo: 'propio', nombre: 'Propio' }),
    );
    const ve = (t: string | undefined) =>
      conTransaccion(app, t, (tx) => tx.select().from(rol).where(eq(rol.id, rolA)));
    expect(await ve(A)).toHaveLength(1);
    expect(await ve(B)).toHaveLength(0);
    expect(await ve(undefined)).toHaveLength(0);
  });

  it('no se puede crear, editar ni borrar un rol de sistema', async () => {
    await expect(
      conTransaccion(app, A, (tx) =>
        tx.insert(rol).values({ tenantId: null, codigo: 'falso', nombre: 'Falso' }),
      ),
    ).rejects.toMatchObject({ cause: { code: '42501' } });
    const sis = and(isNull(rol.tenantId), eq(rol.codigo, 'medico'));
    const upd = await conTransaccion(app, A, (tx) =>
      tx.update(rol).set({ nombre: 'Hack' }).where(sis).returning({ id: rol.id }),
    );
    expect(upd).toHaveLength(0);
    const del = await conTransaccion(app, A, (tx) =>
      tx.delete(rol).where(sis).returning({ id: rol.id }),
    );
    expect(del).toHaveLength(0);
  });

  it('rol_permiso: un tenant no puede colgar permisos de un rol de sistema', async () => {
    const [sis] = await conTransaccion(app, A, (tx) =>
      tx
        .select()
        .from(rol)
        .where(and(isNull(rol.tenantId), eq(rol.codigo, 'medico'))),
    );
    const nuevo = (rolId: string) =>
      conTransaccion(app, A, (tx) =>
        tx.insert(rolPermiso).values({ tenantId: A, rolId, permisoCodigo: 'caja.pago.cancelar' }),
      );
    await expect(nuevo(sis!.id)).rejects.toMatchObject({ cause: { code: '23503' } });
    await nuevo(rolA);
  });

  it('el email de usuario es único por tenant sin distinguir mayúsculas', async () => {
    const nuevo = (t: string, email: string) =>
      conTransaccion(app, t, (tx) =>
        tx.insert(usuario).values({ tenantId: t, email, nombre: 'N', apellidos: 'A' }),
      );
    await nuevo(A, 'a@x.com');
    await expect(nuevo(A, 'A@X.com')).rejects.toMatchObject({ cause: { code: '23505' } });
    await nuevo(B, 'A@X.com');
    const deB = await conTransaccion(app, B, (tx) => tx.select().from(usuario));
    expect(deB).toHaveLength(1);
    expect(deB[0]?.tenantId).toBe(B);
  });
});

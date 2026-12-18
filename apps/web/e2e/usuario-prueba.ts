import { randomUUID } from 'node:crypto';

import { hash } from '@node-rs/argon2';
import pg from 'pg';

/** UUID fijo del tenant cmp (apps/api/db/semillas/cmp.ts): bajo RLS no se busca por slug. */
const TENANT_ID = '0198a000-0000-7000-8000-000000000c3d';
export const CONTRASENA = 'Contrasena-E2E-12345';

/** Crea (como dueño de la BD) un administrador sin sede en el tenant cmp, sin 2FA. */
export async function crearUsuarioPrueba() {
  const url = process.env['DATABASE_URL_MIGRACIONES'];
  if (!url) throw new Error('Falta DATABASE_URL_MIGRACIONES (.env de la raíz)');
  const pool = new pg.Pool({ connectionString: url, max: 1 });
  const id = randomUUID();
  const email = `e2e-${id.slice(0, 8)}@prueba.local`;
  const passwordHash = await hash(CONTRASENA, { memoryCost: 65_536, timeCost: 3, parallelism: 1 });

  const enTenant = async <T>(f: (c: pg.PoolClient) => Promise<T>) => {
    const c = await pool.connect();
    try {
      await c.query('begin');
      await c.query(`select set_config('app.tenant_id', $1, true)`, [TENANT_ID]);
      const r = await f(c);
      await c.query('commit');
      return r;
    } catch (e) {
      await c.query('rollback');
      throw e;
    } finally {
      c.release();
    }
  };

  await enTenant(async (c) => {
    await c.query(
      `insert into identidad.usuario (id, tenant_id, email, nombre, apellidos, password_hash)
       values ($1, $2, $3, 'Ana', 'Prueba', $4)`,
      [id, TENANT_ID, email, passwordHash],
    );
    await c.query(
      `insert into identidad.usuario_rol (id, tenant_id, usuario_id, rol_id)
       select $1, $2, $3, id from identidad.rol where tenant_id is null and codigo = 'administrador'`,
      [randomUUID(), TENANT_ID, id],
    );
  });

  return {
    email,
    contrasena: CONTRASENA,
    async eliminar() {
      try {
        await enTenant(async (c) => {
          await c.query('delete from identidad.sesion where usuario_id = $1', [id]);
          await c.query('delete from identidad.usuario_rol where usuario_id = $1', [id]);
          await c.query('delete from identidad.usuario where id = $1', [id]);
        });
      } finally {
        await pool.end();
      }
    },
  };
}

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
    /**
     * Borra lo que la prueba creó por la UI: usuarios por correo y servicios (con sus precios)
     * por prefijo de código. Todo con WHERE por el tenant: el dueño tiene BYPASSRLS y un DELETE
     * sin filtro tocaría los datos de todos los tenants.
     */
    async eliminar(extra: { emails?: string[]; prefijoServicio?: string } = {}) {
      try {
        await enTenant(async (c) => {
          const emails = [email, ...(extra.emails ?? [])];
          const ids = (
            await c.query<{ id: string }>(
              'select id from identidad.usuario where tenant_id = $1 and email = any($2)',
              [TENANT_ID, emails],
            )
          ).rows.map((r) => r.id);
          await c.query(
            'delete from identidad.sesion where tenant_id = $1 and usuario_id = any($2)',
            [TENANT_ID, ids],
          );
          await c.query(
            'delete from identidad.usuario_rol where tenant_id = $1 and usuario_id = any($2)',
            [TENANT_ID, ids],
          );
          await c.query('delete from identidad.usuario where tenant_id = $1 and id = any($2)', [
            TENANT_ID,
            ids,
          ]);
          if (extra.prefijoServicio) {
            const filtro = `${extra.prefijoServicio.replaceAll(/[%_\\]/g, '\\$&')}%`;
            await c.query(
              `delete from catalogos.precio where tenant_id = $1 and servicio_id in
                 (select id from catalogos.servicio where tenant_id = $1 and codigo like $2)`,
              [TENANT_ID, filtro],
            );
            await c.query(
              'delete from catalogos.servicio where tenant_id = $1 and codigo like $2',
              [TENANT_ID, filtro],
            );
          }
        });
      } finally {
        await pool.end();
      }
    },
  };
}

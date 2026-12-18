// Semilla del tenant CMP (idempotente; no es migración porque depende del ambiente).
// Se usa SQL directo (no las tablas Drizzle): Node no resuelve los imports `.js` de src/ hacia `.ts`.
// Uso: pnpm db:seed. Corre con el rol dueño (DATABASE_URL_MIGRACIONES) y fija el tenant en la transacción.
import { randomUUIDv7 } from 'node:crypto';

import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { z } from 'zod';

import { hashearContrasena } from '../../src/modulos/identidad/infra/contrasenas.ts';
import { conTransaccion } from '../../src/plataforma/bd/transaccion.ts';
// UUID fijo: bajo RLS no se puede buscar el tenant por slug sin conocer su id.
const TENANT_ID = '0198a000-0000-7000-8000-000000000c3d';

const { DATABASE_URL_MIGRACIONES, SEMILLA_ADMIN_CONTRASENA } = z
  .object({
    DATABASE_URL_MIGRACIONES: z.string().regex(/^postgres(ql)?:\/\//),
    // Solo desarrollo: sin ella no se crea el usuario administrador
    SEMILLA_ADMIN_CONTRASENA: z.string().min(12).optional(),
  })
  .parse(Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== '')));
const hashAdmin = SEMILLA_ADMIN_CONTRASENA
  ? await hashearContrasena(SEMILLA_ADMIN_CONTRASENA)
  : null;

const SEDES = [
  { codigo: 'RS', nombre: 'Rosarito', consultorios: 12 },
  { codigo: 'ZR', nombre: 'Zona Río', consultorios: 6 },
] as const;
const AREAS = [
  { nombre: 'Consulta', tipo: 'consulta' },
  { nombre: 'Laboratorio', tipo: 'laboratorio' },
  { nombre: 'Imagen', tipo: 'imagen' },
  { nombre: 'Farmacia', tipo: 'farmacia' },
] as const;

const falta = (): never => {
  throw new Error('insert ... returning no devolvió fila');
};

const pool = new Pool({ connectionString: DATABASE_URL_MIGRACIONES, max: 1 });
try {
  const resumen = await conTransaccion(drizzle(pool), TENANT_ID, async (tx) => {
    await tx.execute(sql`
      insert into organizacion.tenant (id, nombre, slug)
      values (${TENANT_ID}, 'Centro Médico del Pacífico', 'cmp')
      on conflict (id) do update set nombre = excluded.nombre, slug = excluded.slug`);

    for (const s of SEDES) {
      const sedeId =
        (
          await tx.execute<{ id: string }>(sql`
          insert into organizacion.sede (id, tenant_id, codigo, nombre, zona_horaria, moneda_base)
          values (${randomUUIDv7()}, ${TENANT_ID}, ${s.codigo}, ${s.nombre}, 'America/Tijuana', 'MXN')
          on conflict (tenant_id, codigo) do update
            set nombre = excluded.nombre, zona_horaria = excluded.zona_horaria, moneda_base = excluded.moneda_base
          returning id`)
        ).rows[0]?.id ?? falta();

      const areaId: Record<string, string> = {};
      for (const a of AREAS) {
        areaId[a.nombre] =
          (
            await tx.execute<{ id: string }>(sql`
            insert into organizacion.area (id, tenant_id, sede_id, nombre, tipo)
            values (${randomUUIDv7()}, ${TENANT_ID}, ${sedeId}, ${a.nombre}, ${a.tipo})
            on conflict (tenant_id, sede_id, nombre) do update set tipo = excluded.tipo
            returning id`)
          ).rows[0]?.id ?? falta();
      }

      const recursos = [
        ...Array.from({ length: s.consultorios }, (_, i) => ({
          nombre: `Consultorio ${i + 1}`,
          tipo: 'consultorio',
          area: 'Consulta',
        })),
        { nombre: 'Rayos X digital', tipo: 'equipo', area: 'Imagen' },
        { nombre: 'Ultrasonido', tipo: 'equipo', area: 'Imagen' },
      ];
      for (const r of recursos) {
        await tx.execute(sql`
          insert into organizacion.recurso (id, tenant_id, sede_id, area_id, tipo, nombre)
          values (${randomUUIDv7()}, ${TENANT_ID}, ${sedeId}, ${areaId[r.area] ?? falta()}, ${r.tipo}, ${r.nombre})
          on conflict (tenant_id, sede_id, nombre) do update
            set tipo = excluded.tipo, area_id = excluded.area_id`);
      }

      await tx.execute(sql`
        insert into organizacion.configuracion_sede (id, tenant_id, sede_id, clave, valor)
        values (${randomUUIDv7()}, ${TENANT_ID}, ${sedeId}, 'recordatorios_horas', '[24, 2]'::jsonb)
        on conflict (tenant_id, sede_id, clave) do update set valor = excluded.valor`);
    }

    if (hashAdmin) {
      const usuarioId =
        (
          await tx.execute<{ id: string }>(sql`
          insert into identidad.usuario (id, tenant_id, email, nombre, apellidos, password_hash)
          values (${randomUUIDv7()}, ${TENANT_ID}, 'admin@cmp.local', 'Administrador', 'CMP', ${hashAdmin})
          on conflict (tenant_id, email) do update
            set password_hash = excluded.password_hash, estado = 'activo',
                intentos_fallidos = 0, bloqueado_hasta = null
          returning id`)
        ).rows[0]?.id ?? falta();
      // rol de sistema (tenant_id null), sin sede: todas
      await tx.execute(sql`
        insert into identidad.usuario_rol (id, tenant_id, usuario_id, rol_id)
        select ${randomUUIDv7()}, ${TENANT_ID}, ${usuarioId}, id
        from identidad.rol where tenant_id is null and codigo = 'administrador'
        on conflict do nothing`);
    } else {
      console.log('SEMILLA_ADMIN_CONTRASENA no definida: se omite el usuario admin@cmp.local');
    }

    return (
      await tx.execute(sql`
        select (select count(*) from organizacion.tenant)::int as tenant,
               (select count(*) from organizacion.sede)::int as sede,
               (select count(*) from organizacion.area)::int as area,
               (select count(*) from organizacion.recurso)::int as recurso,
               (select count(*) from organizacion.configuracion_sede)::int as configuracion_sede`)
    ).rows[0];
  });
  console.log('Semilla CMP aplicada:', resumen);
} catch (error) {
  console.error('Error en la semilla:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await pool.end();
}

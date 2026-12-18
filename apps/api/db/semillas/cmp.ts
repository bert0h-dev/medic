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

// Catálogos de negocio. PROVISIONAL: montos y tasas son sintéticos y deben validarse con CMP
// (zona fronteriza: servicios médicos exentos de IVA; insumos y medicamentos al 8 %).
const ESPECIALIDADES = [
  { codigo: 'medicina_general', es: 'Medicina general', en: 'General medicine', conf: false },
  { codigo: 'pediatria', es: 'Pediatría', en: 'Pediatrics', conf: false },
  { codigo: 'ginecologia', es: 'Ginecología', en: 'Gynecology', conf: false },
  { codigo: 'psicologia', es: 'Psicología', en: 'Psychology', conf: true },
] as const;
// [codigo, es, en, tipo, especialidad, area_tipo, duracion_min, agendable, MXN, USD, MXN en Zona Río]
const SERVICIOS = [
  [
    'consulta_general',
    'Consulta general',
    'General consultation',
    'consulta',
    'medicina_general',
    'consulta',
    30,
    true,
    '500.00',
    '35.00',
    '550.00',
  ],
  [
    'consulta_especialidad',
    'Consulta de especialidad',
    'Specialist consultation',
    'consulta',
    null,
    'consulta',
    45,
    true,
    '800.00',
    '55.00',
    null,
  ],
  [
    'cargo_no_show',
    'Cargo por inasistencia',
    'No-show fee',
    'cargo_no_show',
    null,
    null,
    null,
    false,
    '250.00',
    '15.00',
    null,
  ],
  [
    'sutura_simple',
    'Sutura simple',
    'Simple suture',
    'procedimiento',
    'medicina_general',
    'consulta',
    30,
    true,
    '900.00',
    '60.00',
    null,
  ],
  [
    'biometria_hematica',
    'Biometría hemática',
    'Complete blood count',
    'estudio_lab',
    null,
    'laboratorio',
    null,
    false,
    '220.00',
    '15.00',
    null,
  ],
  [
    'ultrasonido_abdominal',
    'Ultrasonido abdominal',
    'Abdominal ultrasound',
    'estudio_imagen',
    null,
    'imagen',
    30,
    true,
    '950.00',
    '65.00',
    null,
  ],
] as const;
const LISTAS = [
  { codigo: 'publico_mxn', nombre: 'Público MXN', moneda: 'MXN', esDefault: true },
  { codigo: 'publico_usd', nombre: 'Público USD', moneda: 'USD', esDefault: false },
] as const;
const DESDE = '2026-01-01';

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

    // Catálogos: precios y tasas se insertan solo si no hay ya una vigencia (idempotente y sin chocar con el EXCLUDE).
    const idDe = async (consulta: ReturnType<typeof sql>) =>
      (await tx.execute<{ id: string }>(consulta)).rows[0]?.id ?? falta();
    const especialidadId: Record<string, string> = {};
    for (const e of ESPECIALIDADES)
      especialidadId[e.codigo] = await idDe(sql`
        insert into catalogos.especialidad (id, tenant_id, codigo, nombre_es, nombre_en, confidencial_por_defecto)
        values (${randomUUIDv7()}, ${TENANT_ID}, ${e.codigo}, ${e.es}, ${e.en}, ${e.conf})
        on conflict (tenant_id, codigo) do update
          set nombre_es = excluded.nombre_es, nombre_en = excluded.nombre_en,
              confidencial_por_defecto = excluded.confidencial_por_defecto
        returning id`);
    const listaId: Record<string, string> = {};
    for (const l of LISTAS)
      listaId[l.codigo] = await idDe(sql`
        insert into catalogos.lista_precio (id, tenant_id, codigo, nombre, moneda, es_default)
        values (${randomUUIDv7()}, ${TENANT_ID}, ${l.codigo}, ${l.nombre}, ${l.moneda}, ${l.esDefault})
        on conflict (tenant_id, codigo) do update
          set nombre = excluded.nombre, moneda = excluded.moneda, es_default = excluded.es_default
        returning id`);
    const insertarPrecio = (lista: string, servicio: string, sede: string | null, monto: string) =>
      tx.execute(sql`
        insert into catalogos.precio (id, tenant_id, lista_precio_id, servicio_id, sede_id, monto, vigente_desde)
        select ${randomUUIDv7()}, ${TENANT_ID}, ${lista}, ${servicio}, ${sede}, ${monto}, ${DESDE}::date
        where not exists (
          select 1 from catalogos.precio
          where lista_precio_id = ${lista} and servicio_id = ${servicio}
            and sede_id is not distinct from ${sede}::uuid and medico_id is null)`);
    const sedeZR = await idDe(sql`select id from organizacion.sede where codigo = 'ZR'`);
    for (const [codigo, es, en, tipo, esp, area, min, agendable, mxn, usd, zr] of SERVICIOS) {
      const servicioId = await idDe(sql`
        insert into catalogos.servicio
          (id, tenant_id, codigo, nombre_es, nombre_en, tipo, especialidad_id, area_tipo, duracion_min, agendable)
        values (${randomUUIDv7()}, ${TENANT_ID}, ${codigo}, ${es}, ${en}, ${tipo},
                ${esp ? especialidadId[esp] : null}, ${area}, ${min}, ${agendable})
        on conflict (tenant_id, codigo) do update
          set nombre_es = excluded.nombre_es, nombre_en = excluded.nombre_en, tipo = excluded.tipo,
              especialidad_id = excluded.especialidad_id, area_tipo = excluded.area_tipo,
              duracion_min = excluded.duracion_min, agendable = excluded.agendable
        returning id`);
      await insertarPrecio(listaId['publico_mxn'] ?? falta(), servicioId, null, mxn);
      await insertarPrecio(listaId['publico_usd'] ?? falta(), servicioId, null, usd);
      if (zr) await insertarPrecio(listaId['publico_mxn'] ?? falta(), servicioId, sedeZR, zr);
    }
    for (const [categoria, tipoFactor, tasa] of [
      ['servicio_medico', 'Exento', null],
      ['insumo', 'Tasa', '0.080000'],
      ['medicamento', 'Tasa', '0.080000'],
    ] as const)
      await tx.execute(sql`
        insert into catalogos.tasa_impuesto
          (id, tenant_id, sede_id, categoria_fiscal, impuesto, tipo_factor, tasa, vigente_desde)
        select ${randomUUIDv7()}, ${TENANT_ID}, null, ${categoria}, 'IVA', ${tipoFactor}, ${tasa}, ${DESDE}::date
        where not exists (
          select 1 from catalogos.tasa_impuesto
          where sede_id is null and categoria_fiscal = ${categoria} and impuesto = 'IVA')`);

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
               (select count(*) from organizacion.configuracion_sede)::int as configuracion_sede,
               (select count(*) from catalogos.servicio)::int as servicio,
               (select count(*) from catalogos.precio)::int as precio,
               (select count(*) from catalogos.tasa_impuesto)::int as tasa_impuesto`)
    ).rows[0];
  });
  console.log('Semilla CMP aplicada:', resumen);
} catch (error) {
  console.error('Error en la semilla:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await pool.end();
}

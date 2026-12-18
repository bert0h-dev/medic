/**
 * Outbox transaccional (tarea 2.7): un evento se procesa una sola vez por handler aunque se reintente.
 * Datos sintéticos.
 */
import { randomUUID } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { ClsService } from 'nestjs-cls';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { BaseDatos, BdModule } from '../../src/plataforma/bd/bd.module.js';
import { folioSecuencia, outbox, outboxConsumo } from '../../src/plataforma/bd/esquema/index.js';
import { type Tx, conTransaccion } from '../../src/plataforma/bd/transaccion.js';
import { cargarConfig } from '../../src/plataforma/config/config.js';
import { ConfiguracionModule } from '../../src/plataforma/config/configuracion.module.js';
import { ConexionesModule } from '../../src/plataforma/conexiones/conexiones.module.js';
import { ContextoModule } from '../../src/plataforma/contexto/contexto.module.js';
import {
  DespachadorOutbox,
  EventosModule,
  EventosWorkerModule,
  ManejadorEvento,
  PublicadorEventos,
  type EventoDominio,
} from '../../src/plataforma/eventos/index.js';

const urlApp = process.env['DATABASE_URL'];
const urlDueno = process.env['DATABASE_URL_MIGRACIONES'];
const hay = Boolean(urlApp && urlDueno && process.env['REDIS_URL']);
if (!hay) console.warn('Integración outbox omitida: faltan DATABASE_URL*, REDIS_URL');

const SECRETO = 'DATO-CLINICO-SINTETICO';
const cuenta = new Map<string, number>();
const sumar = (k: string): void => void cuenta.set(k, (cuenta.get(k) ?? 0) + 1);
const veces = (nombre: string, id: string): number => cuenta.get(`${nombre}:${id}`) ?? 0;
let fallosB = 0;

@Injectable()
class ManejadoresPrueba {
  @ManejadorEvento('prueba.dos', { nombre: 'prueba.A' })
  a(e: EventoDominio): Promise<void> {
    sumar(`A:${e.id}`);
    return Promise.resolve();
  }

  @ManejadorEvento('prueba.dos', { nombre: 'prueba.B' })
  b(e: EventoDominio): Promise<void> {
    sumar(`B:${e.id}`);
    if (fallosB > 0) {
      fallosB -= 1;
      throw new Error('B falla a propósito');
    }
    return Promise.resolve();
  }

  @ManejadorEvento('prueba.efecto', { nombre: 'prueba.efecto' })
  async efecto(e: EventoDominio, tx: Tx): Promise<void> {
    await tx.insert(folioSecuencia).values({ tenantId: e.tenantId, tipo: `efecto-${e.id}` });
    throw new Error('falla después de escribir');
  }

  @ManejadorEvento('prueba.siempre_falla', { nombre: 'prueba.siempre_falla' })
  siempreFalla(e: EventoDominio): Promise<void> {
    sumar(`F:${e.id}`);
    throw new Error('fallo sin datos');
  }

  @ManejadorEvento('prueba.conc', { nombre: 'prueba.conc' })
  async conc(e: EventoDominio): Promise<void> {
    await new Promise((r) => setTimeout(r, 30));
    sumar(`C:${e.id}`);
  }
}

describe.skipIf(!hay)('outbox', () => {
  const tenants: string[] = [];
  let bd: BaseDatos;
  let cls: ClsService;
  let publicador: PublicadorEventos;
  let despachador: DespachadorOutbox;
  let cerrar: () => Promise<void>;
  const dueno = new pg.Pool({ connectionString: urlDueno, max: 1 });
  const pool = new pg.Pool({ connectionString: urlApp, max: 2 });

  const nuevoTenant = (): string => {
    const t = randomUUID();
    tenants.push(t);
    return t;
  };
  /** Publica `n` eventos del tipo dado en una transacción del tenant. */
  const publicar = (tenantId: string, tipo: string, n = 1, datos: object = {}): Promise<string[]> =>
    cls.run(async () => {
      cls.set('tenantId', tenantId);
      return bd.conTransaccionDe(tenantId, async (tx) => {
        const ids: string[] = [];
        for (let i = 0; i < n; i++) ids.push(await publicador.publicar(tx, { tipo, datos }));
        return ids;
      });
    });
  const fila = (t: string, id: string) =>
    bd.conTransaccionDe(t, (tx) =>
      tx
        .select()
        .from(outbox)
        .where(eq(outbox.id, id))
        .then((r) => r[0]),
    );
  const consumos = (t: string, id: string) =>
    bd.conTransaccionDe(t, (tx) =>
      tx.select().from(outboxConsumo).where(eq(outboxConsumo.eventoId, id)),
    );
  const ahora = (t: string, id: string) =>
    bd.conTransaccionDe(t, (tx) =>
      tx
        .update(outbox)
        .set({ disponibleEn: sql`now()` })
        .where(eq(outbox.id, id)),
    );

  beforeAll(async () => {
    // intervalo de 1 h: sin ticks automáticos, se despacha a mano
    const config = cargarConfig({ ...process.env, OUTBOX_INTERVALO_MS: '3600000' });
    const modulo = await Test.createTestingModule({
      imports: [
        ConfiguracionModule.con(config),
        ConexionesModule,
        ContextoModule.worker,
        BdModule,
        EventosModule,
        EventosWorkerModule,
      ],
      providers: [ManejadoresPrueba],
    }).compile();
    const app = modulo;
    await app.init();
    cerrar = () => app.close();
    bd = app.get(BaseDatos);
    cls = app.get(ClsService);
    publicador = app.get(PublicadorEventos);
    despachador = app.get(DespachadorOutbox);
  });

  afterAll(async () => {
    try {
      for (const t of tenants) {
        await conTransaccion(drizzle(dueno), t, async (tx) => {
          await tx.execute(sql`delete from plataforma.outbox_consumo where tenant_id = ${t}`);
          await tx.execute(sql`delete from plataforma.outbox where tenant_id = ${t}`);
          await tx.execute(sql`delete from plataforma.folio_secuencia where tenant_id = ${t}`);
        });
      }
    } finally {
      await cerrar();
      await Promise.allSettled([dueno.end(), pool.end()]);
    }
  });

  it('un rollback no deja evento', async () => {
    const t = nuevoTenant();
    await expect(
      cls.run(async () => {
        cls.set('tenantId', t);
        return bd.conTransaccionDe(t, async (tx) => {
          await publicador.publicar(tx, { tipo: 'prueba.dos', datos: {} });
          throw new Error('rollback');
        });
      }),
    ).rejects.toThrow('rollback');
    expect((await despachador.estadoOutbox(t)).pendientes).toBe(0);
  });

  it('publicar sin tenant falla', async () => {
    await expect(
      bd.conTransaccionSinTenant((tx) => publicador.publicar(tx, { tipo: 'x', datos: {} })),
    ).rejects.toThrow(/tenant/);
  });

  it('cada handler corre una sola vez aunque el evento se reintente', async () => {
    const t = nuevoTenant();
    fallosB = 1;
    const [id] = await publicar(t, 'prueba.dos');
    expect(await despachador.despacharPendientes(t)).toBe(1);

    let f = (await fila(t, id!))!;
    expect(veces('A', id!)).toBe(1);
    expect(veces('B', id!)).toBe(1);
    expect((await consumos(t, id!)).map((c) => c.handler)).toEqual(['prueba.A']);
    expect(f.intentos).toBe(1);
    expect(f.procesadoEn).toBeNull();
    expect(f.disponibleEn.getTime()).toBeGreaterThan(Date.now());
    expect(f.ultimoError).toBe('B falla a propósito');
    expect((await despachador.estadoOutbox(t)).pendientes).toBe(1);

    // aún no está disponible: no se toma
    expect(await despachador.despacharPendientes(t)).toBe(0);

    await ahora(t, id!);
    await despachador.despacharPendientes(t);
    f = (await fila(t, id!))!;
    expect(veces('A', id!)).toBe(1);
    expect(veces('B', id!)).toBe(2);
    expect(f.procesadoEn).not.toBeNull();
    expect((await consumos(t, id!)).length).toBe(2);

    expect(await despachador.despacharPendientes(t)).toBe(0);
    expect(veces('A', id!)).toBe(1);
    expect(veces('B', id!)).toBe(2);
  });

  it('un evento sin handlers se marca procesado', async () => {
    const t = nuevoTenant();
    const [id] = await publicar(t, 'prueba.nadie');
    await despachador.despacharPendientes(t);
    expect((await fila(t, id!))!.procesadoEn).not.toBeNull();
  });

  it('el efecto en BD de un handler que falla se revierte', async () => {
    const t = nuevoTenant();
    const [id] = await publicar(t, 'prueba.efecto');
    await despachador.despacharPendientes(t);
    const filas = await bd.conTransaccionDe(t, (tx) =>
      tx
        .select()
        .from(folioSecuencia)
        .where(eq(folioSecuencia.tipo, `efecto-${id!}`)),
    );
    expect(filas).toEqual([]);
    expect((await fila(t, id!))!.intentos).toBe(1);
  });

  it('dos despachos en paralelo ejecutan cada handler una vez por evento', async () => {
    const t = nuevoTenant();
    const ids = await publicar(t, 'prueba.conc', 10);
    await Promise.all([despachador.despacharPendientes(t), despachador.despacharPendientes(t)]);
    for (const id of ids) {
      expect(veces('C', id)).toBe(1);
      expect((await fila(t, id))!.procesadoEn).not.toBeNull();
    }
  });

  it('al agotar reintentos queda fallido, no se vuelve a tomar y no guarda datos en el error', async () => {
    const t = nuevoTenant();
    const [id] = await publicar(t, 'prueba.siempre_falla', 1, { secreto: SECRETO });
    for (let i = 0; i < 10; i++) {
      await ahora(t, id!);
      await despachador.despacharPendientes(t);
    }
    const f = (await fila(t, id!))!;
    expect(f.intentos).toBe(10);
    expect(f.fallidoEn).not.toBeNull();
    expect(f.ultimoError).toBe('fallo sin datos');
    expect(f.ultimoError).not.toContain(SECRETO);
    expect(await despachador.estadoOutbox(t)).toMatchObject({ pendientes: 0, fallidos: 1 });
    await ahora(t, id!);
    expect(await despachador.despacharPendientes(t)).toBe(0);
    expect(veces('F', id!)).toBe(10);
  });

  it('aísla tenants (RLS)', async () => {
    const t1 = nuevoTenant();
    const t2 = nuevoTenant();
    const [id] = await publicar(t1, 'prueba.nadie');
    expect(await fila(t2, id!)).toBeUndefined();
    expect(await despachador.despacharPendientes(t2)).toBe(0);
    expect((await despachador.estadoOutbox(t2)).pendientes).toBe(0);
    // un tenant no puede insertar eventos de otro
    await expect(
      bd.conTransaccionDe(t2, (tx) =>
        tx.insert(outbox).values({ id: randomUUID(), tenantId: t1, tipo: 'x', datos: {} }),
      ),
    ).rejects.toThrow();
  });

  it('medic_app: sin DELETE en outbox; sin UPDATE ni DELETE en outbox_consumo', async () => {
    const t = nuevoTenant();
    const [id] = await publicar(t, 'prueba.dos');
    const ejecutar = (q: ReturnType<typeof sql>) => bd.conTransaccionDe(t, (tx) => tx.execute(q));
    await expect(
      ejecutar(sql`delete from plataforma.outbox where id = ${id!}`),
    ).rejects.toMatchObject({ cause: { code: '42501' } });
    await expect(ejecutar(sql`delete from plataforma.outbox_consumo`)).rejects.toMatchObject({
      cause: { code: '42501' },
    });
    await expect(
      ejecutar(sql`update plataforma.outbox_consumo set handler = 'x'`),
    ).rejects.toMatchObject({ cause: { code: '42501' } });
  });
});

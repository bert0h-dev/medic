import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { DiscoveryService, MetadataScanner } from '@nestjs/core';
import { and, eq, isNull, lte, sql } from 'drizzle-orm';
import { ClsService } from 'nestjs-cls';

import { type Config } from '../config/config.js';
import { CONFIG } from '../config/configuracion.module.js';
import { BaseDatos } from '../bd/bd.module.js';
import { outbox, outboxConsumo } from '../bd/esquema/index.js';
import { type ContextoPeticion } from '../contexto/contexto.module.js';
import { type EventoDominio } from './evento.js';
import { esperaMs, MAX_INTENTOS } from './espera.js';
import { CLAVE_MANEJADOR, type FirmaManejador, type MetaManejador } from './manejador.js';

const LOTE = 50;
const mensaje = (e: unknown): string => (e instanceof Error ? e.message : String(e));

interface Suscripcion {
  nombre: string;
  ejecutar: FirmaManejador;
}

/**
 * Despachador del outbox (proceso worker). Entrega al menos una vez; la idempotencia por handler la da
 * `outbox_consumo`, que se escribe en el mismo SAVEPOINT que los efectos del handler.
 * shortcut: intervalo simple; se cambia por BullMQ cuando haya colas reales.
 */
@Injectable()
export class DespachadorOutbox implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('Outbox');
  private readonly porTipo = new Map<string, Suscripcion[]>();
  private intervalo?: NodeJS.Timeout;
  private corriendo = false;

  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly bd: BaseDatos,
    private readonly cls: ClsService<ContextoPeticion>,
    private readonly discovery: DiscoveryService,
    private readonly scanner: MetadataScanner,
  ) {}

  onApplicationBootstrap(): void {
    this.descubrirManejadores();
    const cadaMs = this.config.outbox.intervaloMs;
    this.intervalo = setInterval(() => void this.despacharTodos(), cadaMs);
    this.logger.log(`Despachador del outbox cada ${String(cadaMs)} ms`);
  }

  onModuleDestroy(): void {
    clearInterval(this.intervalo);
  }

  /** Registra los métodos con @ManejadorEvento; dos handlers con el mismo nombre abortan el arranque. */
  descubrirManejadores(): void {
    const nombres = new Set<string>();
    for (const { instance } of this.discovery.getProviders()) {
      if (!instance || typeof instance !== 'object') continue;
      const proto = Object.getPrototypeOf(instance) as object;
      for (const metodo of this.scanner.getAllMethodNames(proto)) {
        const fn = (proto as Record<string, unknown>)[metodo];
        const meta = Reflect.getMetadata(CLAVE_MANEJADOR, fn as object) as
          MetaManejador | undefined;
        if (!meta) continue;
        if (nombres.has(meta.nombre))
          throw new Error(`Handler de evento duplicado: ${meta.nombre}`);
        nombres.add(meta.nombre);
        const lista = this.porTipo.get(meta.tipo) ?? [];
        lista.push({
          nombre: meta.nombre,
          ejecutar: (evento, tx) => (fn as FirmaManejador).call(instance, evento, tx),
        });
        this.porTipo.set(meta.tipo, lista);
      }
    }
  }

  /** Sin solapamiento; un tenant con error no detiene a los demás. */
  async despacharTodos(): Promise<void> {
    if (this.corriendo) return;
    this.corriendo = true;
    try {
      const tenants = await this.bd.conTransaccionSinTenant(async (tx) => {
        await tx.execute(sql`select set_config('app.listar_tenants', 'on', true)`);
        const r = await tx.execute<{ id: string }>(
          sql`select id from organizacion.tenant order by id`,
        );
        return r.rows.map((f) => f.id);
      });
      for (const tenantId of tenants) {
        try {
          await this.despacharPendientes(tenantId);
        } catch (error) {
          this.logger.error(`Despacho fallido (tenant ${tenantId}): ${mensaje(error)}`);
        }
      }
    } catch (error) {
      this.logger.error(`No se pudo listar tenants para el outbox: ${mensaje(error)}`);
    } finally {
      this.corriendo = false;
    }
  }

  /** Procesa un lote de eventos listos del tenant. Devuelve cuántos tomó. */
  despacharPendientes(tenantId: string): Promise<number> {
    return this.cls.run(() => {
      this.cls.set('tenantId', tenantId); // para que un handler pueda publicar nuevos eventos
      return this.bd.conTransaccionDe(tenantId, async (tx) => {
        const filas = await tx
          .select()
          .from(outbox)
          .where(
            and(
              isNull(outbox.procesadoEn),
              isNull(outbox.fallidoEn),
              lte(outbox.disponibleEn, sql`now()`),
            ),
          )
          .orderBy(outbox.id)
          .limit(LOTE)
          .for('update', { skipLocked: true });

        for (const fila of filas) {
          const evento: EventoDominio = {
            id: fila.id,
            tipo: fila.tipo,
            version: fila.version,
            tenantId: fila.tenantId,
            sedeId: fila.sedeId ?? undefined,
            ocurridoEn: fila.ocurridoEn.toISOString(),
            actorId: fila.actorId ?? undefined,
            datos: fila.datos,
          };
          const hechos = new Set(
            (
              await tx
                .select({ h: outboxConsumo.handler })
                .from(outboxConsumo)
                .where(eq(outboxConsumo.eventoId, fila.id))
            ).map((r) => r.h),
          );
          let ultimoError: string | undefined;
          for (const s of this.porTipo.get(fila.tipo) ?? []) {
            if (hechos.has(s.nombre)) continue;
            try {
              // SAVEPOINT: si el handler falla se revierten sus efectos, no los de los demás
              await tx.transaction(async (sp) => {
                await s.ejecutar(evento, sp);
                await sp
                  .insert(outboxConsumo)
                  .values({ eventoId: fila.id, handler: s.nombre, tenantId });
              });
            } catch (error) {
              ultimoError = mensaje(error).slice(0, 500); // nunca `datos`: pueden ser clínicos
              this.logger.warn(
                `Handler fallido: evento=${fila.id} tipo=${fila.tipo} handler=${s.nombre} intentos=${String(fila.intentos + 1)}`,
              );
            }
          }
          if (ultimoError === undefined) {
            await tx
              .update(outbox)
              .set({ procesadoEn: sql`now()` })
              .where(eq(outbox.id, fila.id));
            continue;
          }
          const intentos = fila.intentos + 1;
          await tx
            .update(outbox)
            .set({
              intentos,
              ultimoError,
              ...(intentos >= MAX_INTENTOS
                ? { fallidoEn: sql`now()` }
                : { disponibleEn: new Date(Date.now() + esperaMs(intentos)) }),
            })
            .where(eq(outbox.id, fila.id));
          if (intentos >= MAX_INTENTOS)
            this.logger.error(`Evento agotó reintentos: evento=${fila.id} tipo=${fila.tipo}`);
        }
        return filas.length;
      });
    });
  }

  /** Para monitoreo (tarea 3.8). */
  estadoOutbox(
    tenantId: string,
  ): Promise<{ pendientes: number; fallidos: number; masAntiguoPendienteEn: Date | null }> {
    return this.bd.conTransaccionDe(tenantId, async (tx) => {
      const r = await tx.execute<{
        pendientes: string;
        fallidos: string;
        antiguo: Date | null;
      }>(sql`
        select count(*) filter (where procesado_en is null and fallido_en is null) as pendientes,
               count(*) filter (where fallido_en is not null) as fallidos,
               min(ocurrido_en) filter (where procesado_en is null and fallido_en is null) as antiguo
        from plataforma.outbox`);
      const [f] = r.rows as [(typeof r.rows)[number]]; // un count sin group by siempre devuelve una fila
      return {
        pendientes: Number(f.pendientes),
        fallidos: Number(f.fallidos),
        masAntiguoPendienteEn: f.antiguo,
      };
    });
  }
}

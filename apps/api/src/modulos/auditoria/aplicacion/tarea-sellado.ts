import { sql } from 'drizzle-orm';
import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';

import { BaseDatos } from '../../../plataforma/bd/bd.module.js';
import { SelladoService } from './sellado.service.js';

const CADA_MS = 60_000;
const PARTICIONES_CADA_MS = 24 * 60 * 60 * 1000;
const MESES_POR_ADELANTADO = 3;

/**
 * Job `auditoria.sellar` (cada 60 s) y creación diaria de particiones. Intervalo simple:
 * shortcut: se cambia por una cola BullMQ repetible cuando llegue (tarea 2.7).
 */
@Injectable()
export class TareaSellado implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('AuditoriaSellado');
  private readonly intervalos: NodeJS.Timeout[] = [];
  private sellando = false;

  constructor(
    private readonly sellado: SelladoService,
    private readonly bd: BaseDatos,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.crearParticiones();
    this.intervalos.push(
      setInterval(() => void this.sellarTodos(), CADA_MS),
      setInterval(() => void this.crearParticiones(), PARTICIONES_CADA_MS),
    );
    void this.sellarTodos();
    this.logger.log('Sellado de auditoría cada 60 s');
  }

  onModuleDestroy(): void {
    this.intervalos.forEach(clearInterval);
  }

  async crearParticiones(): Promise<void> {
    try {
      await this.bd.conTransaccionSinTenant(async (tx) => {
        await tx.execute(sql`select auditoria.crear_particiones(${MESES_POR_ADELANTADO})`);
      });
    } catch (error) {
      this.logger.error(`No se pudieron crear las particiones: ${mensaje(error)}`);
    }
  }

  /** Un tenant con error no detiene a los demás; el siguiente ciclo reintenta. */
  async sellarTodos(): Promise<void> {
    if (this.sellando) return;
    this.sellando = true;
    try {
      for (const tenantId of await this.sellado.listarTenants()) {
        try {
          const n = await this.sellado.sellarPendientes(tenantId);
          if (n > 0) this.logger.log(`Tenant ${tenantId}: ${n} eventos sellados`);
        } catch (error) {
          this.logger.error(`Sellado fallido (tenant ${tenantId}): ${mensaje(error)}`);
        }
      }
    } catch (error) {
      this.logger.error(`No se pudo listar tenants para sellar: ${mensaje(error)}`);
    } finally {
      this.sellando = false;
    }
  }
}

const mensaje = (e: unknown): string => (e instanceof Error ? e.message : String(e));

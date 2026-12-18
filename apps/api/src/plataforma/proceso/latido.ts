import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';

/**
 * Mantiene vivo el proceso worker mientras no tenga colas propias que lo hagan
 * (BullMQ llegará con las primeras colas reales). Al apagar se libera y el proceso termina.
 */
@Injectable()
export class Latido implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('Worker');
  private intervalo: NodeJS.Timeout | undefined;

  onApplicationBootstrap(): void {
    this.intervalo = setInterval(() => {
      this.logger.debug('latido');
    }, 60_000);
    this.logger.log(
      'Worker iniciado (outbox y sellado; BullMQ llegará con las primeras colas reales)',
    );
  }

  onApplicationShutdown(): void {
    clearInterval(this.intervalo);
  }
}

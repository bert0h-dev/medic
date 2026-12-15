import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';

/**
 * Mantiene vivo el proceso worker mientras no tenga colas propias que lo hagan
 * (BullMQ llega en la tarea 2.7). Al apagar se libera y el proceso termina.
 */
@Injectable()
export class Latido implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('Worker');
  private intervalo: NodeJS.Timeout | undefined;

  onApplicationBootstrap(): void {
    this.intervalo = setInterval(() => {
      this.logger.debug('latido');
    }, 60_000);
    this.logger.log('Worker iniciado (aún sin colas: llegan en la tarea 2.7)');
  }

  onApplicationShutdown(): void {
    clearInterval(this.intervalo);
  }
}

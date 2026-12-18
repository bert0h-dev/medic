/**
 * Arranque del proceso `worker`: outbox, colas y tareas programadas, sin HTTP.
 * Misma imagen que la API con otro comando (ADR-001).
 * Desarrollo: pnpm --filter @medic/api dev:worker · Producción: node dist/main.worker.js
 */
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';

import { cargarConfigOSalir } from './plataforma/config/config.js';
import { WorkerModule } from './worker.module.js';

const config = cargarConfigOSalir();

const app = await NestFactory.createApplicationContext(WorkerModule.con(config), {
  bufferLogs: true,
});
app.useLogger(app.get(Logger));
app.enableShutdownHooks();

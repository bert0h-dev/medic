/**
 * Arranque del proceso `api`: HTTP con Fastify.
 * Desarrollo: pnpm dev (desde la raíz) · Producción: node dist/main.api.js
 */
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Logger } from 'nestjs-pino';

import { AppModule } from './app.module.js';
import { cargarConfigOSalir } from './plataforma/config/config.js';
import { configurarAppHttp } from './plataforma/http/configurar-app.js';

const config = cargarConfigOSalir();

const app = await NestFactory.create<NestFastifyApplication>(
  AppModule.con(config),
  new FastifyAdapter({ trustProxy: true }),
  { bufferLogs: true },
);
app.useLogger(app.get(Logger));
await configurarAppHttp(app);

await app.listen(config.http.puerto, config.http.host);
app
  .get(Logger)
  .log(
    `API escuchando en http://${config.http.host}:${String(config.http.puerto)} (${config.entorno})`,
    'Arranque',
  );

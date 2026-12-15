import { HeadBucketCommand, type S3Client } from '@aws-sdk/client-s3';
import { Module } from '@nestjs/common';
import { type Redis } from 'ioredis';
import type pg from 'pg';

import { type Config } from '../config/config.js';
import { CONFIG } from '../config/configuracion.module.js';
import { POOL_BD, REDIS, S3 } from '../conexiones/conexiones.module.js';
import { SaludController } from './salud.controller.js';
import { SaludService, VERIFICADORES_SALUD, type VerificadorSalud } from './salud.service.js';

const crearVerificadores = (
  pool: pg.Pool,
  redis: Redis,
  s3: S3Client,
  config: Config,
): VerificadorSalud[] => [
  {
    nombre: 'bd',
    verificar: async () => {
      await pool.query('SELECT 1');
    },
  },
  {
    nombre: 'redis',
    verificar: async () => {
      await redis.ping();
    },
  },
  {
    nombre: 's3',
    verificar: async () => {
      await s3.send(new HeadBucketCommand({ Bucket: config.s3.bucket }));
    },
  },
];

@Module({
  controllers: [SaludController],
  providers: [
    SaludService,
    {
      provide: VERIFICADORES_SALUD,
      inject: [POOL_BD, REDIS, S3, CONFIG],
      useFactory: crearVerificadores,
    },
  ],
})
export class SaludModule {}

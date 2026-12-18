/**
 * Clientes de infraestructura compartidos por todo el backend: PostgreSQL, Redis y S3.
 * Se crean una vez por proceso y se cierran al apagar.
 * El acceso a la BD con contexto de tenant (ADR-002) está en `plataforma/bd` y se construye sobre POOL_BD.
 */
import { S3Client } from '@aws-sdk/client-s3';
import {
  Global,
  Inject,
  Injectable,
  Logger,
  Module,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { Redis } from 'ioredis';
import pg from 'pg';

import { type Config } from '../config/config.js';
import { CONFIG } from '../config/configuracion.module.js';

export const POOL_BD = Symbol('POOL_BD');
export const REDIS = Symbol('REDIS');
export const S3 = Symbol('S3');

const logger = new Logger('Conexiones');

const crearPool = (config: Config): pg.Pool => {
  // Con Neon, DATABASE_URL es el endpoint con pooler (PgBouncer en modo transacción):
  // nada de estado de sesión; el contexto se fija por transacción (ADR-010).
  const pool = new pg.Pool({
    connectionString: config.bd.url,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
  pool.on('error', (error) => {
    logger.error(`Error en una conexión inactiva de PostgreSQL: ${error.message}`);
  });
  return pool;
};

const crearRedis = (config: Config): Redis => {
  const redis = new Redis(config.redis.url, {
    lazyConnect: true, // se conecta con el primer comando
    maxRetriesPerRequest: 2,
    connectTimeout: 10_000,
  });
  redis.on('error', (error: Error) => {
    logger.warn(`Redis: ${error.message}`);
  });
  return redis;
};

const crearS3 = (config: Config): S3Client =>
  new S3Client({
    region: config.s3.region,
    ...(config.s3.endpoint ? { endpoint: config.s3.endpoint, forcePathStyle: true } : {}),
    credentials: { accessKeyId: config.s3.accessKey, secretAccessKey: config.s3.secretKey },
  });

@Injectable()
class CierreConexiones implements OnApplicationShutdown {
  constructor(
    @Inject(POOL_BD) private readonly pool: pg.Pool,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(S3) private readonly s3: S3Client,
  ) {}

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end().catch((e: unknown) => {
      logger.warn(`Al cerrar PostgreSQL: ${String(e)}`);
    });
    if (this.redis.status === 'ready') {
      await this.redis.quit().catch(() => undefined);
    } else {
      this.redis.disconnect();
    }
    this.s3.destroy();
    logger.log('Conexiones cerradas');
  }
}

@Global()
@Module({
  providers: [
    { provide: POOL_BD, inject: [CONFIG], useFactory: crearPool },
    { provide: REDIS, inject: [CONFIG], useFactory: crearRedis },
    { provide: S3, inject: [CONFIG], useFactory: crearS3 },
    CierreConexiones,
  ],
  exports: [POOL_BD, REDIS, S3],
})
export class ConexionesModule {}

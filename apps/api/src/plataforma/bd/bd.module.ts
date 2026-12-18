import { Global, Inject, Injectable, Module } from '@nestjs/common';
import { drizzle } from 'drizzle-orm/node-postgres';
import { ClsService } from 'nestjs-cls';
import type pg from 'pg';

import { POOL_BD } from '../conexiones/conexiones.module.js';
import { type ContextoPeticion } from '../contexto/contexto.module.js';

import { type BaseDatosDrizzle, conTransaccion, type Tx } from './transaccion.js';

const DB = Symbol('DB');

/** Único acceso a la BD para los módulos: siempre dentro de una transacción con el tenant del contexto. */
@Injectable()
export class BaseDatos {
  constructor(
    @Inject(DB) private readonly db: BaseDatosDrizzle,
    private readonly cls: ClsService<ContextoPeticion>,
  ) {}

  conTransaccion<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return conTransaccion(this.db, this.cls.get('tenantId'), fn);
  }

  /** Transacción para un tenant concreto, fuera de una petición (jobs del worker y verificación). */
  conTransaccionDe<T>(tenantId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return conTransaccion(this.db, tenantId, fn);
  }

  /**
   * Transacción sin tenant, solo para resolverlo (login y sesión, ADR-011): quien llama fija
   * `app.tenant_slug` / `app.token_hash` y luego `app.tenant_id`, siempre con `set_config(..., true)`.
   */
  conTransaccionSinTenant<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return conTransaccion(this.db, undefined, fn);
  }
}

@Global()
@Module({
  providers: [
    { provide: DB, inject: [POOL_BD], useFactory: (pool: pg.Pool) => drizzle(pool) },
    BaseDatos,
  ],
  exports: [BaseDatos],
})
export class BdModule {}

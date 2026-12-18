import { randomUUIDv7 } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';

import { type ContextoPeticion } from '../contexto/contexto.module.js';
import { outbox } from '../bd/esquema/index.js';
import { type Tx } from '../bd/transaccion.js';

/** Formato de los eventos de dominio (docs/arquitectura/01-modulos-y-eventos.md §4). */
export interface EventoDominio<T = unknown> {
  id: string;
  tipo: string;
  version: number;
  tenantId: string;
  sedeId?: string | undefined;
  ocurridoEn: string;
  actorId?: string | undefined;
  datos: T;
}

export interface DatosPublicacion<T> {
  tipo: string;
  datos: T;
  sedeId?: string | undefined;
  version?: number;
}

/** Publica eventos en el outbox dentro de la transacción del cambio que los origina. */
@Injectable()
export class PublicadorEventos {
  constructor(private readonly cls: ClsService<ContextoPeticion>) {}

  async publicar<T>(
    tx: Tx,
    { tipo, datos, sedeId, version = 1 }: DatosPublicacion<T>,
  ): Promise<string> {
    const tenantId = this.cls.get('tenantId');
    if (!tenantId) throw new Error('publicar evento: no hay tenant en el contexto');
    const id = randomUUIDv7();
    await tx.insert(outbox).values({
      id,
      tenantId,
      tipo,
      version,
      sedeId,
      actorId: this.cls.get('usuarioId'),
      datos,
    });
    return id;
  }
}

import { Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';

import { BaseDatos } from '../../../plataforma/bd/bd.module.js';
import {
  hashEvento,
  HASH_INICIAL,
  type ResultadoVerificacion,
  verificarCadena,
} from '../dominio/cadena.js';
import {
  guardarSellos,
  leerPendientes,
  leerSellados,
  listarTenants,
  type Sello,
  ultimoSellado,
} from '../infra/consultas.js';

const LOTE = 1000;

@Injectable()
export class SelladoService {
  constructor(private readonly bd: BaseDatos) {}

  /** Ids de todos los tenants (para el job de sellado). */
  listarTenants(): Promise<string[]> {
    return this.bd.conTransaccionSinTenant(listarTenants);
  }

  /** Encadena hasta 1000 eventos pendientes del tenant. Devuelve cuántos selló. */
  sellarPendientes(tenantId: string): Promise<number> {
    return this.bd.conTransaccionDe(tenantId, async (tx) => {
      // un solo sellador por tenant a la vez (otra instancia del worker espera aquí)
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${`auditoria.sellar:${tenantId}`}))`,
      );
      const previo = await ultimoSellado(tx, tenantId);
      const pendientes = await leerPendientes(tx, tenantId, LOTE);
      let { secuencia, hash } = previo ?? { secuencia: 0, hash: HASH_INICIAL };
      const sellos: Sello[] = pendientes.map(({ oc, ...e }) => {
        const hashPrevio = hash;
        hash = hashEvento(hashPrevio, e);
        secuencia += 1;
        return { id: e.id, oc, secuencia, hashPrevio, hash };
      });
      if (sellos.length) await guardarSellos(tx, tenantId, sellos);
      return sellos.length;
    });
  }

  /** Recorre la cadena del tenant por secuencia y recalcula cada hash. */
  verificarCadena(tenantId: string): Promise<ResultadoVerificacion> {
    return this.bd.conTransaccionDe(tenantId, (tx) =>
      verificarCadena((desde, limite) => leerSellados(tx, tenantId, desde, limite)),
    );
  }
}

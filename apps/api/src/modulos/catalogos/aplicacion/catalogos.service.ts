import { Injectable } from '@nestjs/common';
import { type CategoriaFiscal, type Dinero, type Moneda } from '@medic/shared';
import { and, eq, gte, isNull, lte, or } from 'drizzle-orm';

import { BaseDatos } from '../../../plataforma/bd/bd.module.js';
import { listaPrecio, precio, tasaImpuesto as tasa } from '../infra/tablas.js';
import {
  type PrecioCandidato,
  resolverPrecio,
  type TasaAplicable,
  type TasaCandidata,
  tasaImpuesto,
} from '../dominio/precios.js';

/** `fecha` es 'YYYY-MM-DD' (día civil en la zona de la sede). */
@Injectable()
export class CatalogosService {
  constructor(private readonly bd: BaseDatos) {}

  /** Precio vigente más específico del servicio en la lista, o null si no hay. */
  precioDe(p: {
    listaPrecioId: string;
    servicioId: string;
    medicoId?: string | null | undefined;
    sedeId?: string | null | undefined;
    fecha: string;
  }): Promise<Dinero | null> {
    return this.bd.conTransaccion(async (tx) => {
      const candidatos = await tx
        .select({
          servicioId: precio.servicioId,
          medicoId: precio.medicoId,
          sedeId: precio.sedeId,
          monto: precio.monto,
          moneda: listaPrecio.moneda,
          vigenteDesde: precio.vigenteDesde,
          vigenteHasta: precio.vigenteHasta,
        })
        .from(precio)
        .innerJoin(listaPrecio, eq(listaPrecio.id, precio.listaPrecioId))
        .where(
          and(
            eq(precio.listaPrecioId, p.listaPrecioId),
            eq(precio.servicioId, p.servicioId),
            lte(precio.vigenteDesde, p.fecha),
            or(isNull(precio.vigenteHasta), gte(precio.vigenteHasta, p.fecha)),
          ),
        );
      return resolverPrecio(
        candidatos.map((c) => ({ ...c, moneda: c.moneda as Moneda })) satisfies PrecioCandidato[],
        p,
      );
    });
  }

  /** Tasa de impuesto vigente para la sede y categoría fiscal, o null si no hay. */
  tasaDe(p: {
    sedeId: string;
    categoriaFiscal: CategoriaFiscal;
    fecha: string;
  }): Promise<TasaAplicable | null> {
    return this.bd.conTransaccion(async (tx) => {
      const candidatas = await tx
        .select({
          sedeId: tasa.sedeId,
          categoriaFiscal: tasa.categoriaFiscal,
          tipoFactor: tasa.tipoFactor,
          tasa: tasa.tasa,
          vigenteDesde: tasa.vigenteDesde,
          vigenteHasta: tasa.vigenteHasta,
        })
        .from(tasa)
        .where(
          and(
            eq(tasa.impuesto, 'IVA'), // único impuesto por ahora
            eq(tasa.categoriaFiscal, p.categoriaFiscal),
            lte(tasa.vigenteDesde, p.fecha),
            or(isNull(tasa.vigenteHasta), gte(tasa.vigenteHasta, p.fecha)),
          ),
        );
      return tasaImpuesto(candidatas as TasaCandidata[], p);
    });
  }
}

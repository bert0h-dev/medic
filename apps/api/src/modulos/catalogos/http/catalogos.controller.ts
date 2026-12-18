import { Controller, Get, Query } from '@nestjs/common';
import { aCadena, fechaLocal, ZONA_SEDE_PREDETERMINADA } from '@medic/shared';
import { asc, eq } from 'drizzle-orm';
import { ClsService } from 'nestjs-cls';
import { z } from 'zod';

import { BaseDatos } from '../../../plataforma/bd/bd.module.js';
import { type ContextoPeticion } from '../../../plataforma/contexto/contexto.module.js';
import { RequierePermiso } from '../../identidad/index.js';
import { sede } from '../../organizacion/index.js';
import { CatalogosService } from '../aplicacion/catalogos.service.js';
import { listaPrecio, servicio } from '../infra/tablas.js';

const esquemaPrecio = z.object({
  servicioId: z.uuid(),
  listaPrecioId: z.uuid(),
  medicoId: z.uuid().optional(),
  sedeId: z.uuid().optional(),
  fecha: z.iso.date().optional(),
});

@Controller('catalogos')
export class CatalogosController {
  constructor(
    private readonly bd: BaseDatos,
    private readonly servicio: CatalogosService,
    private readonly cls: ClsService<ContextoPeticion>,
  ) {}

  @Get('servicios')
  @RequierePermiso('catalogos.servicio.leer')
  servicios() {
    return this.bd.conTransaccion((tx) =>
      tx
        .select({
          id: servicio.id,
          codigo: servicio.codigo,
          nombreEs: servicio.nombreEs,
          nombreEn: servicio.nombreEn,
          tipo: servicio.tipo,
          agendable: servicio.agendable,
          duracionMin: servicio.duracionMin,
          categoriaFiscal: servicio.categoriaFiscal,
          activo: servicio.activo,
        })
        .from(servicio)
        .orderBy(asc(servicio.codigo)),
    );
  }

  @Get('listas-precio')
  @RequierePermiso('catalogos.precio.leer')
  listasPrecio() {
    return this.bd.conTransaccion((tx) =>
      tx
        .select({
          id: listaPrecio.id,
          codigo: listaPrecio.codigo,
          nombre: listaPrecio.nombre,
          moneda: listaPrecio.moneda,
          esDefault: listaPrecio.esDefault,
          activa: listaPrecio.activa,
        })
        .from(listaPrecio)
        .orderBy(asc(listaPrecio.codigo)),
    );
  }

  /** Sin precio aplicable devuelve `{ precio: null }`. */
  @Get('precio')
  @RequierePermiso('catalogos.precio.leer')
  async precio(@Query() query: unknown) {
    const q = esquemaPrecio.parse(query); // ZodError -> 400 VALIDACION
    const fecha = q.fecha ?? (await this.hoyEnLaSede());
    const resultado = await this.servicio.precioDe({ ...q, fecha });
    return { fecha, precio: resultado && { monto: aCadena(resultado), moneda: resultado.moneda } };
  }

  private async hoyEnLaSede(): Promise<string> {
    const sedeId = this.cls.get('sedeActivaId');
    const [fila] = sedeId
      ? await this.bd.conTransaccion((tx) =>
          tx.select({ zona: sede.zonaHoraria }).from(sede).where(eq(sede.id, sedeId)),
        )
      : [];
    return fechaLocal(new Date(), fila?.zona ?? ZONA_SEDE_PREDETERMINADA);
  }
}

import { Controller, Get } from '@nestjs/common';
import { asc } from 'drizzle-orm';

import { BaseDatos } from '../../../plataforma/bd/bd.module.js';
import { RequierePermiso } from '../../identidad/index.js';
import { sede } from '../infra/tablas.js';

@Controller('sedes')
export class SedesController {
  constructor(private readonly bd: BaseDatos) {}

  @Get()
  @RequierePermiso('organizacion.sede.administrar')
  listar() {
    // RLS limita al tenant de la sesión
    return this.bd.conTransaccion((tx) =>
      tx
        .select({
          id: sede.id,
          codigo: sede.codigo,
          nombre: sede.nombre,
          zonaHoraria: sede.zonaHoraria,
          monedaBase: sede.monedaBase,
          activa: sede.activa,
        })
        .from(sede)
        .orderBy(asc(sede.codigo)),
    );
  }
}

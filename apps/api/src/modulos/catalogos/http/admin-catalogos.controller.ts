import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import {
  esquemaCambiarPrecio,
  esquemaCerrarVigencia,
  esquemaEspecialidadCrear,
  esquemaEspecialidadEditar,
  esquemaFiltroPrecios,
  esquemaListaPrecioCrear,
  esquemaListaPrecioEditar,
  esquemaPrecioCrear,
  esquemaServicioCrear,
  esquemaServicioEditar,
  esquemaTasaCrear,
} from '@medic/shared';
import { z } from 'zod';

import { RequierePermiso } from '../../identidad/index.js';
import { AdminCatalogosService } from '../aplicacion/admin-catalogos.service.js';

const id = (v: string) => z.uuid().parse(v); // ZodError -> 400 VALIDACION
const filtroActivo = z.object({ activo: z.enum(['true', 'false']).optional() });

/** Escritura de catálogos. Nada se borra: `activo` o cierre de vigencia. Las lecturas simples siguen en CatalogosController. */
@Controller('catalogos')
export class AdminCatalogosController {
  constructor(private readonly admin: AdminCatalogosService) {}

  // especialidades y servicios
  @Get('especialidades')
  @RequierePermiso('catalogos.servicio.leer')
  especialidades() {
    return this.admin.listarEspecialidades();
  }

  @Post('especialidades')
  @RequierePermiso('catalogos.servicio.administrar')
  crearEspecialidad(@Body() c: unknown) {
    return this.admin.crearEspecialidad(esquemaEspecialidadCrear.parse(c));
  }

  @Patch('especialidades/:id')
  @RequierePermiso('catalogos.servicio.administrar')
  editarEspecialidad(@Param('id') i: string, @Body() c: unknown) {
    return this.admin.editarEspecialidad(id(i), esquemaEspecialidadEditar.parse(c));
  }

  @Get('servicios')
  @RequierePermiso('catalogos.servicio.leer')
  servicios(@Query() q: unknown) {
    const { activo } = filtroActivo.parse(q);
    return this.admin.listarServicios(activo === undefined ? undefined : activo === 'true');
  }

  @Post('servicios')
  @RequierePermiso('catalogos.servicio.administrar')
  crearServicio(@Body() c: unknown) {
    return this.admin.crearServicio(esquemaServicioCrear.parse(c));
  }

  @Patch('servicios/:id')
  @RequierePermiso('catalogos.servicio.administrar')
  editarServicio(@Param('id') i: string, @Body() c: unknown) {
    return this.admin.editarServicio(id(i), esquemaServicioEditar.parse(c));
  }

  @Post('servicios/:id/activar')
  @HttpCode(200)
  @RequierePermiso('catalogos.servicio.administrar')
  activarServicio(@Param('id') i: string) {
    return this.admin.cambiarEstadoServicio(id(i), true);
  }

  @Post('servicios/:id/desactivar')
  @HttpCode(200)
  @RequierePermiso('catalogos.servicio.administrar')
  desactivarServicio(@Param('id') i: string) {
    return this.admin.cambiarEstadoServicio(id(i), false);
  }

  // listas de precio
  @Get('listas-precio')
  @RequierePermiso('catalogos.precio.leer')
  listas() {
    return this.admin.listarListas();
  }

  @Post('listas-precio')
  @RequierePermiso('catalogos.precio.administrar')
  crearLista(@Body() c: unknown) {
    return this.admin.crearLista(esquemaListaPrecioCrear.parse(c));
  }

  @Patch('listas-precio/:id')
  @RequierePermiso('catalogos.precio.administrar')
  editarLista(@Param('id') i: string, @Body() c: unknown) {
    return this.admin.editarLista(id(i), esquemaListaPrecioEditar.parse(c));
  }

  @Post('listas-precio/:id/default')
  @HttpCode(200)
  @RequierePermiso('catalogos.precio.administrar')
  listaDefault(@Param('id') i: string) {
    return this.admin.marcarListaDefault(id(i));
  }

  // precios
  @Get('precios')
  @RequierePermiso('catalogos.precio.leer')
  precios(@Query() q: unknown) {
    return this.admin.listarPrecios(esquemaFiltroPrecios.parse(q));
  }

  @Post('precios')
  @RequierePermiso('catalogos.precio.administrar')
  crearPrecio(@Body() c: unknown) {
    return this.admin.crearPrecio(esquemaPrecioCrear.parse(c));
  }

  @Post('precios/cambiar')
  @HttpCode(200)
  @RequierePermiso('catalogos.precio.administrar')
  cambiarPrecio(@Body() c: unknown) {
    return this.admin.cambiarPrecio(esquemaCambiarPrecio.parse(c));
  }

  @Post('precios/:id/cerrar')
  @HttpCode(200)
  @RequierePermiso('catalogos.precio.administrar')
  cerrarPrecio(@Param('id') i: string, @Body() c: unknown) {
    return this.admin.cerrarPrecio(id(i), esquemaCerrarVigencia.parse(c).hasta);
  }

  // tasas de impuesto
  @Get('tasas-impuesto')
  @RequierePermiso('catalogos.impuesto.administrar')
  tasas() {
    return this.admin.listarTasas();
  }

  @Post('tasas-impuesto')
  @RequierePermiso('catalogos.impuesto.administrar')
  crearTasa(@Body() c: unknown) {
    return this.admin.crearTasa(esquemaTasaCrear.parse(c));
  }

  @Post('tasas-impuesto/:id/cerrar')
  @HttpCode(200)
  @RequierePermiso('catalogos.impuesto.administrar')
  cerrarTasa(@Param('id') i: string, @Body() c: unknown) {
    return this.admin.cerrarTasa(id(i), esquemaCerrarVigencia.parse(c).hasta);
  }
}

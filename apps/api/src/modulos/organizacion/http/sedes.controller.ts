import { Body, Controller, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import {
  esquemaAreaCrear,
  esquemaAreaEditar,
  esquemaRecursoCrear,
  esquemaRecursoEditar,
  esquemaSedeCrear,
  esquemaSedeEditar,
} from '@medic/shared';
import { z } from 'zod';

import { RequierePermiso } from '../../identidad/index.js';
import { OrganizacionService } from '../aplicacion/organizacion.service.js';

const id = (v: string) => z.uuid().parse(v); // ZodError -> 400 VALIDACION

/** Administración de sedes, áreas y recursos (consultorios, equipos, salas). Nada se borra. */
@Controller('sedes')
export class SedesController {
  constructor(private readonly org: OrganizacionService) {}

  @Get()
  @RequierePermiso('organizacion.sede.administrar')
  listar() {
    return this.org.listarSedes(); // incluye inactivas
  }

  @Post()
  @RequierePermiso('organizacion.sede.administrar')
  crear(@Body() cuerpo: unknown) {
    return this.org.crearSede(esquemaSedeCrear.parse(cuerpo));
  }

  @Get(':id')
  @RequierePermiso('organizacion.sede.administrar')
  obtener(@Param('id') sedeId: string) {
    return this.org.obtenerSede(id(sedeId));
  }

  @Patch(':id')
  @RequierePermiso('organizacion.sede.administrar')
  editar(@Param('id') sedeId: string, @Body() cuerpo: unknown) {
    return this.org.editarSede(id(sedeId), esquemaSedeEditar.parse(cuerpo));
  }

  @Post(':id/activar')
  @HttpCode(200)
  @RequierePermiso('organizacion.sede.administrar')
  activar(@Param('id') sedeId: string) {
    return this.org.cambiarEstadoSede(id(sedeId), true);
  }

  @Post(':id/desactivar')
  @HttpCode(200)
  @RequierePermiso('organizacion.sede.administrar')
  desactivar(@Param('id') sedeId: string) {
    return this.org.cambiarEstadoSede(id(sedeId), false);
  }

  @Get(':sedeId/areas')
  @RequierePermiso('organizacion.recurso.administrar')
  areas(@Param('sedeId') sedeId: string) {
    return this.org.listarAreas(id(sedeId));
  }

  @Post(':sedeId/areas')
  @RequierePermiso('organizacion.recurso.administrar')
  crearArea(@Param('sedeId') sedeId: string, @Body() cuerpo: unknown) {
    return this.org.crearArea(id(sedeId), esquemaAreaCrear.parse(cuerpo));
  }

  @Patch(':sedeId/areas/:areaId')
  @RequierePermiso('organizacion.recurso.administrar')
  editarArea(
    @Param('sedeId') sedeId: string,
    @Param('areaId') areaId: string,
    @Body() cuerpo: unknown,
  ) {
    return this.org.editarArea(id(sedeId), id(areaId), esquemaAreaEditar.parse(cuerpo));
  }

  @Get(':sedeId/recursos')
  @RequierePermiso('organizacion.recurso.administrar')
  recursos(@Param('sedeId') sedeId: string) {
    return this.org.listarRecursos(id(sedeId));
  }

  @Post(':sedeId/recursos')
  @RequierePermiso('organizacion.recurso.administrar')
  crearRecurso(@Param('sedeId') sedeId: string, @Body() cuerpo: unknown) {
    return this.org.crearRecurso(id(sedeId), esquemaRecursoCrear.parse(cuerpo));
  }

  @Patch(':sedeId/recursos/:recursoId')
  @RequierePermiso('organizacion.recurso.administrar')
  editarRecurso(
    @Param('sedeId') sedeId: string,
    @Param('recursoId') recursoId: string,
    @Body() cuerpo: unknown,
  ) {
    return this.org.editarRecurso(id(sedeId), id(recursoId), esquemaRecursoEditar.parse(cuerpo));
  }
}

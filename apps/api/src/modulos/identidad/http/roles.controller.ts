import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import {
  esquemaCrearRol,
  esquemaEditarRol,
  type PermisoCatalogo,
  type RolAdmin,
} from '@medic/shared';
import { z } from 'zod';

import { RolesService } from '../aplicacion/roles.service.js';
import { RequierePermiso } from './requiere-permiso.js';

@Controller()
export class RolesController {
  constructor(private readonly roles: RolesService) {}

  @Get('permisos')
  @RequierePermiso('identidad.rol.leer')
  permisos(): Promise<PermisoCatalogo[]> {
    return this.roles.catalogo();
  }

  @Get('roles')
  @RequierePermiso('identidad.rol.leer')
  listar(): Promise<RolAdmin[]> {
    return this.roles.listar();
  }

  @Post('roles')
  @RequierePermiso('identidad.rol.administrar')
  crear(@Body() cuerpo: unknown): Promise<RolAdmin> {
    return this.roles.crear(esquemaCrearRol.parse(cuerpo));
  }

  @Patch('roles/:id')
  @RequierePermiso('identidad.rol.administrar')
  editar(@Param('id') id: string, @Body() cuerpo: unknown): Promise<RolAdmin> {
    return this.roles.editar(z.uuid().parse(id), esquemaEditarRol.parse(cuerpo));
  }
}

import { Body, Controller, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import {
  esquemaAsignarRoles,
  esquemaCrearUsuario,
  esquemaEditarUsuario,
  esquemaListarUsuarios,
  type PaginaUsuarios,
  type UsuarioAdmin,
  type UsuarioConContrasenaTemporal,
} from '@medic/shared';
import { z } from 'zod';

import { UsuariosService } from '../aplicacion/usuarios.service.js';
import { RequierePermiso } from './requiere-permiso.js';

const id = (valor: string): string => z.uuid().parse(valor); // ZodError -> 400 VALIDACION

@Controller('usuarios')
export class UsuariosController {
  constructor(private readonly usuarios: UsuariosService) {}

  @Get()
  @RequierePermiso('identidad.usuario.leer')
  listar(@Query() query: unknown): Promise<PaginaUsuarios> {
    return this.usuarios.listar(esquemaListarUsuarios.parse(query));
  }

  @Get(':id')
  @RequierePermiso('identidad.usuario.leer')
  obtener(@Param('id') param: string): Promise<UsuarioAdmin> {
    return this.usuarios.obtener(id(param));
  }

  /** La respuesta lleva la contraseña temporal: se muestra una sola vez. */
  @Post()
  @RequierePermiso('identidad.usuario.crear')
  crear(@Body() cuerpo: unknown): Promise<UsuarioConContrasenaTemporal> {
    return this.usuarios.crear(esquemaCrearUsuario.parse(cuerpo));
  }

  @Patch(':id')
  @RequierePermiso('identidad.usuario.editar')
  editar(@Param('id') param: string, @Body() cuerpo: unknown): Promise<UsuarioAdmin> {
    return this.usuarios.editar(id(param), esquemaEditarUsuario.parse(cuerpo));
  }

  @Put(':id/roles')
  @RequierePermiso('identidad.usuario.editar')
  asignarRoles(@Param('id') param: string, @Body() cuerpo: unknown): Promise<UsuarioAdmin> {
    return this.usuarios.asignarRoles(id(param), esquemaAsignarRoles.parse(cuerpo).roles);
  }

  @Post(':id/bloquear')
  @HttpCode(200)
  @RequierePermiso('identidad.usuario.bloquear')
  bloquear(@Param('id') param: string): Promise<UsuarioAdmin> {
    return this.usuarios.bloquearUsuario(id(param));
  }

  @Post(':id/desbloquear')
  @HttpCode(200)
  @RequierePermiso('identidad.usuario.bloquear')
  desbloquear(@Param('id') param: string): Promise<UsuarioAdmin> {
    return this.usuarios.desbloquear(id(param));
  }

  @Post(':id/restablecer-contrasena')
  @HttpCode(200)
  @RequierePermiso('identidad.usuario.editar')
  restablecerContrasena(@Param('id') param: string): Promise<UsuarioConContrasenaTemporal> {
    return this.usuarios.restablecerContrasena(id(param));
  }

  @Post(':id/restablecer-2fa')
  @HttpCode(200)
  @RequierePermiso('identidad.usuario.editar')
  restablecer2fa(@Param('id') param: string): Promise<UsuarioAdmin> {
    return this.usuarios.restablecer2fa(id(param));
  }
}

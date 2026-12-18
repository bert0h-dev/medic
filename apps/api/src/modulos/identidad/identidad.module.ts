import { type MiddlewareConsumer, Module, type NestModule, RequestMethod } from '@nestjs/common';

import { APP_GUARD } from '@nestjs/core';

import { AuditoriaModule } from '../auditoria/index.js';
import { AuthService } from './aplicacion/auth.service.js';
import { SegundoFactorService } from './aplicacion/segundo-factor.service.js';
import { PermisosService } from './aplicacion/permisos.service.js';
import { RolesService } from './aplicacion/roles.service.js';
import { UsuariosService } from './aplicacion/usuarios.service.js';
import { SesionesService } from './aplicacion/sesiones.service.js';
import { AccesoGuard } from './http/acceso.guard.js';
import { AuthController } from './http/auth.controller.js';
import { RolesController } from './http/roles.controller.js';
import { UsuariosController } from './http/usuarios.controller.js';
import { SesionMiddleware } from './http/sesion.middleware.js';

@Module({
  imports: [AuditoriaModule],
  controllers: [AuthController, UsuariosController, RolesController],
  providers: [
    AuthService,
    SegundoFactorService,
    SesionesService,
    PermisosService,
    UsuariosService,
    RolesService,
    { provide: APP_GUARD, useClass: AccesoGuard },
  ],
  exports: [PermisosService],
})
export class IdentidadModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    // Todas las rutas; se registra después del middleware de CLS (ContextoModule va antes en AppModule)
    consumer.apply(SesionMiddleware).forRoutes({ path: '*path', method: RequestMethod.ALL });
  }
}

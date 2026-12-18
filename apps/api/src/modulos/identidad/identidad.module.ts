import { type MiddlewareConsumer, Module, type NestModule, RequestMethod } from '@nestjs/common';

import { AuthService } from './aplicacion/auth.service.js';
import { SegundoFactorService } from './aplicacion/segundo-factor.service.js';
import { SesionesService } from './aplicacion/sesiones.service.js';
import { AuthController } from './http/auth.controller.js';
import { SesionMiddleware } from './http/sesion.middleware.js';
import { SesionRequerida } from './http/sesion-requerida.guard.js';

@Module({
  controllers: [AuthController],
  providers: [AuthService, SegundoFactorService, SesionesService, SesionRequerida],
  exports: [SesionRequerida],
})
export class IdentidadModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    // Todas las rutas; se registra después del middleware de CLS (ContextoModule va antes en AppModule)
    consumer.apply(SesionMiddleware).forRoutes({ path: '*path', method: RequestMethod.ALL });
  }
}

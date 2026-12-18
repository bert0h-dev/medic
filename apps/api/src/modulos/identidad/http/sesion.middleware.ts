import { Inject, Injectable, type NestMiddleware } from '@nestjs/common';
import { fastifyCookie } from '@fastify/cookie';
import { type IncomingMessage } from 'node:http';
import { type Redis } from 'ioredis';
import { ClsService } from 'nestjs-cls';

import { type Config } from '../../../plataforma/config/config.js';
import { CONFIG } from '../../../plataforma/config/configuracion.module.js';
import { REDIS } from '../../../plataforma/conexiones/conexiones.module.js';
import { type ContextoPeticion } from '../../../plataforma/contexto/contexto.module.js';
import { limitarPeticiones } from '../../../plataforma/http/limite-peticiones.js';
import { PermisosService } from '../aplicacion/permisos.service.js';
import { SesionesService } from '../aplicacion/sesiones.service.js';

export const COOKIE_SESION = 'sesion';
const LIMITE_API_POR_SESION = 300;

/**
 * Resuelve la sesión de la cookie y fija tenant/usuario/idioma en el contexto. Una sesión ausente o
 * inválida no falla aquí (hay rutas públicas): `AccesoGuard` lo exige en las protegidas.
 * Debe correr después del middleware de CLS.
 */
@Injectable()
export class SesionMiddleware implements NestMiddleware {
  constructor(
    private readonly sesiones: SesionesService,
    private readonly permisos: PermisosService,
    private readonly cls: ClsService<ContextoPeticion>,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(CONFIG) private readonly config: Config,
  ) {}

  async use(req: IncomingMessage, _res: unknown, next: (error?: unknown) => void): Promise<void> {
    try {
      const token = fastifyCookie.parse(req.headers.cookie ?? '')[COOKIE_SESION];
      const datos = token ? await this.sesiones.resolver(token) : null;
      if (token && datos) {
        // shortcut: ventana fija de 60 s, ver limitarPeticiones
        await limitarPeticiones(
          this.redis,
          `${this.config.redis.prefijo}:limite:api:${datos.sesionId}`,
          LIMITE_API_POR_SESION,
        );
        this.cls.set('tenantId', datos.tenantId);
        this.cls.set('usuarioId', datos.usuarioId);
        this.cls.set('sesionId', datos.sesionId);
        this.cls.set('segundoFactorPendiente', datos.segundoFactorPendiente);
        this.cls.set('idioma', datos.idioma);
        if (!datos.segundoFactorPendiente)
          this.permisos.fijarEnContexto(await this.permisos.cargar(token, datos));
        await this.sesiones.registrarActividad(token, datos);
      }
      next();
    } catch (error) {
      next(error);
    }
  }
}

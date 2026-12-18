import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { type FastifyReply, type FastifyRequest } from 'fastify';
import { ClsService } from 'nestjs-cls';
import { esquemaCambiarContrasena, type PasoPendiente } from '@medic/shared';
import { z } from 'zod';

import { Publica } from '../../../plataforma/http/publica.js';
import { type ContextoPeticion } from '../../../plataforma/contexto/contexto.module.js';
import { ErrorNegocio } from '../../../plataforma/errores/error-negocio.js';
import {
  AuthService,
  esquemaLogin,
  type CuerpoYo,
  type SegundoFactor,
  type UsuarioPublico,
} from '../aplicacion/auth.service.js';
import {
  esquemaVerificar,
  type SalidaVerificar,
  SegundoFactorService,
} from '../aplicacion/segundo-factor.service.js';
import { type AccesoEfectivo, PermisosService } from '../aplicacion/permisos.service.js';
import { COOKIE_SESION } from './sesion.middleware.js';
import { SesionPendientePermitida } from './sesion-pendiente-permitida.js';

const esquemaSedeActiva = z.object({ sedeId: z.uuid() });

const OPCIONES_COOKIE = {
  httpOnly: true,
  secure: true,
  sameSite: 'strict',
  path: '/api',
} as const; // sin maxAge: cookie de sesión del navegador

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly segundoFactor: SegundoFactorService,
    private readonly permisos: PermisosService,
    private readonly cls: ClsService<ContextoPeticion>,
  ) {}

  @Post('login')
  @Publica()
  @HttpCode(200)
  async login(
    @Body() cuerpo: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) res: FastifyReply,
  ): Promise<{
    usuario: UsuarioPublico;
    segundoFactor: SegundoFactor;
    pasoPendiente: PasoPendiente;
  }> {
    const entrada = esquemaLogin.parse(cuerpo); // ZodError -> 400 VALIDACION
    const { token, usuario, segundoFactor, pasoPendiente } = await this.auth.login(entrada, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
    void res.setCookie(COOKIE_SESION, token, OPCIONES_COOKIE);
    return { usuario, segundoFactor, pasoPendiente };
  }

  /** Con sesión pendiente (contraseña temporal) o completa (cambio voluntario). */
  @Post('contrasena')
  @HttpCode(200)
  @SesionPendientePermitida()
  async cambiarContrasena(
    @Body() cuerpo: unknown,
  ): Promise<{ pasoPendiente: PasoPendiente | null }> {
    const entrada = esquemaCambiarContrasena.parse(cuerpo);
    const sesionId = this.cls.get('sesionId');
    if (!sesionId) throw new ErrorNegocio('NO_AUTENTICADO', 401);
    return this.auth.cambiarContrasena(
      {
        usuarioId: this.usuarioId(),
        sesionId,
        pendiente: this.cls.get('segundoFactorPendiente') === true,
      },
      entrada,
    );
  }

  @Post('2fa/configurar')
  @HttpCode(200)
  @SesionPendientePermitida()
  async configurar2fa(): Promise<{ uri: string }> {
    return this.segundoFactor.configurar(this.usuarioConSesionPendiente());
  }

  @Post('2fa/verificar')
  @HttpCode(200)
  @SesionPendientePermitida()
  async verificar2fa(
    @Body() cuerpo: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) res: FastifyReply,
  ): Promise<SalidaVerificar> {
    const { codigo } = esquemaVerificar.parse(cuerpo);
    const usuarioId = this.usuarioConSesionPendiente();
    const token = req.cookies[COOKIE_SESION];
    const sesionId = this.cls.get('sesionId');
    if (!token || !sesionId) throw new ErrorNegocio('NO_AUTENTICADO', 401);
    const { tokenNuevo, salida } = await this.segundoFactor.verificar(codigo, {
      usuarioId,
      sesionId,
      token,
    });
    void res.setCookie(COOKIE_SESION, tokenNuevo, OPCIONES_COOKIE);
    return salida;
  }

  @Post('logout')
  @HttpCode(204)
  @SesionPendientePermitida()
  async logout(
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) res: FastifyReply,
  ): Promise<void> {
    const token = req.cookies[COOKIE_SESION];
    const sesionId = this.cls.get('sesionId');
    if (!token || !sesionId) throw new ErrorNegocio('NO_AUTENTICADO', 401);
    await this.auth.logout(token, sesionId);
    void res.clearCookie(COOKIE_SESION, OPCIONES_COOKIE);
  }

  /** Solo sesión completa: sin @RequierePermiso. */
  @Get('yo')
  async yo(): Promise<CuerpoYo> {
    return this.auth.yo(this.usuarioId(), this.accesoDelContexto());
  }

  @Post('sede-activa')
  @HttpCode(200)
  async sedeActiva(@Body() cuerpo: unknown, @Req() req: FastifyRequest): Promise<CuerpoYo> {
    const { sedeId } = esquemaSedeActiva.parse(cuerpo);
    const token = req.cookies[COOKIE_SESION];
    if (!token) throw new ErrorNegocio('NO_AUTENTICADO', 401);
    const acceso = await this.permisos.cambiarSede(token, sedeId);
    return this.auth.yo(this.usuarioId(), acceso);
  }

  private usuarioId(): string {
    const usuarioId = this.cls.get('usuarioId');
    if (!usuarioId) throw new ErrorNegocio('NO_AUTENTICADO', 401);
    return usuarioId;
  }

  private accesoDelContexto(): AccesoEfectivo {
    return {
      sedeActivaId: this.cls.get('sedeActivaId') ?? null,
      // el guard global garantiza sesión completa, por tanto el middleware ya los fijó
      sedesPermitidas: this.cls.get('sedesPermitidas'),
      permisos: this.cls.get('permisos'),
      roles: this.cls.get('roles'),
      descuentoMaxPct: this.cls.get('descuentoMaxPct'),
    };
  }

  /** Las rutas del 2FA solo aplican mientras el segundo factor está pendiente. */
  private usuarioConSesionPendiente(): string {
    const usuarioId = this.cls.get('usuarioId');
    if (!usuarioId) throw new ErrorNegocio('NO_AUTENTICADO', 401);
    if (!this.cls.get('segundoFactorPendiente')) throw new ErrorNegocio('CONFLICTO', 409);
    return usuarioId;
  }
}

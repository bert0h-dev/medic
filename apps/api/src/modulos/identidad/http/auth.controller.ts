import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import { type FastifyReply, type FastifyRequest } from 'fastify';
import { ClsService } from 'nestjs-cls';

import { type ContextoPeticion } from '../../../plataforma/contexto/contexto.module.js';
import { ErrorNegocio } from '../../../plataforma/errores/error-negocio.js';
import { AuthService, esquemaLogin, type UsuarioPublico } from '../aplicacion/auth.service.js';
import { COOKIE_SESION } from './sesion.middleware.js';
import { SesionRequerida } from './sesion-requerida.guard.js';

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
    private readonly cls: ClsService<ContextoPeticion>,
  ) {}

  @Post('login')
  @HttpCode(200)
  async login(
    @Body() cuerpo: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) res: FastifyReply,
  ): Promise<{ usuario: UsuarioPublico }> {
    const entrada = esquemaLogin.parse(cuerpo); // ZodError -> 400 VALIDACION
    const { token, usuario } = await this.auth.login(entrada, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
    void res.setCookie(COOKIE_SESION, token, OPCIONES_COOKIE);
    return { usuario };
  }

  @Post('logout')
  @HttpCode(204)
  @UseGuards(SesionRequerida)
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

  @Get('yo')
  @UseGuards(SesionRequerida)
  async yo(): Promise<{ usuario: UsuarioPublico }> {
    const usuarioId = this.cls.get('usuarioId');
    if (!usuarioId) throw new ErrorNegocio('NO_AUTENTICADO', 401);
    return { usuario: await this.auth.yo(usuarioId) };
  }
}

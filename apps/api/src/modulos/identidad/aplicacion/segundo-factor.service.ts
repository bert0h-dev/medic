import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { type Redis } from 'ioredis';
import { z } from 'zod';

import { BaseDatos } from '../../../plataforma/bd/bd.module.js';
import { type Config } from '../../../plataforma/config/config.js';
import { CONFIG } from '../../../plataforma/config/configuracion.module.js';
import { REDIS } from '../../../plataforma/conexiones/conexiones.module.js';
import { ErrorNegocio } from '../../../plataforma/errores/error-negocio.js';
import { limitarPeticiones } from '../../../plataforma/http/limite-peticiones.js';
import { AuditoriaService } from '../../auditoria/index.js';
import { minutosDeBloqueo, registrarFallo } from '../dominio/bloqueo.js';
import { generarCodigos, hashDeCodigo } from '../dominio/codigos-recuperacion.js';
import { cifrar, descifrar } from '../infra/cifrado-totp.js';
import { sesion, usuario } from '../infra/tablas.js';
import { nuevoSecreto, uriOtpauth, verificarTotp } from '../infra/totp.js';
import { aPublico, type UsuarioPublico } from './auth.service.js';
import { generarToken, SesionesService } from './sesiones.service.js';

// TOTP de 6 dígitos o código de recuperación (16 caracteres + guion), con margen para espacios
export const esquemaVerificar = z.object({ codigo: z.string().trim().min(1).max(32) });

const LIMITE_VERIFICAR_POR_SESION = 5;

type Resultado =
  | { tipo: 'ok'; tokenNuevo: string; tokenNuevoHash: string; salida: SalidaVerificar }
  | { tipo: 'invalido' }
  | { tipo: 'bloqueada'; minutos: number }
  | { tipo: 'sin-secreto' };

export interface SalidaVerificar {
  usuario: UsuarioPublico;
  /** Solo al activar el 2FA y una única vez. */
  codigosRecuperacion?: string[];
  /** Solo si se entró con un código de recuperación. */
  codigosRestantes?: number;
}

@Injectable()
export class SegundoFactorService {
  constructor(
    private readonly bd: BaseDatos,
    private readonly sesiones: SesionesService,
    private readonly auditoria: AuditoriaService,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(CONFIG) private readonly config: Config,
  ) {}

  /** Genera (o regenera, si el anterior no se confirmó) el secreto y devuelve solo la URI otpauth. */
  async configurar(usuarioId: string): Promise<{ uri: string }> {
    return this.bd.conTransaccion(async (tx) => {
      const [u] = await tx.select().from(usuario).where(eq(usuario.id, usuarioId)).for('update');
      if (u?.estado !== 'activo') throw new ErrorNegocio('NO_AUTENTICADO', 401);
      if (u.debeCambiarContrasena) throw new ErrorNegocio('CAMBIO_CONTRASENA_REQUERIDO', 403);
      if (u.totpActivo) throw new ErrorNegocio('CONFLICTO', 409);
      const secreto = nuevoSecreto();
      await tx
        .update(usuario)
        .set({ totpSecretoCifrado: cifrar(secreto, this.config.totpClaveCifrado) })
        .where(eq(usuario.id, u.id));
      return { uri: uriOtpauth(secreto, u.email) };
    });
  }

  async verificar(
    codigo: string,
    ctx: { usuarioId: string; sesionId: string; token: string },
  ): Promise<{ tokenNuevo: string; salida: SalidaVerificar }> {
    await limitarPeticiones(
      this.redis,
      `${this.config.redis.prefijo}:limite:2fa:${ctx.sesionId}`,
      LIMITE_VERIFICAR_POR_SESION,
    );
    const datos = await this.sesiones.resolver(ctx.token);
    if (!datos) throw new ErrorNegocio('NO_AUTENTICADO', 401);

    // Los fallos deben persistir: la transacción los guarda y el error se lanza después
    const r = await this.intentar(codigo, ctx);
    if (r.tipo === 'bloqueada')
      throw new ErrorNegocio('CUENTA_BLOQUEADA', 423, { minutos: r.minutos });
    if (r.tipo === 'sin-secreto') throw new ErrorNegocio('CONFLICTO', 409);
    if (r.tipo === 'invalido') throw new ErrorNegocio('CODIGO_INVALIDO', 401);

    await this.sesiones.reemplazar(ctx.token, r.tokenNuevoHash, datos);
    return { tokenNuevo: r.tokenNuevo, salida: r.salida };
  }

  private intentar(
    codigo: string,
    ctx: { usuarioId: string; sesionId: string },
  ): Promise<Resultado> {
    return this.bd.conTransaccion(async (tx): Promise<Resultado> => {
      // FOR UPDATE: los intentos concurrentes se serializan (contador y anti-replay)
      const [u] = await tx
        .select()
        .from(usuario)
        .where(eq(usuario.id, ctx.usuarioId))
        .for('update');
      if (u?.estado !== 'activo') throw new ErrorNegocio('NO_AUTENTICADO', 401);
      if (u.debeCambiarContrasena) throw new ErrorNegocio('CAMBIO_CONTRASENA_REQUERIDO', 403);

      const ahora = new Date();
      const minutos = minutosDeBloqueo(u.bloqueadoHasta, ahora);
      if (minutos > 0) return { tipo: 'bloqueada', minutos };

      const clave = this.config.totpClaveCifrado;
      const secreto = u.totpSecretoCifrado ? descifrar(u.totpSecretoCifrado, clave) : null;
      if (!u.totpActivo && !secreto) return { tipo: 'sin-secreto' };

      let paso: number | null = null;
      let restantes: string[] | null = null; // arreglo de hashes tras gastar un código de recuperación
      if (secreto) paso = verificarTotp(secreto, codigo, u.totpUltimoPaso);
      if (paso === null && u.totpActivo) {
        // Código de recuperación: solo con el 2FA ya activo
        const h = hashDeCodigo(codigo);
        const hashes = u.codigosRecuperacionHash ?? [];
        if (hashes.includes(h)) restantes = hashes.filter((x) => x !== h);
      }

      if (paso === null && restantes === null) {
        const fallo = registrarFallo(u.intentosFallidos, ahora);
        await tx
          .update(usuario)
          .set({
            intentosFallidos: fallo.intentosFallidos,
            bloqueadoHasta: fallo.bloqueadoHasta ?? u.bloqueadoHasta,
          })
          .where(eq(usuario.id, u.id));
        await this.auditoria.registrar(tx, {
          accion: '2fa_fallido',
          despues: { intentosFallidos: fallo.intentosFallidos },
        });
        if (fallo.bloqueadoHasta)
          await this.auditoria.registrar(tx, {
            accion: 'login_bloqueado',
            despues: { intentosFallidos: fallo.intentosFallidos, hasta: fallo.bloqueadoHasta },
          });
        return { tipo: 'invalido' };
      }

      const salida: SalidaVerificar = { usuario: aPublico(u) };
      const cambios: Partial<typeof usuario.$inferInsert> = {
        intentosFallidos: 0,
        bloqueadoHasta: null,
        ultimoAccesoEn: ahora,
      };
      if (paso !== null) cambios.totpUltimoPaso = paso;
      if (!u.totpActivo) {
        const codigos = generarCodigos();
        cambios.totpActivo = true;
        cambios.codigosRecuperacionHash = codigos.map(hashDeCodigo);
        salida.codigosRecuperacion = codigos;
      } else if (restantes) {
        cambios.codigosRecuperacionHash = restantes;
        salida.codigosRestantes = restantes.length;
      }
      await tx.update(usuario).set(cambios).where(eq(usuario.id, u.id));

      // ADR-007: el token se rota al cumplir el 2FA
      const { token, tokenHash } = generarToken();
      const [s] = await tx
        .update(sesion)
        .set({ tokenHash, segundoFactorEn: ahora })
        .where(and(eq(sesion.id, ctx.sesionId), eq(sesion.usuarioId, u.id)))
        .returning({ id: sesion.id });
      if (!s) throw new ErrorNegocio('NO_AUTENTICADO', 401);
      // no se guarda ningún dato del factor (ni nombres de columnas con secretos): solo el hecho
      if (!u.totpActivo)
        await this.auditoria.registrar(tx, {
          accion: '2fa_activado',
          despues: { segundoFactor: 'activo' },
        });
      await this.auditoria.registrar(tx, {
        accion: '2fa_verificado',
        despues: { metodo: paso !== null ? 'totp' : 'recuperacion' },
      });
      return { tipo: 'ok', tokenNuevo: token, tokenNuevoHash: tokenHash, salida };
    });
  }
}

import { Inject, Injectable } from '@nestjs/common';
import { type Idioma, type PasoPendiente } from '@medic/shared';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { type Redis } from 'ioredis';
import { z } from 'zod';

import { BaseDatos } from '../../../plataforma/bd/bd.module.js';
import { type Config } from '../../../plataforma/config/config.js';
import { CONFIG } from '../../../plataforma/config/configuracion.module.js';
import { REDIS } from '../../../plataforma/conexiones/conexiones.module.js';
import { ErrorNegocio } from '../../../plataforma/errores/error-negocio.js';
import { limitarPeticiones } from '../../../plataforma/http/limite-peticiones.js';
import { AuditoriaService } from '../../auditoria/index.js';
import { sede, tenant } from '../../organizacion/index.js';
import { minutosDeBloqueo, registrarFallo } from '../dominio/bloqueo.js';
import { motivoDeContrasenaDebil } from '../dominio/politica-contrasena.js';
import { hashearContrasena, verificarContrasena } from '../infra/contrasenas.js';
import { sesion, usuario } from '../infra/tablas.js';
import { type AccesoEfectivo } from './permisos.service.js';
import {
  type DatosSesion,
  EXPIRACION_ABSOLUTA_MS,
  generarToken,
  hashDeToken,
  SesionesService,
} from './sesiones.service.js';

export const esquemaLogin = z.object({
  tenant: z
    .string()
    .trim()
    .toLowerCase()
    .min(1)
    .max(63)
    .regex(/^[a-z0-9-]+$/),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  // tope de longitud: evita usar Argon2 con entradas enormes
  contrasena: z.string().min(1).max(1024),
});
export type EntradaLogin = z.infer<typeof esquemaLogin>;

/** Siguiente paso tras la contraseña: activar el TOTP por primera vez o verificarlo. */
export type SegundoFactor = 'configurar' | 'verificar';

/** Paso previo a la sesión completa; `cambiar_contrasena` va antes que el 2FA. */
const pasoDe = (u: { debeCambiarContrasena: boolean }, sf: SegundoFactor): PasoPendiente =>
  u.debeCambiarContrasena
    ? 'cambiar_contrasena'
    : sf === 'configurar'
      ? 'configurar_2fa'
      : 'verificar_2fa';

export interface UsuarioPublico {
  id: string;
  nombre: string;
  apellidos: string;
  email: string;
  idioma: Idioma;
}

interface SedePublica {
  id: string;
  codigo: string;
  nombre: string;
}

export interface CuerpoYo {
  usuario: UsuarioPublico;
  sedeActiva: SedePublica | null;
  sedes: SedePublica[];
  roles: string[];
  permisos: string[];
  descuentoMaxPct: string;
}

const LIMITE_LOGIN_POR_IP = 10;
const LIMITE_LOGIN_POR_CUENTA = 5;
const LIMITE_CAMBIO_CONTRASENA_POR_SESION = 5;

type ResultadoLogin =
  | {
      tipo: 'ok';
      token: string;
      usuario: UsuarioPublico;
      datos: DatosSesion;
      segundoFactor: SegundoFactor;
      pasoPendiente: PasoPendiente;
    }
  | { tipo: 'credenciales' }
  | { tipo: 'bloqueada'; minutos: number };

@Injectable()
export class AuthService {
  constructor(
    private readonly bd: BaseDatos,
    private readonly sesiones: SesionesService,
    private readonly auditoria: AuditoriaService,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(CONFIG) private readonly config: Config,
  ) {}

  async login(
    entrada: EntradaLogin,
    origen: { ip: string; userAgent: string | undefined },
  ): Promise<{
    token: string;
    usuario: UsuarioPublico;
    segundoFactor: SegundoFactor;
    pasoPendiente: PasoPendiente;
  }> {
    const p = this.config.redis.prefijo;
    // Antes de tocar la contraseña: así un atacante no obtiene intentos de Argon2 gratis
    await limitarPeticiones(this.redis, `${p}:limite:login-ip:${origen.ip}`, LIMITE_LOGIN_POR_IP);
    await limitarPeticiones(
      this.redis,
      // hash: Redis (fuera de México) no debe guardar el correo en claves
      `${p}:limite:login-cuenta:${hashDeToken(`${entrada.tenant}:${entrada.email}`)}`,
      LIMITE_LOGIN_POR_CUENTA,
    );

    // Los fallos deben persistir: la transacción los guarda y el error se lanza después
    const r = await this.intentar(entrada, origen);
    if (r.tipo === 'credenciales') throw new ErrorNegocio('CREDENCIALES_INVALIDAS', 401);
    if (r.tipo === 'bloqueada')
      throw new ErrorNegocio('CUENTA_BLOQUEADA', 423, { minutos: r.minutos });

    await this.sesiones.guardar(hashDeToken(r.token), r.datos);
    return {
      token: r.token,
      usuario: r.usuario,
      segundoFactor: r.segundoFactor,
      pasoPendiente: r.pasoPendiente,
    };
  }

  private intentar(
    entrada: EntradaLogin,
    origen: { ip: string; userAgent: string | undefined },
  ): Promise<ResultadoLogin> {
    return this.bd.conTransaccionSinTenant(async (tx): Promise<ResultadoLogin> => {
      // ADR-011: resolver_slug expone solo el tenant con este slug
      await tx.execute(sql`select set_config('app.tenant_slug', ${entrada.tenant}, true)`);
      const [t] = await tx
        .select({ id: tenant.id, estado: tenant.estado })
        .from(tenant)
        .where(eq(tenant.slug, entrada.tenant));
      if (t?.estado !== 'activo') {
        await verificarContrasena(null, entrada.contrasena); // iguala tiempos
        return { tipo: 'credenciales' };
      }
      await tx.execute(sql`select set_config('app.tenant_id', ${t.id}, true)`);
      // Aún no hay contexto de sesión: el evento lleva tenant y origen explícitos. En el fallo por
      // credenciales no se guarda el correo (ni nada más que el motivo): puede ser de un tercero.
      const evento = {
        tenantId: t.id,
        sesionId: null,
        sedeId: null,
        ip: origen.ip,
        userAgent: origen.userAgent ?? null,
      };

      // FOR UPDATE: los intentos concurrentes a una misma cuenta se serializan y no evaden el contador
      const [u] = await tx
        .select()
        .from(usuario)
        .where(and(eq(usuario.email, entrada.email), isNull(usuario.eliminadoEn)))
        .for('update');
      if (u?.estado !== 'activo' || !u.passwordHash) {
        await verificarContrasena(null, entrada.contrasena);
        await this.auditoria.registrar(tx, {
          ...evento,
          accion: 'login_fallido',
          usuarioId: u?.id ?? null,
          despues: { motivo: 'credenciales' },
        });
        return { tipo: 'credenciales' };
      }

      const ahora = new Date();
      const minutos = minutosDeBloqueo(u.bloqueadoHasta, ahora);
      if (minutos > 0) return { tipo: 'bloqueada', minutos };

      if (!(await verificarContrasena(u.passwordHash, entrada.contrasena))) {
        const fallo = registrarFallo(u.intentosFallidos, ahora);
        await tx
          .update(usuario)
          .set({
            intentosFallidos: fallo.intentosFallidos,
            bloqueadoHasta: fallo.bloqueadoHasta ?? u.bloqueadoHasta,
          })
          .where(eq(usuario.id, u.id));
        await this.auditoria.registrar(tx, {
          ...evento,
          accion: 'login_fallido',
          usuarioId: u.id,
          despues: { motivo: 'credenciales' },
        });
        if (fallo.bloqueadoHasta)
          await this.auditoria.registrar(tx, {
            ...evento,
            accion: 'login_bloqueado',
            usuarioId: u.id,
            despues: { intentosFallidos: fallo.intentosFallidos, hasta: fallo.bloqueadoHasta },
          });
        return { tipo: 'credenciales' };
      }

      // Los contadores NO se reinician aquí sino al completar el 2FA: si no, quien conoce la contraseña
      // reiniciaría el bloqueo en cada login y podría adivinar el TOTP sin límite.

      // Rotación: cada login crea un token nuevo, nunca se reutiliza uno previo
      const { token, tokenHash } = generarToken();
      const inactividadMin = await this.sesiones.inactividadDe(tx, u.id);
      const expiraEn = ahora.getTime() + EXPIRACION_ABSOLUTA_MS;
      const [s] = await tx
        .insert(sesion)
        .values({
          tenantId: t.id,
          usuarioId: u.id,
          tokenHash,
          expiraEn: new Date(expiraEn),
          ip: origen.ip,
          userAgent: origen.userAgent?.slice(0, 512),
          ultimaActividadEn: ahora,
        })
        .returning({ id: sesion.id });
      if (!s) throw new Error('insert de sesión sin fila');
      const segundoFactor: SegundoFactor = u.totpActivo ? 'verificar' : 'configurar';
      await this.auditoria.registrar(tx, {
        ...evento,
        accion: 'login',
        usuarioId: u.id,
        sesionId: s.id,
        entidad: 'sesion',
        entidadId: s.id,
        despues: {
          segundoFactor,
          ...(u.debeCambiarContrasena && { cambioContrasenaPendiente: true }),
        },
      });

      return {
        tipo: 'ok',
        token,
        usuario: aPublico(u),
        datos: {
          sesionId: s.id,
          tenantId: t.id,
          usuarioId: u.id,
          idioma: u.idioma as Idioma,
          inactividadMin,
          segundoFactorPendiente: true,
          sedeActivaId: null,
          expiraEn,
        },
        segundoFactor,
        pasoPendiente: pasoDe(u, segundoFactor),
      };
    });
  }

  /**
   * POST /auth/contrasena (sesión pendiente o completa). Quita la marca de contraseña temporal y cierra
   * las demás sesiones del usuario. Devuelve el paso que sigue (null si la sesión ya estaba completa).
   */
  async cambiarContrasena(
    ctx: { usuarioId: string; sesionId: string; pendiente: boolean },
    entrada: { actual: string; nueva: string },
  ): Promise<{ pasoPendiente: PasoPendiente | null }> {
    await limitarPeticiones(
      this.redis,
      `${this.config.redis.prefijo}:limite:contrasena:${ctx.sesionId}`,
      LIMITE_CAMBIO_CONTRASENA_POR_SESION,
    );
    const r = await this.bd.conTransaccion(async (tx) => {
      const [u] = await tx
        .select()
        .from(usuario)
        .where(eq(usuario.id, ctx.usuarioId))
        .for('update');
      if (u?.estado !== 'activo') throw new ErrorNegocio('NO_AUTENTICADO', 401);
      if (!(await verificarContrasena(u.passwordHash, entrada.actual)))
        return { error: 'CONTRASENA_INCORRECTA' as const };
      if (motivoDeContrasenaDebil(entrada.nueva, entrada.actual, u) !== null)
        return { error: 'CONTRASENA_DEBIL' as const };
      await tx
        .update(usuario)
        .set({
          passwordHash: await hashearContrasena(entrada.nueva),
          debeCambiarContrasena: false,
          actualizadoEn: new Date(),
          actualizadoPor: u.id,
        })
        .where(eq(usuario.id, u.id));
      const otras = await this.sesiones.revocarDeUsuario(tx, u.id, ctx.sesionId);
      await this.auditoria.registrar(tx, {
        accion: 'contrasena_cambiada',
        entidad: 'usuario',
        entidadId: u.id,
        despues: { sesionesCerradas: otras.length },
      });
      return { ok: true as const, otras, totpActivo: u.totpActivo };
    });
    if ('error' in r) throw new ErrorNegocio(r.error, 422);
    await this.sesiones.purgarRedis(r.otras);
    if (!ctx.pendiente) return { pasoPendiente: null };
    return { pasoPendiente: r.totpActivo ? 'verificar_2fa' : 'configurar_2fa' };
  }

  async logout(token: string, sesionId: string): Promise<void> {
    await this.sesiones.revocar(token, sesionId);
  }

  /** Cuerpo de GET /auth/yo y POST /auth/sede-activa. */
  async yo(usuarioId: string, acceso: AccesoEfectivo): Promise<CuerpoYo> {
    return this.bd.conTransaccion(async (tx) => {
      const [u] = await tx.select().from(usuario).where(eq(usuario.id, usuarioId));
      if (!u) throw new ErrorNegocio('NO_AUTENTICADO', 401);
      const sedes = acceso.sedesPermitidas.length
        ? await tx
            .select({ id: sede.id, codigo: sede.codigo, nombre: sede.nombre })
            .from(sede)
            .where(inArray(sede.id, acceso.sedesPermitidas))
            .orderBy(asc(sede.codigo))
        : [];
      return {
        usuario: aPublico(u),
        sedeActiva: sedes.find((s) => s.id === acceso.sedeActivaId) ?? null,
        sedes,
        roles: acceso.roles,
        permisos: acceso.permisos,
        descuentoMaxPct: acceso.descuentoMaxPct,
      };
    });
  }
}

export const aPublico = (u: typeof usuario.$inferSelect): UsuarioPublico => ({
  id: u.id,
  nombre: u.nombre,
  apellidos: u.apellidos,
  email: u.email,
  idioma: u.idioma as Idioma,
});

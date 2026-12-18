import { createHash, randomBytes } from 'node:crypto';

import { Inject, Injectable, Logger } from '@nestjs/common';
import { type Idioma } from '@medic/shared';
import { and, eq, isNull, min, ne, sql } from 'drizzle-orm';
import { type Redis } from 'ioredis';

import { BaseDatos } from '../../../plataforma/bd/bd.module.js';
import { type Tx } from '../../../plataforma/bd/transaccion.js';
import { type Config } from '../../../plataforma/config/config.js';
import { CONFIG } from '../../../plataforma/config/configuracion.module.js';
import { REDIS } from '../../../plataforma/conexiones/conexiones.module.js';
import { AuditoriaService } from '../../auditoria/index.js';
import { rol, sesion, usuario, usuarioRol } from '../infra/tablas.js';

export const INACTIVIDAD_POR_DEFECTO_MIN = 15;
export const EXPIRACION_ABSOLUTA_MS = 12 * 60 * 60 * 1000;
const ACTIVIDAD_BD_CADA_SEG = 60;

/** Lo que se guarda en Redis (sin el token ni su hash: la clave ya lo contiene). */
export interface DatosSesion {
  sesionId: string;
  tenantId: string;
  usuarioId: string;
  idioma: Idioma;
  inactividadMin: number;
  /** true hasta completar el 2FA: solo sirve para las rutas del propio 2FA y el logout. */
  segundoFactorPendiente: boolean;
  /** Sede con la que trabaja; null hasta elegirla (o fijarse sola si solo tiene una). */
  sedeActivaId: string | null;
  /** Instante de expiración absoluta, ms desde epoch. */
  expiraEn: number;
}

export const generarToken = (): { token: string; tokenHash: string } => {
  const token = randomBytes(32).toString('base64url');
  return { token, tokenHash: hashDeToken(token) };
};
export const hashDeToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

@Injectable()
export class SesionesService {
  private readonly logger = new Logger('Sesiones');

  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(CONFIG) private readonly config: Config,
    private readonly bd: BaseDatos,
    private readonly auditoria: AuditoriaService,
  ) {}

  private clave(tokenHash: string): string {
    return `${this.config.redis.prefijo}:sesion:${tokenHash}`;
  }
  private claveActividad(sesionId: string): string {
    return `${this.config.redis.prefijo}:sesion-actividad:${sesionId}`;
  }

  /** TTL en Redis: la inactividad, sin pasar de la expiración absoluta. 0 = ya expirada. */
  ttlSeg(d: DatosSesion, ahora = Date.now()): number {
    return Math.max(0, Math.min(d.inactividadMin * 60, Math.floor((d.expiraEn - ahora) / 1000)));
  }

  async guardar(tokenHash: string, datos: DatosSesion): Promise<void> {
    const ttl = this.ttlSeg(datos);
    if (ttl > 0) await this.redis.set(this.clave(tokenHash), JSON.stringify(datos), 'EX', ttl);
  }

  /** Redis primero; si no está (expiró o se perdió) la BD manda y se repone Redis. null = sin sesión válida. */
  async resolver(token: string): Promise<DatosSesion | null> {
    const tokenHash = hashDeToken(token);
    let datos = await this.leerRedis(tokenHash);
    if (!datos) {
      datos = await this.leerBd(tokenHash);
      if (!datos) return null;
      await this.guardar(tokenHash, datos);
    }
    if (this.ttlSeg(datos) === 0) return null;
    return datos;
  }

  private async leerRedis(tokenHash: string): Promise<DatosSesion | null> {
    try {
      const crudo = await this.redis.get(this.clave(tokenHash));
      return crudo ? (JSON.parse(crudo) as DatosSesion) : null;
    } catch (error) {
      // Redis caído o dato corrupto: la BD es la fuente de verdad
      this.logger.warn(`Redis no disponible para la sesión: ${String(error)}`);
      return null;
    }
  }

  private leerBd(tokenHash: string): Promise<DatosSesion | null> {
    return this.bd.conTransaccionSinTenant(async (tx) => {
      // ADR-011: la política resolver_token abre solo la fila con este hash
      await tx.execute(sql`select set_config('app.token_hash', ${tokenHash}, true)`);
      const [fila] = await tx.select().from(sesion).where(eq(sesion.tokenHash, tokenHash));
      if (!fila || fila.revocadaEn || fila.expiraEn.getTime() <= Date.now()) return null;

      await tx.execute(sql`select set_config('app.tenant_id', ${fila.tenantId}, true)`);
      const [u] = await tx
        .select({ estado: usuario.estado, idioma: usuario.idioma })
        .from(usuario)
        .where(eq(usuario.id, fila.usuarioId));
      if (u?.estado !== 'activo') return null;
      const inactividadMin = await this.inactividadDe(tx, fila.usuarioId);
      if (fila.ultimaActividadEn.getTime() + inactividadMin * 60_000 <= Date.now()) return null;

      return {
        sesionId: fila.id,
        tenantId: fila.tenantId,
        usuarioId: fila.usuarioId,
        idioma: u.idioma as Idioma,
        inactividadMin,
        segundoFactorPendiente: fila.segundoFactorEn === null,
        sedeActivaId: fila.sedeActivaId,
        expiraEn: fila.expiraEn.getTime(),
      };
    });
  }

  /** La inactividad más estricta de los roles del usuario (15 si no tiene roles). */
  async inactividadDe(tx: Tx, usuarioId: string): Promise<number> {
    const [r] = await tx
      .select({ m: min(rol.inactividadMin) })
      .from(usuarioRol)
      .innerJoin(rol, eq(rol.id, usuarioRol.rolId))
      .where(eq(usuarioRol.usuarioId, usuarioId));
    return r?.m ?? INACTIVIDAD_POR_DEFECTO_MIN;
  }

  /** Actividad: renueva el TTL en Redis y, como máximo una vez por minuto, la BD. */
  async registrarActividad(token: string, datos: DatosSesion): Promise<void> {
    try {
      await this.redis.expire(this.clave(hashDeToken(token)), this.ttlSeg(datos));
      const toca = await this.redis.set(
        this.claveActividad(datos.sesionId),
        '1',
        'EX',
        ACTIVIDAD_BD_CADA_SEG,
        'NX',
      );
      if (toca !== 'OK') return;
      await this.bd.conTransaccion((tx) =>
        tx
          .update(sesion)
          .set({ ultimaActividadEn: sql`now()` })
          .where(eq(sesion.id, datos.sesionId)),
      );
    } catch (error) {
      this.logger.warn(`No se pudo actualizar la actividad de la sesión: ${String(error)}`);
    }
  }

  /**
   * Persiste la sede activa en la BD (fuente de verdad) y en Redis; devuelve los datos nuevos.
   * `auditar`: solo cuando el usuario la cambia (no cuando se fija sola por tener una única sede).
   */
  async fijarSedeActiva(
    token: string,
    datos: DatosSesion,
    sedeId: string,
    auditar = false,
  ): Promise<DatosSesion> {
    await this.bd.conTransaccion(async (tx) => {
      await tx.update(sesion).set({ sedeActivaId: sedeId }).where(eq(sesion.id, datos.sesionId));
      if (auditar)
        await this.auditoria.registrar(tx, {
          accion: 'sede_cambiada',
          sedeId,
          antes: { sedeActivaId: datos.sedeActivaId },
          despues: { sedeActivaId: sedeId },
        });
    });
    const nuevos = { ...datos, sedeActivaId: sedeId };
    await this.guardar(hashDeToken(token), nuevos);
    return nuevos;
  }

  /** Tras rotar el token en la BD (ADR-007): el viejo deja de servir y el nuevo nace con el 2FA cumplido. */
  async reemplazar(tokenViejo: string, tokenNuevoHash: string, datos: DatosSesion): Promise<void> {
    await this.redis.del(this.clave(hashDeToken(tokenViejo)));
    await this.guardar(tokenNuevoHash, { ...datos, segundoFactorPendiente: false });
  }

  /** Revoca en la BD (fuente de verdad) y en Redis; efecto inmediato. */
  async revocar(token: string, sesionId: string): Promise<void> {
    await this.bd.conTransaccion(async (tx) => {
      await tx
        .update(sesion)
        .set({ revocadaEn: sql`now()` })
        .where(eq(sesion.id, sesionId));
      await this.auditoria.registrar(tx, {
        accion: 'logout',
        entidad: 'sesion',
        entidadId: sesionId,
      });
    });
    await this.redis.del(this.clave(hashDeToken(token)), this.claveActividad(sesionId));
  }

  /** Revoca en la BD (misma tx que el cambio que la motiva) todas las sesiones vivas del usuario; luego, `purgarRedis`. */
  async revocarDeUsuario(
    tx: Tx,
    usuarioId: string,
    excepto?: string,
  ): Promise<{ id: string; tokenHash: string }[]> {
    return tx
      .update(sesion)
      .set({ revocadaEn: sql`now()` })
      .where(
        and(
          eq(sesion.usuarioId, usuarioId),
          isNull(sesion.revocadaEn),
          excepto ? ne(sesion.id, excepto) : undefined,
        ),
      )
      .returning({ id: sesion.id, tokenHash: sesion.tokenHash });
  }

  /** Tras confirmar la transacción: la revocación surte efecto ya aunque Redis tuviera la sesión en caché. */
  async purgarRedis(sesiones: { id: string; tokenHash: string }[]): Promise<void> {
    if (!sesiones.length) return;
    await this.redis.del(
      ...sesiones.flatMap((s) => [this.clave(s.tokenHash), this.claveActividad(s.id)]),
    );
  }
}

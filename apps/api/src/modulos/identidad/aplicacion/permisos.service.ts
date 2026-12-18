import { Inject, Injectable } from '@nestjs/common';
import { eq, inArray } from 'drizzle-orm';
import { type Redis } from 'ioredis';
import { ClsService } from 'nestjs-cls';

import { BaseDatos } from '../../../plataforma/bd/bd.module.js';
import { type Config } from '../../../plataforma/config/config.js';
import { CONFIG } from '../../../plataforma/config/configuracion.module.js';
import { REDIS } from '../../../plataforma/conexiones/conexiones.module.js';
import { type ContextoPeticion } from '../../../plataforma/contexto/contexto.module.js';
import { ErrorNegocio } from '../../../plataforma/errores/error-negocio.js';
import { sede } from '../../organizacion/index.js';
import { rol, rolPermiso, usuarioRol } from '../infra/tablas.js';
import { type DatosSesion, SesionesService } from './sesiones.service.js';

/** Acceso efectivo de un usuario para la sede activa de su sesión. */
export interface AccesoEfectivo {
  /** La sede para la que se calculó; null si no hay (o ya no es válida). */
  sedeActivaId: string | null;
  sedesPermitidas: string[];
  permisos: string[];
  roles: string[];
  descuentoMaxPct: string;
}

@Injectable()
export class PermisosService {
  constructor(
    private readonly bd: BaseDatos,
    private readonly sesiones: SesionesService,
    private readonly cls: ClsService<ContextoPeticion>,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(CONFIG) private readonly config: Config,
  ) {}

  private claveVersion(usuarioId: string): string {
    return `${this.config.redis.prefijo}:permisos-version:${usuarioId}`;
  }

  private claveVersionTenant(tenantId: string): string {
    return `${this.config.redis.prefijo}:permisos-version-tenant:${tenantId}`;
  }

  /** Tras cambiar algo que afecta a todos los usuarios del tenant (p. ej. activar/desactivar una sede). */
  async invalidarPermisosTenant(tenantId: string): Promise<void> {
    await this.redis.incr(this.claveVersionTenant(tenantId));
  }

  /** Tras cambiar roles o permisos de un usuario: sus cachés (por sesión) dejan de valer en todas sus sesiones. */
  async invalidarPermisos(usuarioId: string): Promise<void> {
    await this.redis.incr(this.claveVersion(usuarioId));
  }

  /**
   * Acceso efectivo de una sesión completa. Si no tiene sede activa y solo puede usar una, se fija sola.
   * Caché en Redis por sesión y versión del usuario; vale solo para la sede activa con que se calculó.
   */
  async cargar(token: string, datos: DatosSesion): Promise<AccesoEfectivo> {
    let acceso = await this.deCache(datos);
    const [unica, ...otras] = acceso.sedesPermitidas;
    if (datos.sedeActivaId === null && unica && otras.length === 0) {
      const nuevos = await this.sesiones.fijarSedeActiva(token, datos, unica);
      acceso = await this.deCache(nuevos);
    }
    return acceso;
  }

  private async deCache(datos: DatosSesion): Promise<AccesoEfectivo> {
    const [vUsuario, vTenant] = await this.redis.mget(
      this.claveVersion(datos.usuarioId),
      this.claveVersionTenant(datos.tenantId),
    );
    const clave = `${this.config.redis.prefijo}:permisos:${datos.sesionId}:${vUsuario ?? '0'}:${vTenant ?? '0'}`;
    const crudo = await this.redis.get(clave);
    if (crudo) {
      const acceso = JSON.parse(crudo) as AccesoEfectivo;
      if (acceso.sedeActivaId === datos.sedeActivaId) return acceso;
    }
    const acceso = await this.calcular(datos.usuarioId, datos.sedeActivaId);
    const ttl = this.sesiones.ttlSeg(datos);
    if (ttl > 0) await this.redis.set(clave, JSON.stringify(acceso), 'EX', ttl);
    return acceso;
  }

  private calcular(usuarioId: string, sedeActiva: string | null): Promise<AccesoEfectivo> {
    return this.bd.conTransaccion(async (tx) => {
      const asignaciones = await tx
        .select({
          sedeId: usuarioRol.sedeId,
          rolId: rol.id,
          codigo: rol.codigo,
          descuento: rol.descuentoMaxPct,
        })
        .from(usuarioRol)
        .innerJoin(rol, eq(rol.id, usuarioRol.rolId))
        .where(eq(usuarioRol.usuarioId, usuarioId));

      // sede_id null = todas las sedes activas del tenant
      const todas = asignaciones.some((a) => a.sedeId === null);
      const propias = new Set(asignaciones.flatMap((a) => (a.sedeId ? [a.sedeId] : [])));
      const activas = await tx.select({ id: sede.id }).from(sede).where(eq(sede.activa, true));
      const sedesPermitidas = activas.map((s) => s.id).filter((id) => todas || propias.has(id));
      const sedeId = sedeActiva && sedesPermitidas.includes(sedeActiva) ? sedeActiva : null;

      const vigentes = asignaciones.filter((a) => a.sedeId === null || a.sedeId === sedeId);
      const rolIds = [...new Set(vigentes.map((a) => a.rolId))];
      const permisos = rolIds.length
        ? (
            await tx
              .selectDistinct({ codigo: rolPermiso.permisoCodigo })
              .from(rolPermiso)
              .where(inArray(rolPermiso.rolId, rolIds))
          ).map((p) => p.codigo)
        : [];
      // numeric(5,2) viene como string ("10.00"): se compara sin convertir lo que se devuelve
      const descuentoMaxPct = vigentes.reduce(
        (m, a) => (Number(a.descuento) > Number(m) ? a.descuento : m),
        '0.00',
      );
      return {
        sedeActivaId: sedeId,
        sedesPermitidas,
        permisos: permisos.sort(),
        roles: [...new Set(vigentes.map((a) => a.codigo))].sort(),
        descuentoMaxPct,
      };
    });
  }

  /** Vuelca el acceso en el contexto de la petición (CLS). */
  fijarEnContexto(a: AccesoEfectivo): void {
    this.cls.set('sedeActivaId', a.sedeActivaId ?? undefined);
    this.cls.set('sedesPermitidas', a.sedesPermitidas);
    this.cls.set('permisos', a.permisos);
    this.cls.set('roles', a.roles);
    this.cls.set('descuentoMaxPct', a.descuentoMaxPct);
  }

  /** POST /auth/sede-activa: solo sedes permitidas (403 si no). Devuelve y aplica el acceso nuevo. */
  async cambiarSede(token: string, sedeId: string): Promise<AccesoEfectivo> {
    const datos = await this.sesiones.resolver(token);
    if (!datos || datos.segundoFactorPendiente) throw new ErrorNegocio('NO_AUTENTICADO', 401);
    const actual = await this.deCache(datos);
    if (!actual.sedesPermitidas.includes(sedeId)) throw new ErrorNegocio('ACCESO_DENEGADO', 403);
    const nuevos = await this.sesiones.fijarSedeActiva(token, datos, sedeId, true);
    const acceso = await this.deCache(nuevos);
    this.fijarEnContexto(acceso);
    return acceso;
  }
}

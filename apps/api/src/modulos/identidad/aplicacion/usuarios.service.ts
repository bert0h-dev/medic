import { Injectable } from '@nestjs/common';
import {
  type AsignacionRol,
  type ConsultaUsuarios,
  type EntradaCrearUsuario,
  type EntradaEditarUsuario,
  type PaginaUsuarios,
  type RolAsignado,
  type UsuarioAdmin,
  type UsuarioConContrasenaTemporal,
} from '@medic/shared';
import {
  and,
  asc,
  eq,
  gt,
  ilike,
  inArray,
  isNotNull,
  isNull,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { ClsService } from 'nestjs-cls';
import { z } from 'zod';

import { BaseDatos } from '../../../plataforma/bd/bd.module.js';
import { type Tx } from '../../../plataforma/bd/transaccion.js';
import { type ContextoPeticion } from '../../../plataforma/contexto/contexto.module.js';
import { ErrorNegocio } from '../../../plataforma/errores/error-negocio.js';
import { AuditoriaService } from '../../auditoria/index.js';
import { sede } from '../../organizacion/index.js';
import { generarContrasenaTemporal } from '../dominio/politica-contrasena.js';
import { hashearContrasena } from '../infra/contrasenas.js';
import { rol, rolPermiso, usuario, usuarioRol } from '../infra/tablas.js';
import { PermisosService } from './permisos.service.js';
import { SesionesService } from './sesiones.service.js';

const clave = (a: AsignacionRol): string => `${a.rolId}|${a.sedeId ?? ''}`;
const escapar = (q: string): string => q.replace(/[\\%_]/g, '\\$&');

/** Permisos que concede un conjunto de roles (de sistema o del tenant: la RLS ya filtra). */
export async function permisosDeRoles(tx: Tx, rolIds: string[]): Promise<Set<string>> {
  if (!rolIds.length) return new Set();
  const filas = await tx
    .selectDistinct({ codigo: rolPermiso.permisoCodigo })
    .from(rolPermiso)
    .where(inArray(rolPermiso.rolId, rolIds));
  return new Set(filas.map((f) => f.codigo));
}

@Injectable()
export class UsuariosService {
  constructor(
    private readonly bd: BaseDatos,
    private readonly sesiones: SesionesService,
    private readonly permisos: PermisosService,
    private readonly auditoria: AuditoriaService,
    private readonly cls: ClsService<ContextoPeticion>,
  ) {}

  private tenantId(): string {
    const id = this.cls.get('tenantId');
    if (!id) throw new ErrorNegocio('NO_AUTENTICADO', 401);
    return id;
  }

  private actorId(): string {
    const id = this.cls.get('usuarioId');
    if (!id) throw new ErrorNegocio('NO_AUTENTICADO', 401);
    return id;
  }

  /**
   * Anti-escalada: los roles de SISTEMA los puede asignar quien tenga `identidad.usuario.editar`; los del
   * tenant solo si el actor posee todos sus permisos.
   */
  private async exigirEscaladaDeTenant(tx: Tx, roles: AsignacionRol[]): Promise<void> {
    const ids = [...new Set(roles.map((r) => r.rolId))];
    if (!ids.length) return;
    const propios = await tx
      .select({ id: rol.id })
      .from(rol)
      .where(and(inArray(rol.id, ids), isNotNull(rol.tenantId)));
    this.exigirQueElActorLosTiene(
      await permisosDeRoles(
        tx,
        propios.map((r) => r.id),
      ),
    );
  }

  /** El tenant no puede quedar sin ningún usuario activo con `identidad.rol.administrar` (se lanza dentro de la tx: revierte). */
  private async exigirAdministrador(tx: Tx): Promise<void> {
    const [a] = await tx
      .select({ id: usuario.id })
      .from(usuario)
      .innerJoin(usuarioRol, eq(usuarioRol.usuarioId, usuario.id))
      .innerJoin(rolPermiso, eq(rolPermiso.rolId, usuarioRol.rolId))
      .where(
        and(
          eq(rolPermiso.permisoCodigo, 'identidad.rol.administrar'),
          eq(usuario.estado, 'activo'),
          isNull(usuario.eliminadoEn),
        ),
      )
      .limit(1);
    if (!a) throw new ErrorNegocio('CONFLICTO', 409);
  }

  /** Anti-escalada: el actor solo concede permisos que él mismo tiene. */
  private exigirQueElActorLosTiene(concedidos: Iterable<string>): void {
    const tiene = new Set(this.cls.get('permisos'));
    for (const c of concedidos)
      if (!tiene.has(c)) throw new ErrorNegocio('ESCALADA_DE_PRIVILEGIOS', 403);
  }

  async listar(q: ConsultaUsuarios): Promise<PaginaUsuarios> {
    const cursor = q.cursor ? z.uuid().parse(Buffer.from(q.cursor, 'base64url').toString()) : null;
    const patron = q.q ? `%${escapar(q.q)}%` : null;
    const filtros: (SQL | undefined)[] = [
      isNull(usuario.eliminadoEn),
      q.estado ? eq(usuario.estado, q.estado) : undefined,
      cursor ? gt(usuario.id, cursor) : undefined,
      patron
        ? or(
            ilike(usuario.nombre, patron),
            ilike(usuario.apellidos, patron),
            ilike(usuario.email, patron),
          )
        : undefined,
    ];
    return this.bd.conTransaccion(async (tx) => {
      // UUIDv7: el orden por id es el de alta
      const filas = await tx
        .select()
        .from(usuario)
        .where(and(...filtros))
        .orderBy(asc(usuario.id))
        .limit(q.limite + 1);
      const pagina = filas.slice(0, q.limite);
      const datos = await this.conRoles(tx, pagina);
      const ultimo = pagina.at(-1);
      return {
        datos,
        siguienteCursor:
          filas.length > q.limite && ultimo ? Buffer.from(ultimo.id).toString('base64url') : null,
      };
    });
  }

  obtener(id: string): Promise<UsuarioAdmin> {
    return this.bd.conTransaccion(async (tx) => {
      const [u] = await tx
        .select()
        .from(usuario)
        .where(and(eq(usuario.id, id), isNull(usuario.eliminadoEn)));
      if (!u) throw new ErrorNegocio('NO_ENCONTRADO', 404);
      const [admin] = await this.conRoles(tx, [u]);
      if (!admin) throw new ErrorNegocio('NO_ENCONTRADO', 404);
      return admin;
    });
  }

  async crear(entrada: EntradaCrearUsuario): Promise<UsuarioConContrasenaTemporal> {
    const temporal = generarContrasenaTemporal();
    const passwordHash = await hashearContrasena(temporal);
    const actor = this.actorId();
    const nuevo = await this.bd.conTransaccion(async (tx) => {
      await this.validarAsignaciones(tx, entrada.roles);
      await this.exigirEscaladaDeTenant(tx, entrada.roles);
      const [u] = await tx
        .insert(usuario)
        .values({
          tenantId: this.tenantId(),
          email: entrada.email,
          nombre: entrada.nombre,
          apellidos: entrada.apellidos,
          idioma: entrada.idioma,
          passwordHash,
          debeCambiarContrasena: true,
          creadoPor: actor,
        })
        .onConflictDoNothing()
        .returning();
      if (!u) throw new ErrorNegocio('USUARIO_EMAIL_DUPLICADO', 409);
      await this.insertarAsignaciones(tx, u.id, entrada.roles);
      await this.auditoria.registrar(tx, {
        accion: 'usuario_creado',
        entidad: 'usuario',
        entidadId: u.id,
        despues: {
          email: u.email,
          nombre: u.nombre,
          apellidos: u.apellidos,
          idioma: u.idioma,
          roles: this.claves(entrada.roles),
        },
      });
      return u;
    });
    await this.permisos.invalidarPermisos(nuevo.id);
    return { usuario: await this.obtener(nuevo.id), contrasenaTemporal: temporal };
  }

  async editar(id: string, cambios: EntradaEditarUsuario): Promise<UsuarioAdmin> {
    await this.bd.conTransaccion(async (tx) => {
      const u = await this.bloquear(tx, id);
      await tx
        .update(usuario)
        .set({
          ...cambios,
          version: sql`${usuario.version} + 1`,
          actualizadoEn: new Date(),
          actualizadoPor: this.actorId(),
        })
        .where(eq(usuario.id, id));
      await this.auditoria.registrar(tx, {
        accion: 'usuario_editado',
        entidad: 'usuario',
        entidadId: id,
        antes: { nombre: u.nombre, apellidos: u.apellidos, idioma: u.idioma },
        despues: { nombre: u.nombre, apellidos: u.apellidos, idioma: u.idioma, ...cambios },
      });
    });
    return this.obtener(id);
  }

  async asignarRoles(id: string, roles: AsignacionRol[]): Promise<UsuarioAdmin> {
    // Nadie se asigna ni se quita roles a sí mismo
    if (id === this.actorId()) throw new ErrorNegocio('AUTOGESTION_NO_PERMITIDA', 409);
    await this.bd.conTransaccion(async (tx) => {
      await this.bloquear(tx, id);
      await this.validarAsignaciones(tx, roles);
      const actuales = await tx
        .select({ rolId: usuarioRol.rolId, sedeId: usuarioRol.sedeId })
        .from(usuarioRol)
        .where(eq(usuarioRol.usuarioId, id));
      const previas = new Set(actuales.map(clave));
      // Solo lo que se agrega: conservar asignaciones existentes no debe exigir sus permisos
      const agregadas = roles.filter((r) => !previas.has(clave(r)));
      await this.exigirEscaladaDeTenant(tx, agregadas);

      await tx.delete(usuarioRol).where(eq(usuarioRol.usuarioId, id));
      await this.insertarAsignaciones(tx, id, roles);
      await this.exigirAdministrador(tx);
      await this.auditoria.registrar(tx, {
        accion: 'roles_asignados',
        entidad: 'usuario',
        entidadId: id,
        antes: { roles: this.claves(actuales) },
        despues: { roles: this.claves(roles) },
      });
    });
    await this.permisos.invalidarPermisos(id);
    return this.obtener(id);
  }

  async bloquearUsuario(id: string): Promise<UsuarioAdmin> {
    if (id === this.actorId()) throw new ErrorNegocio('AUTOGESTION_NO_PERMITIDA', 409);
    const cerradas = await this.bd.conTransaccion(async (tx) => {
      const u = await this.bloquear(tx, id);
      if (u.estado === 'baja') throw new ErrorNegocio('CONFLICTO', 409);
      await tx
        .update(usuario)
        .set({ estado: 'bloqueado', actualizadoEn: new Date(), actualizadoPor: this.actorId() })
        .where(eq(usuario.id, id));
      const sesiones = await this.sesiones.revocarDeUsuario(tx, id);
      await this.exigirAdministrador(tx);
      await this.auditoria.registrar(tx, {
        accion: 'usuario_bloqueado',
        entidad: 'usuario',
        entidadId: id,
        antes: { estado: u.estado },
        despues: { estado: 'bloqueado', sesionesCerradas: sesiones.length },
      });
      return sesiones;
    });
    await this.sesiones.purgarRedis(cerradas);
    return this.obtener(id);
  }

  async desbloquear(id: string): Promise<UsuarioAdmin> {
    await this.bd.conTransaccion(async (tx) => {
      const u = await this.bloquear(tx, id);
      if (u.estado === 'baja') throw new ErrorNegocio('CONFLICTO', 409);
      await tx
        .update(usuario)
        .set({
          estado: 'activo',
          bloqueadoHasta: null,
          intentosFallidos: 0,
          actualizadoEn: new Date(),
          actualizadoPor: this.actorId(),
        })
        .where(eq(usuario.id, id));
      await this.auditoria.registrar(tx, {
        accion: 'usuario_desbloqueado',
        entidad: 'usuario',
        entidadId: id,
        antes: { estado: u.estado },
        despues: { estado: 'activo' },
      });
    });
    return this.obtener(id);
  }

  async restablecerContrasena(id: string): Promise<UsuarioConContrasenaTemporal> {
    const temporal = generarContrasenaTemporal();
    const passwordHash = await hashearContrasena(temporal);
    const cerradas = await this.bd.conTransaccion(async (tx) => {
      const u = await this.bloquear(tx, id);
      if (u.estado === 'baja') throw new ErrorNegocio('CONFLICTO', 409);
      await tx
        .update(usuario)
        .set({
          passwordHash,
          debeCambiarContrasena: true,
          intentosFallidos: 0,
          bloqueadoHasta: null,
          actualizadoEn: new Date(),
          actualizadoPor: this.actorId(),
        })
        .where(eq(usuario.id, id));
      const sesiones = await this.sesiones.revocarDeUsuario(tx, id);
      await this.auditoria.registrar(tx, {
        accion: 'contrasena_restablecida',
        entidad: 'usuario',
        entidadId: id,
        despues: { sesionesCerradas: sesiones.length },
      });
      return sesiones;
    });
    await this.sesiones.purgarRedis(cerradas);
    return { usuario: await this.obtener(id), contrasenaTemporal: temporal };
  }

  async restablecer2fa(id: string): Promise<UsuarioAdmin> {
    const cerradas = await this.bd.conTransaccion(async (tx) => {
      const u = await this.bloquear(tx, id);
      if (u.estado === 'baja') throw new ErrorNegocio('CONFLICTO', 409);
      await tx
        .update(usuario)
        .set({
          totpActivo: false,
          totpSecretoCifrado: null,
          totpUltimoPaso: null,
          codigosRecuperacionHash: null,
          actualizadoEn: new Date(),
          actualizadoPor: this.actorId(),
        })
        .where(eq(usuario.id, id));
      const sesiones = await this.sesiones.revocarDeUsuario(tx, id);
      // solo el hecho: ningún dato del factor
      await this.auditoria.registrar(tx, {
        accion: '2fa_restablecido',
        entidad: 'usuario',
        entidadId: id,
        antes: { segundoFactor: u.totpActivo ? 'activo' : 'sin_activar' },
        despues: { segundoFactor: 'restablecido', sesionesCerradas: sesiones.length },
      });
      return sesiones;
    });
    await this.sesiones.purgarRedis(cerradas);
    return this.obtener(id);
  }

  /** Fila del usuario con bloqueo de escritura; 404 si no existe en este tenant. */
  private async bloquear(tx: Tx, id: string): Promise<typeof usuario.$inferSelect> {
    const [u] = await tx
      .select()
      .from(usuario)
      .where(and(eq(usuario.id, id), isNull(usuario.eliminadoEn)))
      .for('update');
    if (!u) throw new ErrorNegocio('NO_ENCONTRADO', 404);
    return u;
  }

  /** Rol (de sistema o del tenant) y sede deben existir; la RLS oculta lo de otros tenants. */
  private async validarAsignaciones(tx: Tx, roles: AsignacionRol[]): Promise<void> {
    const rolIds = [...new Set(roles.map((r) => r.rolId))];
    const sedeIds = [...new Set(roles.flatMap((r) => (r.sedeId ? [r.sedeId] : [])))];
    if (new Set(roles.map(clave)).size !== roles.length)
      throw new ErrorNegocio('REGLA_DE_NEGOCIO', 422);
    if (rolIds.length) {
      const f = await tx.select({ id: rol.id }).from(rol).where(inArray(rol.id, rolIds));
      if (f.length !== rolIds.length) throw new ErrorNegocio('REGLA_DE_NEGOCIO', 422);
    }
    if (sedeIds.length) {
      const f = await tx.select({ id: sede.id }).from(sede).where(inArray(sede.id, sedeIds));
      if (f.length !== sedeIds.length) throw new ErrorNegocio('REGLA_DE_NEGOCIO', 422);
    }
  }

  private async insertarAsignaciones(tx: Tx, usuarioId: string, roles: AsignacionRol[]) {
    if (!roles.length) return;
    await tx.insert(usuarioRol).values(
      roles.map((r) => ({
        tenantId: this.tenantId(),
        usuarioId,
        rolId: r.rolId,
        sedeId: r.sedeId,
        creadoPor: this.actorId(),
      })),
    );
  }

  private claves(roles: AsignacionRol[]): string[] {
    return roles.map(clave).sort();
  }

  private async conRoles(tx: Tx, filas: (typeof usuario.$inferSelect)[]): Promise<UsuarioAdmin[]> {
    const asignados = new Map<string, RolAsignado[]>();
    if (filas.length) {
      const r = await tx
        .select({
          usuarioId: usuarioRol.usuarioId,
          rolId: rol.id,
          codigo: rol.codigo,
          nombre: rol.nombre,
          sedeId: usuarioRol.sedeId,
          sedeCodigo: sede.codigo,
        })
        .from(usuarioRol)
        .innerJoin(rol, eq(rol.id, usuarioRol.rolId))
        .leftJoin(sede, eq(sede.id, usuarioRol.sedeId))
        .where(
          inArray(
            usuarioRol.usuarioId,
            filas.map((f) => f.id),
          ),
        )
        .orderBy(asc(rol.codigo), asc(sede.codigo));
      for (const { usuarioId, ...a } of r)
        asignados.set(usuarioId, [...(asignados.get(usuarioId) ?? []), a]);
    }
    return filas.map((u) => ({
      id: u.id,
      nombre: u.nombre,
      apellidos: u.apellidos,
      email: u.email,
      idioma: u.idioma as UsuarioAdmin['idioma'],
      estado: u.estado as UsuarioAdmin['estado'],
      totpActivo: u.totpActivo,
      debeCambiarContrasena: u.debeCambiarContrasena,
      ultimoAccesoEn: u.ultimoAccesoEn?.toISOString() ?? null,
      roles: asignados.get(u.id) ?? [],
    }));
  }
}

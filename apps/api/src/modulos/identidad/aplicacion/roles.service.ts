import { Injectable } from '@nestjs/common';
import {
  type EntradaCrearRol,
  type EntradaEditarRol,
  type PermisoCatalogo,
  type RolAdmin,
} from '@medic/shared';
import { asc, eq, sql } from 'drizzle-orm';
import { ClsService } from 'nestjs-cls';

import { BaseDatos } from '../../../plataforma/bd/bd.module.js';
import { type Tx } from '../../../plataforma/bd/transaccion.js';
import { type ContextoPeticion } from '../../../plataforma/contexto/contexto.module.js';
import { ErrorNegocio } from '../../../plataforma/errores/error-negocio.js';
import { AuditoriaService } from '../../auditoria/index.js';
import { permiso, rol, rolPermiso, usuarioRol } from '../infra/tablas.js';
import { PermisosService } from './permisos.service.js';

@Injectable()
export class RolesService {
  constructor(
    private readonly bd: BaseDatos,
    private readonly permisos: PermisosService,
    private readonly auditoria: AuditoriaService,
    private readonly cls: ClsService<ContextoPeticion>,
  ) {}

  catalogo(): Promise<PermisoCatalogo[]> {
    return this.bd.conTransaccion((tx) =>
      tx.select().from(permiso).orderBy(asc(permiso.modulo), asc(permiso.codigo)),
    );
  }

  listar(): Promise<RolAdmin[]> {
    return this.bd.conTransaccion((tx) => this.leer(tx));
  }

  async crear(entrada: EntradaCrearRol): Promise<RolAdmin> {
    this.exigirQueElActorLosTiene(entrada.permisos);
    const id = await this.bd.conTransaccion(async (tx) => {
      // También frente a los de sistema: dos roles con el mismo código serían ambiguos
      const [dup] = await tx.select({ id: rol.id }).from(rol).where(eq(rol.codigo, entrada.codigo));
      if (dup) throw new ErrorNegocio('ROL_CODIGO_DUPLICADO', 409);
      const tenantId = this.tenantId();
      const [r] = await tx
        .insert(rol)
        .values({
          tenantId,
          codigo: entrada.codigo,
          nombre: entrada.nombre,
          descuentoMaxPct: entrada.descuentoMaxPct,
          inactividadMin: entrada.inactividadMin,
          creadoPor: this.cls.get('usuarioId') ?? null,
        })
        .returning({ id: rol.id });
      if (!r) throw new Error('insert de rol sin fila');
      await this.guardarPermisos(tx, r.id, entrada.permisos);
      await this.auditoria.registrar(tx, {
        accion: 'rol_creado',
        entidad: 'rol',
        entidadId: r.id,
        despues: {
          codigo: entrada.codigo,
          nombre: entrada.nombre,
          descuentoMaxPct: entrada.descuentoMaxPct,
          inactividadMin: entrada.inactividadMin,
          permisos: [...entrada.permisos].sort(),
        },
      });
      return r.id;
    });
    return this.uno(id);
  }

  async editar(id: string, cambios: EntradaEditarRol): Promise<RolAdmin> {
    const afectados = await this.bd.conTransaccion(async (tx) => {
      // sin FOR UPDATE: la RLS de UPDATE ocultaría las filas de sistema y daría 404 en lugar de ROL_DE_SISTEMA
      const [r] = await tx.select().from(rol).where(eq(rol.id, id));
      if (!r) throw new ErrorNegocio('NO_ENCONTRADO', 404);
      if (r.tenantId === null) throw new ErrorNegocio('ROL_DE_SISTEMA', 409);
      const antes = await this.leerUno(tx, id);
      if (cambios.permisos) {
        // Solo lo que se agrega: dejar intactos los permisos que ya tenía no exige poseerlos
        const previos = new Set(antes.permisos);
        this.exigirQueElActorLosTiene(cambios.permisos.filter((p) => !previos.has(p)));
      }
      const { permisos, ...campos } = cambios;
      if (Object.keys(campos).length)
        await tx
          .update(rol)
          .set({
            ...campos,
            version: sql`${rol.version} + 1`,
            actualizadoEn: new Date(),
            actualizadoPor: this.cls.get('usuarioId') ?? null,
          })
          .where(eq(rol.id, id));
      if (permisos) {
        await tx.delete(rolPermiso).where(eq(rolPermiso.rolId, id));
        await this.guardarPermisos(tx, id, permisos);
      }
      const despues = await this.leerUno(tx, id);
      await this.auditoria.registrar(tx, {
        accion: 'rol_editado',
        entidad: 'rol',
        entidadId: id,
        antes: this.resumen(antes),
        despues: this.resumen(despues),
      });
      const usuarios = await tx
        .selectDistinct({ id: usuarioRol.usuarioId })
        .from(usuarioRol)
        .where(eq(usuarioRol.rolId, id));
      return usuarios.map((u) => u.id);
    });
    await Promise.all(afectados.map((u) => this.permisos.invalidarPermisos(u)));
    return this.uno(id);
  }

  private resumen(r: RolAdmin) {
    return {
      nombre: r.nombre,
      descuentoMaxPct: r.descuentoMaxPct,
      inactividadMin: r.inactividadMin,
      permisos: r.permisos,
    };
  }

  private exigirQueElActorLosTiene(concedidos: Iterable<string>): void {
    const tiene = new Set(this.cls.get('permisos'));
    for (const c of concedidos)
      if (!tiene.has(c)) throw new ErrorNegocio('ESCALADA_DE_PRIVILEGIOS', 403);
  }

  private async guardarPermisos(tx: Tx, rolId: string, codigos: readonly string[]): Promise<void> {
    if (!codigos.length) return;
    const tenantId = this.tenantId();
    await tx
      .insert(rolPermiso)
      .values([...new Set(codigos)].map((permisoCodigo) => ({ tenantId, rolId, permisoCodigo })));
  }

  private tenantId(): string {
    const id = this.cls.get('tenantId');
    if (!id) throw new ErrorNegocio('NO_AUTENTICADO', 401);
    return id;
  }

  private uno(id: string): Promise<RolAdmin> {
    return this.bd.conTransaccion((tx) => this.leerUno(tx, id));
  }

  private async leerUno(tx: Tx, id: string): Promise<RolAdmin> {
    const [r] = await this.leer(tx, id);
    if (!r) throw new ErrorNegocio('NO_ENCONTRADO', 404);
    return r;
  }

  private async leer(tx: Tx, id?: string): Promise<RolAdmin[]> {
    const roles = await tx
      .select()
      .from(rol)
      .where(id ? eq(rol.id, id) : undefined)
      .orderBy(asc(rol.codigo));
    const ps = await tx
      .select({ rolId: rolPermiso.rolId, codigo: rolPermiso.permisoCodigo })
      .from(rolPermiso)
      .where(id ? eq(rolPermiso.rolId, id) : undefined);
    return roles.map((r) => ({
      id: r.id,
      codigo: r.codigo,
      nombre: r.nombre,
      descuentoMaxPct: r.descuentoMaxPct,
      inactividadMin: r.inactividadMin,
      esSistema: r.tenantId === null,
      permisos: ps
        .filter((p) => p.rolId === r.id)
        .map((p) => p.codigo)
        .sort(),
    }));
  }
}

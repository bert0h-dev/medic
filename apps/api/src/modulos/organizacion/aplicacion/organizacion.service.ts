import { Injectable } from '@nestjs/common';
import { type z } from 'zod';
import {
  type esquemaAreaCrear,
  type esquemaAreaEditar,
  type esquemaRecursoCrear,
  type esquemaRecursoEditar,
  type esquemaSedeCrear,
  type esquemaSedeEditar,
} from '@medic/shared';
import { and, asc, eq } from 'drizzle-orm';
import { ClsService } from 'nestjs-cls';

import { BaseDatos } from '../../../plataforma/bd/bd.module.js';
import { type Tx } from '../../../plataforma/bd/transaccion.js';
import { type ContextoPeticion } from '../../../plataforma/contexto/contexto.module.js';
import { ErrorNegocio } from '../../../plataforma/errores/error-negocio.js';
import { AuditoriaService } from '../../auditoria/index.js';
import { PermisosService } from '../../identidad/index.js';
import { actualizarAuditado, bloquear, primera, traducirErrorPg } from '../infra/escritura.js';
import { area, recurso, sede } from '../infra/tablas.js';

type Datos<T extends z.ZodType> = z.infer<T>;

@Injectable()
export class OrganizacionService {
  constructor(
    private readonly bd: BaseDatos,
    private readonly auditoria: AuditoriaService,
    private readonly permisos: PermisosService,
    private readonly cls: ClsService<ContextoPeticion>,
  ) {}

  private get tenantId(): string {
    const t = this.cls.get('tenantId');
    if (!t) throw new ErrorNegocio('NO_AUTENTICADO', 401);
    return t;
  }

  private get usuarioId(): string | undefined {
    return this.cls.get('usuarioId');
  }

  // --- sedes ---

  listarSedes() {
    return this.bd.conTransaccion((tx) => tx.select().from(sede).orderBy(asc(sede.codigo)));
  }

  async obtenerSede(id: string) {
    const [fila] = await this.bd.conTransaccion((tx) =>
      tx.select().from(sede).where(eq(sede.id, id)),
    );
    if (!fila) throw new ErrorNegocio('NO_ENCONTRADO', 404);
    return fila;
  }

  async crearSede(datos: Datos<typeof esquemaSedeCrear>) {
    const fila = await traducirErrorPg(() =>
      this.bd.conTransaccion(async (tx) => {
        const nueva = primera(
          await tx
            .insert(sede)
            .values({ ...datos, tenantId: this.tenantId, creadoPor: this.usuarioId ?? null })
            .returning(),
        );
        await this.auditoria.registrar(tx, {
          accion: 'crear',
          entidad: 'sede',
          entidadId: nueva.id,
          despues: datos,
        });
        return nueva;
      }),
    );
    // los usuarios con rol en "todas las sedes" ganan la nueva
    await this.permisos.invalidarPermisosTenant(this.tenantId);
    return fila;
  }

  editarSede(id: string, datos: Datos<typeof esquemaSedeEditar>) {
    return traducirErrorPg(() =>
      this.bd.conTransaccion((tx) =>
        actualizarAuditado(tx, this.auditoria, this.usuarioId, sede, 'sede', id, datos),
      ),
    );
  }

  /** No se puede desactivar la última sede activa. Invalida los permisos de todo el tenant. */
  async cambiarEstadoSede(id: string, activa: boolean) {
    const fila = await this.bd.conTransaccion(async (tx) => {
      await bloquear(tx, `sedes:${this.tenantId}`); // dos desactivaciones simultáneas no dejan 0 activas
      const [actual] = await tx.select().from(sede).where(eq(sede.id, id));
      if (!actual) throw new ErrorNegocio('NO_ENCONTRADO', 404);
      if (actual.activa === activa) return actual;
      if (!activa) {
        const activas = await tx.select({ id: sede.id }).from(sede).where(eq(sede.activa, true));
        if (activas.length <= 1) throw new ErrorNegocio('SEDE_UNICA_ACTIVA', 409);
      }
      await actualizarAuditado(
        tx,
        this.auditoria,
        this.usuarioId,
        sede,
        'sede',
        id,
        { activa },
        activa ? 'activar' : 'desactivar',
      );
      return { ...actual, activa };
    });
    await this.permisos.invalidarPermisosTenant(this.tenantId);
    return fila;
  }

  // --- áreas y recursos (siempre dentro de una sede del tenant) ---

  private async exigirSede(tx: Tx, sedeId: string): Promise<void> {
    const [s] = await tx.select({ id: sede.id }).from(sede).where(eq(sede.id, sedeId));
    if (!s) throw new ErrorNegocio('NO_ENCONTRADO', 404);
  }

  listarAreas(sedeId: string) {
    return this.bd.conTransaccion(async (tx) => {
      await this.exigirSede(tx, sedeId);
      return tx.select().from(area).where(eq(area.sedeId, sedeId)).orderBy(asc(area.nombre));
    });
  }

  crearArea(sedeId: string, datos: Datos<typeof esquemaAreaCrear>) {
    return traducirErrorPg(() =>
      this.bd.conTransaccion(async (tx) => {
        await this.exigirSede(tx, sedeId);
        const nueva = primera(
          await tx
            .insert(area)
            .values({
              ...datos,
              sedeId,
              tenantId: this.tenantId,
              creadoPor: this.usuarioId ?? null,
            })
            .returning(),
        );
        await this.auditoria.registrar(tx, {
          accion: 'crear',
          entidad: 'area',
          entidadId: nueva.id,
          despues: { ...datos, sedeId },
        });
        return nueva;
      }),
    );
  }

  editarArea(sedeId: string, id: string, datos: Datos<typeof esquemaAreaEditar>) {
    return traducirErrorPg(() =>
      this.bd.conTransaccion(async (tx) => {
        await this.exigirEnSede(tx, area, sedeId, id);
        return actualizarAuditado(tx, this.auditoria, this.usuarioId, area, 'area', id, datos);
      }),
    );
  }

  listarRecursos(sedeId: string) {
    return this.bd.conTransaccion(async (tx) => {
      await this.exigirSede(tx, sedeId);
      return tx
        .select()
        .from(recurso)
        .where(eq(recurso.sedeId, sedeId))
        .orderBy(asc(recurso.nombre));
    });
  }

  /** El área debe ser de la misma sede (la FK compuesta lo fuerza; aquí además se evita ver áreas de otro tenant). */
  private async exigirAreaDeSede(tx: Tx, sedeId: string, areaId: string): Promise<void> {
    const [a] = await tx
      .select({ id: area.id })
      .from(area)
      .where(and(eq(area.id, areaId), eq(area.sedeId, sedeId)));
    if (!a) throw new ErrorNegocio('VALIDACION', 400);
  }

  private async exigirEnSede(
    tx: Tx,
    tabla: typeof area | typeof recurso,
    sedeId: string,
    id: string,
  ) {
    const [f] = await tx
      .select({ id: tabla.id })
      .from(tabla)
      .where(and(eq(tabla.id, id), eq(tabla.sedeId, sedeId)));
    if (!f) throw new ErrorNegocio('NO_ENCONTRADO', 404);
  }

  crearRecurso(sedeId: string, datos: Datos<typeof esquemaRecursoCrear>) {
    return traducirErrorPg(() =>
      this.bd.conTransaccion(async (tx) => {
        await this.exigirSede(tx, sedeId);
        await this.exigirAreaDeSede(tx, sedeId, datos.areaId);
        const nuevo = primera(
          await tx
            .insert(recurso)
            .values({
              ...datos,
              sedeId,
              tenantId: this.tenantId,
              creadoPor: this.usuarioId ?? null,
            })
            .returning(),
        );
        await this.auditoria.registrar(tx, {
          accion: 'crear',
          entidad: 'recurso',
          entidadId: nuevo.id,
          despues: { ...datos, sedeId },
        });
        return nuevo;
      }),
    );
  }

  editarRecurso(sedeId: string, id: string, datos: Datos<typeof esquemaRecursoEditar>) {
    return traducirErrorPg(() =>
      this.bd.conTransaccion(async (tx) => {
        await this.exigirEnSede(tx, recurso, sedeId, id);
        if (datos.areaId) await this.exigirAreaDeSede(tx, sedeId, datos.areaId);
        return actualizarAuditado(
          tx,
          this.auditoria,
          this.usuarioId,
          recurso,
          'recurso',
          id,
          datos,
        );
      }),
    );
  }
}

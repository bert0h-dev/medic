import { Injectable } from '@nestjs/common';
import { type z } from 'zod';
import {
  type esquemaCambiarPrecio,
  type esquemaEspecialidadCrear,
  type esquemaEspecialidadEditar,
  type esquemaFiltroPrecios,
  type esquemaListaPrecioCrear,
  type esquemaListaPrecioEditar,
  type esquemaPrecioCrear,
  type esquemaServicioCrear,
  type esquemaServicioEditar,
  type esquemaTasaCrear,
} from '@medic/shared';
import { and, asc, eq, gte, isNull, lte, ne, or, type SQL } from 'drizzle-orm';
import { type AnyPgColumn, type PgTable } from 'drizzle-orm/pg-core';
import { ClsService } from 'nestjs-cls';

import { BaseDatos } from '../../../plataforma/bd/bd.module.js';
import { type Tx } from '../../../plataforma/bd/transaccion.js';
import { type ContextoPeticion } from '../../../plataforma/contexto/contexto.module.js';
import { ErrorNegocio } from '../../../plataforma/errores/error-negocio.js';
import { AuditoriaService } from '../../auditoria/index.js';
import {
  actualizarAuditado,
  bloquear,
  primera,
  sede,
  traducirErrorPg,
} from '../../organizacion/index.js';
import { especialidad, listaPrecio, precio, servicio, tasaImpuesto } from '../infra/tablas.js';

type Datos<T extends z.ZodType> = z.infer<T>;

const MS_DIA = 86_400_000;
/** 'YYYY-MM-DD' ± días (día civil, sin zona). */
const sumarDias = (f: string, d: number) =>
  new Date(Date.parse(`${f}T00:00:00Z`) + d * MS_DIA).toISOString().slice(0, 10);

@Injectable()
export class AdminCatalogosService {
  constructor(
    private readonly bd: BaseDatos,
    private readonly auditoria: AuditoriaService,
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

  private editar(
    tabla: Parameters<typeof actualizarAuditado>[3],
    entidad: string,
    id: string,
    cambios: Record<string, unknown>,
    accion?: string,
  ) {
    return traducirErrorPg(() =>
      this.bd.conTransaccion((tx) =>
        actualizarAuditado(tx, this.auditoria, this.usuarioId, tabla, entidad, id, cambios, accion),
      ),
    );
  }

  private crear<T extends Record<string, unknown>>(
    entidad: string,
    insertar: (tx: Tx) => Promise<{ id: string } & T>,
    despues: unknown,
  ) {
    return traducirErrorPg(() =>
      this.bd.conTransaccion(async (tx) => {
        const fila = await insertar(tx);
        await this.auditoria.registrar(tx, {
          accion: 'crear',
          entidad,
          entidadId: fila.id,
          despues,
        });
        return fila;
      }),
    );
  }

  /** Las FK no pasan por RLS: se verifica con una consulta normal que la referencia es de este tenant. */
  private async exigir(
    tx: Tx,
    tabla: PgTable & { id: AnyPgColumn },
    id: string | null | undefined,
  ) {
    if (!id) return;
    const [f] = await tx.select().from(tabla).where(eq(tabla.id, id)).limit(1);
    if (!f) throw new ErrorNegocio('VALIDACION', 400);
  }

  // --- especialidades y servicios ---

  listarEspecialidades() {
    return this.bd.conTransaccion((tx) =>
      tx.select().from(especialidad).orderBy(asc(especialidad.codigo)),
    );
  }

  crearEspecialidad(d: Datos<typeof esquemaEspecialidadCrear>) {
    return this.crear(
      'especialidad',
      async (tx) =>
        primera(
          await tx
            .insert(especialidad)
            .values({ ...d, tenantId: this.tenantId, creadoPor: this.usuarioId ?? null })
            .returning(),
        ),
      d,
    );
  }

  editarEspecialidad(id: string, d: Datos<typeof esquemaEspecialidadEditar>) {
    return this.editar(especialidad, 'especialidad', id, d);
  }

  listarServicios(activo?: boolean) {
    return this.bd.conTransaccion((tx) =>
      tx
        .select()
        .from(servicio)
        .where(activo === undefined ? undefined : eq(servicio.activo, activo))
        .orderBy(asc(servicio.codigo)),
    );
  }

  crearServicio(d: Datos<typeof esquemaServicioCrear>) {
    return this.crear(
      'servicio',
      async (tx) => {
        await this.exigir(tx, especialidad, d.especialidadId);
        return primera(
          await tx
            .insert(servicio)
            .values({ ...d, tenantId: this.tenantId, creadoPor: this.usuarioId ?? null })
            .returning(),
        );
      },
      d,
    );
  }

  editarServicio(id: string, d: Datos<typeof esquemaServicioEditar>) {
    return traducirErrorPg(() =>
      this.bd.conTransaccion(async (tx) => {
        await this.exigir(tx, especialidad, d.especialidadId);
        return actualizarAuditado(tx, this.auditoria, this.usuarioId, servicio, 'servicio', id, d);
      }),
    );
  }

  cambiarEstadoServicio(id: string, activo: boolean) {
    return this.editar(servicio, 'servicio', id, { activo }, activo ? 'activar' : 'desactivar');
  }

  // --- listas de precio ---

  listarListas() {
    return this.bd.conTransaccion((tx) =>
      tx.select().from(listaPrecio).orderBy(asc(listaPrecio.codigo)),
    );
  }

  crearLista(d: Datos<typeof esquemaListaPrecioCrear>) {
    return this.crear(
      'lista_precio',
      async (tx) =>
        primera(
          await tx
            .insert(listaPrecio)
            .values({ ...d, tenantId: this.tenantId, creadoPor: this.usuarioId ?? null })
            .returning(),
        ),
      d,
    );
  }

  editarLista(id: string, d: Datos<typeof esquemaListaPrecioEditar>) {
    return traducirErrorPg(() =>
      this.bd.conTransaccion(async (tx) => {
        await bloquear(tx, `lista-default:${this.tenantId}`);
        const [actual] = await tx.select().from(listaPrecio).where(eq(listaPrecio.id, id));
        if (!actual) throw new ErrorNegocio('NO_ENCONTRADO', 404);
        if (d.moneda && d.moneda !== actual.moneda) {
          const [p] = await tx
            .select({ id: precio.id })
            .from(precio)
            .where(eq(precio.listaPrecioId, id))
            .limit(1);
          if (p) throw new ErrorNegocio('MONEDA_CON_PRECIOS', 409); // los precios ya guardados quedarían en otra moneda
        }
        if (d.activa === false && actual.esDefault)
          throw new ErrorNegocio('LISTA_DEFAULT_INACTIVA', 409);
        return actualizarAuditado(
          tx,
          this.auditoria,
          this.usuarioId,
          listaPrecio,
          'lista_precio',
          id,
          d,
        );
      }),
    );
  }

  /** Una sola lista por defecto por tenant; el bloqueo hace atómico el cambio aunque haya peticiones simultáneas. */
  marcarListaDefault(id: string) {
    return traducirErrorPg(() =>
      this.bd.conTransaccion(async (tx) => {
        await bloquear(tx, `lista-default:${this.tenantId}`);
        const [lista] = await tx.select().from(listaPrecio).where(eq(listaPrecio.id, id));
        if (!lista) throw new ErrorNegocio('NO_ENCONTRADO', 404);
        if (!lista.activa) throw new ErrorNegocio('LISTA_DEFAULT_INACTIVA', 409);
        const previas = await tx
          .select({ id: listaPrecio.id })
          .from(listaPrecio)
          .where(and(eq(listaPrecio.esDefault, true), ne(listaPrecio.id, id)));
        for (const p of previas)
          await actualizarAuditado(
            tx,
            this.auditoria,
            this.usuarioId,
            listaPrecio,
            'lista_precio',
            p.id,
            {
              esDefault: false,
            },
          );
        return lista.esDefault
          ? lista
          : actualizarAuditado(
              tx,
              this.auditoria,
              this.usuarioId,
              listaPrecio,
              'lista_precio',
              id,
              {
                esDefault: true,
              },
            );
      }),
    );
  }

  // --- precios ---

  listarPrecios(f: Datos<typeof esquemaFiltroPrecios>) {
    const filtros: (SQL | undefined)[] = [
      f.listaPrecioId ? eq(precio.listaPrecioId, f.listaPrecioId) : undefined,
      f.servicioId ? eq(precio.servicioId, f.servicioId) : undefined,
      f.vigentesEn
        ? and(
            lte(precio.vigenteDesde, f.vigentesEn),
            or(isNull(precio.vigenteHasta), gte(precio.vigenteHasta, f.vigentesEn)),
          )
        : undefined,
    ];
    return this.bd.conTransaccion((tx) =>
      tx
        .select()
        .from(precio)
        .where(and(...filtros))
        .orderBy(asc(precio.servicioId), asc(precio.vigenteDesde)),
    );
  }

  private async insertarPrecio(tx: Tx, d: Datos<typeof esquemaPrecioCrear>) {
    await this.exigir(tx, listaPrecio, d.listaPrecioId);
    await this.exigir(tx, servicio, d.servicioId);
    await this.exigir(tx, sede, d.sedeId);
    const { desde, hasta, ...resto } = d;
    const nuevo = primera(
      await tx
        .insert(precio)
        .values({
          ...resto,
          tenantId: this.tenantId,
          vigenteDesde: desde,
          vigenteHasta: hasta ?? null,
          creadoPor: this.usuarioId ?? null,
        })
        .returning(),
    );
    await this.auditoria.registrar(tx, {
      accion: 'crear',
      entidad: 'precio',
      entidadId: nuevo.id,
      despues: d,
    });
    return nuevo;
  }

  /** Un traslape (EXCLUDE) sale como 409 VIGENCIA_TRASLAPADA. */
  crearPrecio(d: Datos<typeof esquemaPrecioCrear>) {
    return traducirErrorPg(() => this.bd.conTransaccion((tx) => this.insertarPrecio(tx, d)));
  }

  private async cerrar(
    tx: Tx,
    tabla: typeof precio | typeof tasaImpuesto,
    entidad: string,
    id: string,
    hasta: string,
  ) {
    const [actual] = await tx.select().from(tabla).where(eq(tabla.id, id));
    if (!actual) throw new ErrorNegocio('NO_ENCONTRADO', 404);
    if (actual.vigenteHasta !== null) throw new ErrorNegocio('VIGENCIA_YA_CERRADA', 409); // solo vigencias abiertas
    if (hasta < actual.vigenteDesde) throw new ErrorNegocio('VALIDACION', 400);
    return actualizarAuditado(
      tx,
      this.auditoria,
      this.usuarioId,
      tabla,
      entidad,
      id,
      { vigenteHasta: hasta },
      'cerrar',
    );
  }

  cerrarPrecio(id: string, hasta: string) {
    return traducirErrorPg(() =>
      this.bd.conTransaccion((tx) => this.cerrar(tx, precio, 'precio', id, hasta)),
    );
  }

  /** Cierra el precio vigente el día anterior a `desde` y crea el nuevo desde `desde`, en una sola transacción. */
  cambiarPrecio(d: Datos<typeof esquemaCambiarPrecio>) {
    return traducirErrorPg(() =>
      this.bd.conTransaccion(async (tx) => {
        const [actual] = await tx.select().from(precio).where(eq(precio.id, d.precioId));
        if (!actual) throw new ErrorNegocio('NO_ENCONTRADO', 404);
        // desde > vigente_desde: si no, el cierre quedaría antes de empezar (VALIDACION)
        const cerrado = await this.cerrar(tx, precio, 'precio', d.precioId, sumarDias(d.desde, -1));
        const nuevo = await this.insertarPrecio(tx, {
          listaPrecioId: actual.listaPrecioId,
          servicioId: actual.servicioId,
          medicoId: actual.medicoId,
          sedeId: actual.sedeId,
          monto: d.monto,
          desde: d.desde,
          hasta: null,
        });
        return { cerrado, nuevo };
      }),
    );
  }

  // --- tasas de impuesto ---

  listarTasas() {
    return this.bd.conTransaccion((tx) =>
      tx
        .select()
        .from(tasaImpuesto)
        .orderBy(asc(tasaImpuesto.categoriaFiscal), asc(tasaImpuesto.vigenteDesde)),
    );
  }

  crearTasa(d: Datos<typeof esquemaTasaCrear>) {
    const { desde, hasta, ...resto } = d;
    return this.crear(
      'tasa_impuesto',
      async (tx) => {
        await this.exigir(tx, sede, d.sedeId);
        return primera(
          await tx
            .insert(tasaImpuesto)
            .values({
              ...resto,
              tasa: d.tasa ?? null,
              tenantId: this.tenantId,
              vigenteDesde: desde,
              vigenteHasta: hasta ?? null,
              creadoPor: this.usuarioId ?? null,
            })
            .returning(),
        );
      },
      d,
    );
  }

  cerrarTasa(id: string, hasta: string) {
    return traducirErrorPg(() =>
      this.bd.conTransaccion((tx) => this.cerrar(tx, tasaImpuesto, 'tasa_impuesto', id, hasta)),
    );
  }
}

import { randomUUIDv7 } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';

import { type Tx } from '../../../plataforma/bd/transaccion.js';
import { type ContextoPeticion } from '../../../plataforma/contexto/contexto.module.js';
import { limpiarSensibles, soloCambios } from '../dominio/sanitizar.js';
import { evento } from '../infra/evento.js';

export interface DatosEvento {
  /** `leer`, `crear`, `actualizar`, `login`, `login_fallido`, ... */
  accion: string;
  entidad?: string;
  entidadId?: string | undefined;
  pacienteId?: string | undefined;
  /** Si se dan ambos como objetos se guardan solo los campos que cambiaron. */
  antes?: unknown;
  despues?: unknown;
  motivo?: string;
  // Lo que falte se toma del contexto de la petición (CLS). Se indica a mano donde aún no hay
  // contexto (login) o el usuario es otro; `null` fuerza "sin valor" aunque el contexto tenga uno.
  tenantId?: string;
  usuarioId?: string | null;
  sesionId?: string | null;
  sedeId?: string | null;
  roles?: string[];
  ip?: string | null;
  userAgent?: string | null;
}

const esObjeto = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);

@Injectable()
export class AuditoriaService {
  constructor(private readonly cls: ClsService<ContextoPeticion>) {}

  /**
   * Escribe el evento con la `tx` recibida: misma transacción que el cambio auditado (si esta falla, no
   * queda evento). El tenant del evento debe ser el de la transacción; si no, la RLS rechaza el insert.
   */
  async registrar(tx: Tx, d: DatosEvento): Promise<void> {
    const tenantId = d.tenantId ?? this.cls.get('tenantId');
    if (!tenantId) throw new Error('AuditoriaService.registrar sin tenant');
    let { antes, despues } = d;
    if (esObjeto(antes) && esObjeto(despues)) ({ antes, despues } = soloCambios(antes, despues));
    const roles = d.roles ?? this.cls.get('roles');
    const userAgent = d.userAgent === undefined ? this.cls.get('userAgent') : d.userAgent;

    await tx.insert(evento).values({
      id: randomUUIDv7(),
      tenantId,
      // fijada aquí con precisión de milisegundos: el JSON canónico del sellado es reproducible
      ocurridoEn: new Date(),
      usuarioId: d.usuarioId === undefined ? (this.cls.get('usuarioId') ?? null) : d.usuarioId,
      roles: roles?.length ? roles : null,
      sedeId: d.sedeId === undefined ? (this.cls.get('sedeActivaId') ?? null) : d.sedeId,
      ip: d.ip === undefined ? (this.cls.get('ip') ?? null) : d.ip,
      userAgent: userAgent?.slice(0, 512) ?? null,
      sesionId: d.sesionId === undefined ? (this.cls.get('sesionId') ?? null) : d.sesionId,
      accion: d.accion,
      entidad: d.entidad ?? null,
      entidadId: d.entidadId ?? null,
      pacienteId: d.pacienteId ?? null,
      antes: antes === undefined ? null : limpiarSensibles(antes),
      despues: despues === undefined ? null : limpiarSensibles(despues),
      motivo: d.motivo ?? null,
    });
  }
}

import { inet, jsonb, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { auditoria } from '../../../plataforma/bd/esquema/index.js';

// Solo para tipar los INSERT. Va FUERA de infra/tablas.ts a propósito: drizzle-kit no modela tablas
// particionadas y generaría un CREATE TABLE que choca con la migración manual 0013.
export const evento = auditoria.table('evento', {
  id: uuid().notNull(),
  tenantId: uuid('tenant_id').notNull(),
  ocurridoEn: timestamp('ocurrido_en', { withTimezone: true }).notNull(),
  usuarioId: uuid('usuario_id'),
  roles: text().array(),
  sedeId: uuid('sede_id'),
  ip: inet(),
  userAgent: text('user_agent'),
  sesionId: uuid('sesion_id'),
  accion: text().notNull(),
  entidad: text(),
  entidadId: uuid('entidad_id'),
  pacienteId: uuid('paciente_id'),
  antes: jsonb(),
  despues: jsonb(),
  motivo: text(),
});

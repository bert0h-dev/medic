// Un esquema de PostgreSQL por módulo del backend (docs/arquitectura/02-modelo-de-datos.md).
import { pgSchema } from 'drizzle-orm/pg-core';

export const identidad = pgSchema('identidad');
export const organizacion = pgSchema('organizacion');
export const catalogos = pgSchema('catalogos');
export const pacientes = pgSchema('pacientes');
export const medicos = pgSchema('medicos');
export const agenda = pgSchema('agenda');
export const expediente = pgSchema('expediente');
export const firma = pgSchema('firma');
export const caja = pgSchema('caja');
export const facturacion = pgSchema('facturacion');
export const notificaciones = pgSchema('notificaciones');
export const auditoria = pgSchema('auditoria');
export const plataforma = pgSchema('plataforma');
export const reportes = pgSchema('reportes');

// Migración de datos (ADR-009): fuera de RLS, solo para el rol de migración.
export const staging = pgSchema('staging');

/** Nombres de los esquemas de módulo (sin staging). */
export const ESQUEMAS_MODULO = [
  'identidad',
  'organizacion',
  'catalogos',
  'pacientes',
  'medicos',
  'agenda',
  'expediente',
  'firma',
  'caja',
  'facturacion',
  'notificaciones',
  'auditoria',
  'plataforma',
  'reportes',
] as const;

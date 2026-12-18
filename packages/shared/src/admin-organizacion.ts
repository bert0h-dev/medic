import { z } from 'zod';

import { MONEDAS } from './localizacion.js';

export const TIPOS_AREA = [
  'consulta',
  'laboratorio',
  'imagen',
  'farmacia',
  'administracion',
] as const;
export const TIPOS_RECURSO = ['consultorio', 'equipo', 'sala'] as const;

/** Zona IANA ("America/Tijuana" o "UTC"); Intl rechaza las que no existen. */
export const esquemaZonaHoraria = z.string().refine((z) => {
  if (z !== 'UTC' && !/^[A-Za-z]+(\/[A-Za-z0-9_+-]+)+$/.test(z)) return false;
  try {
    new Intl.DateTimeFormat('es', { timeZone: z });
    return true;
  } catch {
    return false;
  }
}, 'Zona horaria IANA inválida');

const texto = z.string().trim().min(1).max(200);

export const esquemaSedeCrear = z.strictObject({
  codigo: z.string().trim().min(1).max(30),
  nombre: texto,
  zonaHoraria: esquemaZonaHoraria,
  monedaBase: z.enum(MONEDAS),
  direccion: z.record(z.string(), z.string()).nullable().optional(),
  clues: z.string().trim().min(1).max(30).nullable().optional(),
  telefono: z.string().trim().min(1).max(30).nullable().optional(),
});
export const esquemaSedeEditar = esquemaSedeCrear.partial();

export const esquemaAreaCrear = z.strictObject({
  nombre: texto,
  tipo: z.enum(TIPOS_AREA),
  centroCostos: z.string().trim().min(1).max(50).nullable().optional(),
});
export const esquemaAreaEditar = esquemaAreaCrear.partial();

export const esquemaRecursoCrear = z.strictObject({
  areaId: z.uuid(),
  tipo: z.enum(TIPOS_RECURSO),
  nombre: texto,
});
export const esquemaRecursoEditar = esquemaRecursoCrear
  .partial()
  .extend({ activo: z.boolean().optional() });

import { randomInt } from 'node:crypto';

import { CONTRASENAS_COMUNES } from './contrasenas-comunes.js';

// Política de contraseñas (arquitectura/03 §2). Lógica pura.
export const LONGITUD_MINIMA = 12;

export type MotivoDebil = 'corta' | 'igual_a_la_actual' | 'contiene_datos_personales' | 'comun';

/** Partes del nombre/correo de al menos 4 letras que no deben aparecer dentro de la contraseña. */
const fragmentos = (datos: { email: string; nombre: string; apellidos: string }): string[] =>
  [datos.email.split('@')[0] ?? '', ...datos.nombre.split(/\s+/), ...datos.apellidos.split(/\s+/)]
    .map((f) => f.toLowerCase())
    .filter((f) => f.length >= 4);

/** null = válida. */
export function motivoDeContrasenaDebil(
  nueva: string,
  actual: string,
  datos: { email: string; nombre: string; apellidos: string },
): MotivoDebil | null {
  if (nueva.length < LONGITUD_MINIMA) return 'corta';
  if (nueva === actual) return 'igual_a_la_actual';
  const minus = nueva.toLowerCase();
  if (minus.includes(datos.email.toLowerCase()) || fragmentos(datos).some((f) => minus.includes(f)))
    return 'contiene_datos_personales';
  if (CONTRASENAS_COMUNES.has(minus)) return 'comun';
  return null;
}

// Sin 0/O/1/l/I: se lee y dicta sin ambigüedad
const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

/** 16 caracteres (~93 bits) mostrados como XXXX-XXXX-XXXX-XXXX (19 con guiones). */
export function generarContrasenaTemporal(): string {
  const c = Array.from({ length: 16 }, () => ALFABETO[randomInt(ALFABETO.length)]).join('');
  return [0, 4, 8, 12].map((i) => c.slice(i, i + 4)).join('-');
}

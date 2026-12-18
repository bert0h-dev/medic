import { createHash, randomBytes } from 'node:crypto';

// Códigos de recuperación del 2FA (arquitectura/03 §2). Lógica pura.
export const CANTIDAD_CODIGOS = 10;
const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; // base32

/** 16 caracteres base32 (80 bits), mostrados como XXXXXXXX-XXXXXXXX. */
function generarCodigo(): string {
  const bytes = randomBytes(16);
  // 32 símbolos: cada byte & 31 es uniforme, sin sesgo
  const c = Array.from(bytes, (b) => ALFABETO[b & 31]).join('');
  return `${c.slice(0, 8)}-${c.slice(8)}`;
}

export const generarCodigos = (): string[] =>
  Array.from({ length: CANTIDAD_CODIGOS }, generarCodigo);

/** Mayúsculas, sin guiones ni espacios. */
export const normalizarCodigo = (codigo: string): string =>
  codigo.replace(/[\s-]/g, '').toUpperCase();

export const hashDeCodigo = (codigo: string): string =>
  createHash('sha256').update(normalizarCodigo(codigo)).digest('hex');

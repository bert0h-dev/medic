import { randomBytes } from 'node:crypto';

import { hash, verify } from '@node-rs/argon2';

// Argon2id (el algoritmo por defecto de @node-rs/argon2): 64 MiB, t=3 (arquitectura/03 §2, ADR-007)
const PARAMETROS = { memoryCost: 65_536, timeCost: 3, parallelism: 1 } as const;

export const hashearContrasena = (contrasena: string): Promise<string> =>
  hash(contrasena, PARAMETROS);

/** Hash de una contraseña aleatoria que nadie conoce: sirve para gastar el mismo tiempo cuando no hay hash real. */
const hashFicticio = hashearContrasena(randomBytes(24).toString('base64url'));

/** false ante cualquier fallo (hash malformado incluido): nunca revela por qué. */
export async function verificarContrasena(
  hashAlmacenado: string | null | undefined,
  contrasena: string,
): Promise<boolean> {
  if (!hashAlmacenado) {
    await verify(await hashFicticio, contrasena).catch(() => false);
    return false;
  }
  return verify(hashAlmacenado, contrasena).catch(() => false);
}

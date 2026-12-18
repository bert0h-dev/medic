import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

// Formato: [1 byte versión][12 bytes IV][16 bytes tag][ciphertext]; la versión permite rotar la clave o el algoritmo.
const VERSION = 1;
const LONG_IV = 12;
const LONG_TAG = 16;

export function cifrar(secreto: string, clave: Buffer): Buffer {
  const iv = randomBytes(LONG_IV);
  const cifrador = createCipheriv('aes-256-gcm', clave, iv);
  const texto = Buffer.concat([cifrador.update(secreto, 'utf8'), cifrador.final()]);
  return Buffer.concat([Buffer.from([VERSION]), iv, cifrador.getAuthTag(), texto]);
}

/** Lanza si la versión es desconocida o el tag no valida (dato alterado o clave equivocada). */
export function descifrar(datos: Buffer, clave: Buffer): string {
  if (datos.length < 1 + LONG_IV + LONG_TAG || datos[0] !== VERSION)
    throw new Error('Secreto TOTP con formato desconocido');
  const iv = datos.subarray(1, 1 + LONG_IV);
  const tag = datos.subarray(1 + LONG_IV, 1 + LONG_IV + LONG_TAG);
  const descifrador = createDecipheriv('aes-256-gcm', clave, iv);
  descifrador.setAuthTag(tag);
  return Buffer.concat([
    descifrador.update(datos.subarray(1 + LONG_IV + LONG_TAG)),
    descifrador.final(),
  ]).toString('utf8');
}

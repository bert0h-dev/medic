import { type Redis } from 'ioredis';

import { ErrorNegocio } from '../errores/error-negocio.js';

/**
 * Limita a `max` peticiones por clave en una ventana de `ventanaSeg`; al excederla lanza 429
 * con `Retry-After`. shortcut: ventana fija (permite hasta 2x max alrededor del cambio de
 * ventana); pasar a ventana deslizante si hiciera falta un límite más estricto.
 * Si Redis falla el error se propaga (falla cerrado): mejor 500 que perder el límite en el login.
 */
export async function limitarPeticiones(
  redis: Redis,
  clave: string,
  max: number,
  ventanaSeg = 60,
): Promise<void> {
  // MULTI: INCR + EXPIRE NX (solo al crear la ventana) + TTL, en una sola ida y vuelta
  const resultado = await redis
    .multi()
    .incr(clave)
    .expire(clave, ventanaSeg, 'NX')
    .ttl(clave)
    .exec();
  const usos = Number(resultado?.[0]?.[1]);
  const ttl = Number(resultado?.[2]?.[1]);
  if (!Number.isFinite(usos)) throw new Error('Redis no devolvió el contador del límite');
  if (usos > max) {
    const espera = ttl > 0 ? ttl : ventanaSeg; // ttl -1: clave sin expiración (no debería ocurrir)
    if (ttl < 0) await redis.expire(clave, ventanaSeg);
    throw new ErrorNegocio('DEMASIADAS_PETICIONES', 429, undefined, {
      'Retry-After': String(espera),
    });
  }
}

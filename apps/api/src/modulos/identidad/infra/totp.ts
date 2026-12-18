import { generateSecret, generateURI, verifySync } from 'otplib';

const EMISOR = 'CMP';

export const nuevoSecreto = (): string => generateSecret();

/** URI otpauth:// para el QR (SHA1, 6 dígitos y 30 s son los valores por defecto de otplib). */
export const uriOtpauth = (secreto: string, email: string): string =>
  generateURI({ issuer: EMISOR, label: email, secret: secreto });

/**
 * RFC 6238 con tolerancia de ±1 paso (30 s). Anti-replay: se rechaza un paso <= `ultimoPaso`.
 * Devuelve el paso aceptado o null.
 */
export function verificarTotp(
  secreto: string,
  codigo: string,
  ultimoPaso: number | null,
): number | null {
  if (!/^\d{6}$/.test(codigo)) return null;
  const r = verifySync({
    secret: secreto,
    token: codigo,
    strategy: 'totp',
    algorithm: 'sha1',
    digits: 6,
    period: 30,
    epochTolerance: 30,
    ...(ultimoPaso !== null && { afterTimeStep: ultimoPaso }),
  });
  // el tipo de retorno une TOTP y HOTP; con strategy 'totp' siempre trae timeStep
  return r.valid && 'timeStep' in r ? r.timeStep : null;
}

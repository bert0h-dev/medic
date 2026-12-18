import { ClsServiceManager } from 'nestjs-cls';
import { type LoggerOptions } from 'pino';

import { type NivelLog } from '../config/config.js';

const NIVEL_PINO: Record<NivelLog, string> = {
  error: 'error',
  warn: 'warn',
  log: 'info',
  debug: 'debug',
  verbose: 'trace',
};

const CLAVES_SENSIBLES = [
  'password',
  'contrasena',
  'pin',
  'token',
  'authorization',
  'cookie',
  'contenido',
  'diagnostico',
  'curp',
];

/** Raíz y hasta 2 niveles de anidación (doc 03: nunca datos clínicos ni credenciales en logs). */
export const RUTAS_REDACTADAS = [
  ...CLAVES_SENSIBLES.flatMap((c) => [c, `*.${c}`, `*.*.${c}`]),
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]', // el token de sesión viaja en Set-Cookie
];

/** JSON a stdout; cada línea lleva el traceId del contexto si hay uno activo. */
export const opcionesPino = (nivel: NivelLog): LoggerOptions => ({
  level: NIVEL_PINO[nivel],
  redact: { paths: RUTAS_REDACTADAS, censor: '[REDACTADO]' },
  mixin: () => {
    const cls = ClsServiceManager.getClsService();
    return cls.isActive() ? { traceId: cls.getId() } : {};
  },
});

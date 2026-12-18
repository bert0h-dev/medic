import type { Idioma } from '@medic/shared';

/** Textos traducibles del backend (hoy solo errores). `en` debe tener las mismas claves que `es`. */
const es = {
  'error.VALIDACION.title': 'Datos inválidos',
  'error.VALIDACION.detail': 'Revisa los campos marcados.',
  'error.NO_AUTENTICADO.title': 'No autenticado',
  'error.NO_AUTENTICADO.detail': 'Inicia sesión para continuar.',
  'error.ACCESO_DENEGADO.title': 'Acceso denegado',
  'error.ACCESO_DENEGADO.detail': 'No tienes permiso para realizar esta acción.',
  'error.NO_ENCONTRADO.title': 'No encontrado',
  'error.NO_ENCONTRADO.detail': 'El recurso solicitado no existe.',
  'error.CONFLICTO.title': 'Conflicto',
  'error.CONFLICTO.detail': 'La operación entra en conflicto con el estado actual.',
  'error.REGLA_DE_NEGOCIO.title': 'Regla de negocio',
  'error.REGLA_DE_NEGOCIO.detail': 'La operación no cumple una regla de negocio.',
  'error.DEMASIADAS_PETICIONES.title': 'Demasiadas peticiones',
  'error.DEMASIADAS_PETICIONES.detail': 'Espera un momento e inténtalo de nuevo.',
  'error.CREDENCIALES_INVALIDAS.title': 'Credenciales inválidas',
  'error.CREDENCIALES_INVALIDAS.detail': 'La clínica, el correo o la contraseña no son correctos.',
  'error.CUENTA_BLOQUEADA.title': 'Cuenta bloqueada temporalmente',
  'error.CUENTA_BLOQUEADA.detail':
    'Demasiados intentos fallidos. Inténtalo de nuevo en {minutos} minuto(s).',
  'error.SEGUNDO_FACTOR_REQUERIDO.title': 'Segundo factor requerido',
  'error.SEGUNDO_FACTOR_REQUERIDO.detail': 'Completa la verificación en dos pasos para continuar.',
  'error.CODIGO_INVALIDO.title': 'Código inválido',
  'error.CODIGO_INVALIDO.detail': 'El código no es correcto o ya fue usado.',
  'error.CABECERA_REQUERIDA.title': 'Cabecera requerida',
  'error.CABECERA_REQUERIDA.detail': 'Falta la cabecera X-Requested-With.',
  'error.ERROR_INTERNO.title': 'Error interno',
  'error.ERROR_INTERNO.detail': 'Ocurrió un error inesperado. Si persiste, indica el traceId.',
};

const en: typeof es = {
  'error.VALIDACION.title': 'Invalid data',
  'error.VALIDACION.detail': 'Check the highlighted fields.',
  'error.NO_AUTENTICADO.title': 'Not authenticated',
  'error.NO_AUTENTICADO.detail': 'Sign in to continue.',
  'error.ACCESO_DENEGADO.title': 'Access denied',
  'error.ACCESO_DENEGADO.detail': 'You do not have permission to perform this action.',
  'error.NO_ENCONTRADO.title': 'Not found',
  'error.NO_ENCONTRADO.detail': 'The requested resource does not exist.',
  'error.CONFLICTO.title': 'Conflict',
  'error.CONFLICTO.detail': 'The operation conflicts with the current state.',
  'error.REGLA_DE_NEGOCIO.title': 'Business rule',
  'error.REGLA_DE_NEGOCIO.detail': 'The operation does not satisfy a business rule.',
  'error.DEMASIADAS_PETICIONES.title': 'Too many requests',
  'error.DEMASIADAS_PETICIONES.detail': 'Wait a moment and try again.',
  'error.CREDENCIALES_INVALIDAS.title': 'Invalid credentials',
  'error.CREDENCIALES_INVALIDAS.detail': 'The clinic, email or password is incorrect.',
  'error.CUENTA_BLOQUEADA.title': 'Account temporarily locked',
  'error.CUENTA_BLOQUEADA.detail': 'Too many failed attempts. Try again in {minutos} minute(s).',
  'error.SEGUNDO_FACTOR_REQUERIDO.title': 'Second factor required',
  'error.SEGUNDO_FACTOR_REQUERIDO.detail': 'Complete two-step verification to continue.',
  'error.CODIGO_INVALIDO.title': 'Invalid code',
  'error.CODIGO_INVALIDO.detail': 'The code is incorrect or has already been used.',
  'error.CABECERA_REQUERIDA.title': 'Required header',
  'error.CABECERA_REQUERIDA.detail': 'The X-Requested-With header is missing.',
  'error.ERROR_INTERNO.title': 'Internal error',
  'error.ERROR_INTERNO.detail': 'An unexpected error occurred. If it persists, quote the traceId.',
};

export const MENSAJES: Record<Idioma, Record<string, string>> = { es, en };
export type ClaveMensaje = keyof typeof es;

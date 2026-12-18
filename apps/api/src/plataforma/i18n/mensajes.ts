import { errores } from '@medic/i18n';
import type { Idioma } from '@medic/shared';

type PorCodigo = Record<string, { title: string; detail: string }>;

/** Aplana `errores` (código -> {title, detail}) a la clave `error.<CODIGO>.<campo>` que usa `traducir`. */
const aplanar = (porCodigo: PorCodigo): Record<string, string> =>
  Object.fromEntries(
    Object.entries(porCodigo).flatMap(([codigo, m]) => [
      [`error.${codigo}.title`, m.title],
      [`error.${codigo}.detail`, m.detail],
    ]),
  );

export const MENSAJES: Record<Idioma, Record<string, string>> = {
  es: aplanar(errores.es),
  en: aplanar(errores.en),
};

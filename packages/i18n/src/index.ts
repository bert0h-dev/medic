import errEn from './en/errores.json' with { type: 'json' };
import en from './en/web.json' with { type: 'json' };
import errEs from './es/errores.json' with { type: 'json' };
import es from './es/web.json' with { type: 'json' };

export const idiomas = ['es', 'en'] as const;
export type Idioma = (typeof idiomas)[number];

/** Recursos de i18next: un namespace `web` por idioma (los textos del personal en la SPA). */
export const recursos = { es: { web: es }, en: { web: en } } as const;
export const espacioPorDefecto = 'web';

/** Namespace `errores` (API): código de error -> { title, detail } con `{param}` interpolable. */
export const errores = { es: errEs, en: errEn } as const;

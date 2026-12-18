import en from './en/web.json' with { type: 'json' };
import es from './es/web.json' with { type: 'json' };

export const idiomas = ['es', 'en'] as const;
export type Idioma = (typeof idiomas)[number];

/** Recursos de i18next: un namespace `web` por idioma (los textos del personal en la SPA). */
export const recursos = { es: { web: es }, en: { web: en } } as const;
export const espacioPorDefecto = 'web';

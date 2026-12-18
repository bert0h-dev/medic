import { espacioPorDefecto, recursos } from '@medic/i18n';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

// Idioma inicial es; tras el login se usa usuario.idioma
void i18n.use(initReactI18next).init({
  resources: recursos,
  lng: 'es',
  fallbackLng: 'es',
  defaultNS: espacioPorDefecto,
  ns: [espacioPorDefecto],
  interpolation: { escapeValue: false },
  returnNull: false,
});

export default i18n;

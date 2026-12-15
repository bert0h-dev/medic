/**
 * Conventional Commits en español.
 * Ejemplo: feat(agenda): política de no-show por especialidad
 * Ámbitos sugeridos: los módulos del backend, web, portal, shared, ui, i18n, infra, docs, deps, ci.
 */
export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'subject-case': [0],
    'body-max-line-length': [1, 'always', 120],
  },
};

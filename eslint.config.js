// Configuración de ESLint para todo el monorepo (flat config).
// Ver docs/arquitectura/07-estructura-del-monorepo.md §2 para las reglas de fronteras.
import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import prettier from 'eslint-config-prettier';
import boundaries from 'eslint-plugin-boundaries';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

const API = 'apps/api/src';

export default defineConfig(
  globalIgnores([
    '**/node_modules/',
    '**/dist/',
    '**/coverage/',
    '**/.turbo/',
    'analisis/',
    'docs/',
  ]),

  js.configs.recommended,

  // TypeScript con reglas que usan información de tipos
  {
    files: ['**/*.{ts,tsx,mts,cts}'],
    extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      // Los módulos de NestJS son clases vacías con decorador
      '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }],
    },
  },

  // Archivos de configuración en JS (sin información de tipos)
  {
    files: ['**/*.{js,mjs,cjs}'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.node },
  },

  // NestJS declara sus opciones como clases (NestApplicationOptions, etc.) y se
  // usan con objetos literales; la regla no admite excepciones, así que se apaga en el backend
  {
    files: ['apps/api/**/*.ts'],
    rules: { '@typescript-eslint/no-unsafe-class-instance-assignment': 'off' },
  },

  // Frontend: navegador + reglas de hooks
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: { globals: globals.browser },
    // TanStack Router redirige lanzando `redirect(...)`
    rules: { '@typescript-eslint/only-throw-error': 'off' },
  },

  // Pruebas: se relajan algunas reglas estrictas
  {
    files: ['**/*.test.{ts,tsx}', '**/*.spec.ts', '**/test/**/*.ts', 'apps/web/e2e/**/*.ts'],
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/no-floating-promises': 'off',
    },
  },

  // ── Fronteras del backend (monolito modular, ADR-001) ─────────────────────────
  // Un módulo solo puede importar de otro módulo su API pública (index.ts),
  // además de la capa de plataforma. Los imports dentro del mismo módulo no se revisan.
  {
    files: [`${API}/**/*.ts`],
    plugins: { boundaries },
    settings: {
      'import/resolver': { typescript: { alwaysTryTypes: true, noWarnOnMultipleProjects: true } },
      'boundaries/elements': [
        { type: 'modulo', pattern: `${API}/modulos/*`, partialMatch: false, capture: ['nombre'] },
        { type: 'plataforma', pattern: `${API}/plataforma`, partialMatch: false },
      ],
      // main.*.ts y app.module.ts no son una carpeta: se clasifican como archivos
      'boundaries/files': [{ pattern: `${API}/*.ts`, category: 'arranque' }],
    },
    rules: {
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          message:
            'Import no permitido: entre módulos solo se usa su index.ts (API pública) y plataforma no depende de los módulos (ADR-001).',
          policies: [
            // plataforma es infraestructura compartida: no conoce a los módulos
            {
              from: { element: { type: 'plataforma' } },
              allow: { to: { element: { type: 'plataforma' } } },
            },
            // un módulo usa plataforma y la API pública de otros módulos
            {
              from: { element: { type: 'modulo' } },
              allow: [
                { to: { element: { type: 'plataforma' } } },
                { to: { element: { type: 'modulo', fileInternalPath: 'index.ts' } } },
              ],
            },
            // main.*.ts y app.module.ts arman la aplicación
            {
              from: { file: { categories: 'arranque' } },
              allow: [
                { to: { element: { type: 'plataforma' } } },
                { to: { file: { categories: 'arranque' } } },
                {
                  to: {
                    element: { type: 'modulo', fileInternalPath: ['index.ts', '*.module.ts'] },
                  },
                },
              ],
            },
          ],
        },
      ],
    },
  },

  // Los módulos acceden a la BD solo con BaseDatos (transacción con tenant, ADR-002)
  {
    files: [`${API}/modulos/**/*.ts`],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/conexiones/conexiones.module.js'],
              importNames: ['POOL_BD'],
              message: 'Usa BaseDatos.conTransaccion (ADR-002).',
            },
          ],
        },
      ],
    },
  },

  // La capa de dominio es lógica pura: sin framework ni acceso a datos (ver doc 07 §2)
  {
    files: [`${API}/modulos/*/dominio/**/*.ts`],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@nestjs/*', 'drizzle-orm', 'drizzle-orm/*', 'pg', 'ioredis', 'bullmq'],
              message: 'dominio/ es lógica pura: sin NestJS, base de datos ni colas.',
            },
            {
              group: ['../aplicacion/*', '../infra/*', '../http/*', '../eventos/*', '../jobs/*'],
              message: 'dominio/ no depende de las otras capas del módulo.',
            },
          ],
        },
      ],
    },
  },

  // Siempre al final: desactiva reglas de estilo que choquen con Prettier
  prettier,
);

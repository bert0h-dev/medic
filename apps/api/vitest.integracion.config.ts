import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.int.spec.ts'],
    setupFiles: ['test/integracion/cargar-env.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});

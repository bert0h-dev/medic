import { existsSync } from 'node:fs';

import { defineConfig, devices } from '@playwright/test';

// Las pruebas (y la API que se levanta) leen la configuración del .env de la raíz
if (existsSync('../../.env')) process.loadEnvFile('../../.env');

// E2E contra la API real en local; no corre en el CI (necesita Neon y Upstash).
export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  timeout: 90_000,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:5173',
    ...devices['Desktop Chrome'],
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'pnpm --filter @medic/api dev',
      cwd: '../..',
      url: 'http://localhost:3000/salud/vivo',
      reuseExistingServer: true,
      timeout: 120_000,
    },
    {
      command: 'pnpm --filter @medic/web dev',
      cwd: '../..',
      url: 'http://localhost:5173',
      reuseExistingServer: true,
      timeout: 60_000,
    },
  ],
});

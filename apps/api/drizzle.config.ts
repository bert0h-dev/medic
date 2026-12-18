import { defineConfig } from 'drizzle-kit';

// drizzle-kit corre con las variables ya cargadas (ver scripts db:* en package.json)
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/plataforma/bd/esquema/index.ts',
  out: './db/migraciones',
  dbCredentials: { url: process.env['DATABASE_URL_MIGRACIONES'] ?? '' },
});

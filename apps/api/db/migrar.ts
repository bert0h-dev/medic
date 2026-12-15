// Aplica las migraciones por el endpoint DIRECTO de Neon y fija la contraseña de medic_app.
// Uso: pnpm db:migrate (carga ../../.env). Ver ADR-010.
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Client } from 'pg';
import { z } from 'zod';

const urlPostgres = z
  .string()
  .regex(/^postgres(ql)?:\/\//, 'debe empezar con postgres:// o postgresql://');

const entorno = z
  .object({
    DATABASE_URL_MIGRACIONES: urlPostgres,
    DATABASE_URL: urlPostgres.optional(),
  })
  .parse(process.env);

const urlMigraciones = new URL(entorno.DATABASE_URL_MIGRACIONES);
if (urlMigraciones.hostname.includes('-pooler')) {
  console.warn(
    'Aviso: DATABASE_URL_MIGRACIONES apunta al pooler; las migraciones deben usar el endpoint directo.',
  );
}

const client = new Client({ connectionString: entorno.DATABASE_URL_MIGRACIONES });

try {
  await client.connect();
  console.log('Aplicando migraciones...');
  await migrate(drizzle(client), { migrationsFolder: `${import.meta.dirname}/migraciones` });
  console.log('Migraciones al día.');

  // La contraseña de medic_app vive en DATABASE_URL; el rol se crea sin contraseña (migración 0000).
  if (entorno.DATABASE_URL) {
    const app = new URL(entorno.DATABASE_URL);
    if (decodeURIComponent(app.username) === 'medic_app' && app.password) {
      const contrasena = decodeURIComponent(app.password);
      // ALTER ROLE no admite parámetros: se escapa como literal
      await client.query(`ALTER ROLE medic_app WITH PASSWORD ${client.escapeLiteral(contrasena)}`);
      console.log('Contraseña de medic_app actualizada desde DATABASE_URL.');
    } else {
      console.log('DATABASE_URL no usa medic_app con contraseña: no se asigna contraseña.');
    }
  }
} catch (error) {
  console.error('Error al migrar:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await client.end();
}

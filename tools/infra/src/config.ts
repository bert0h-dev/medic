/**
 * Lectura de la configuración de infraestructura desde variables de entorno.
 * Los valores por defecto coinciden con infra/docker/compose.yml.
 */

const opcional = (nombre: string): string | undefined => {
  const valor = process.env[nombre]?.trim();
  return valor === '' ? undefined : valor;
};

export const config = {
  db: {
    url: opcional('DATABASE_URL'),
    urlMigraciones: opcional('DATABASE_URL_MIGRACIONES'),
  },
  redis: {
    url: opcional('REDIS_URL'),
    prefijo: opcional('REDIS_PREFIJO') ?? 'medic:dev',
  },
  s3: {
    endpoint: opcional('S3_ENDPOINT') ?? 'http://localhost:9000',
    region: opcional('S3_REGION') ?? 'us-east-1',
    bucket: opcional('S3_BUCKET') ?? 'medic-dev',
    accessKey: opcional('S3_ACCESS_KEY') ?? 'minio',
    secretKey: opcional('S3_SECRET_KEY') ?? 'minio-secreto',
  },
  gotenbergUrl: opcional('GOTENBERG_URL') ?? 'http://localhost:3001',
  mailpitUrl: opcional('MAILPIT_URL') ?? 'http://localhost:8025',
} as const;

/** Oculta la contraseña de una URL de conexión para poder mostrarla. */
export const ocultarCredenciales = (url: string): string => {
  try {
    const u = new URL(url);
    if (u.password) u.password = '****';
    return u.toString();
  } catch {
    return '(URL inválida)';
  }
};

export const esperar = (ms: number): Promise<void> =>
  new Promise((resolver) => setTimeout(resolver, ms));

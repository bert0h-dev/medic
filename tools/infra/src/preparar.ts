/**
 * Prepara los servicios locales: espera a que el almacenamiento S3 responda y crea el bucket.
 * Uso: pnpm infra:preparar (después de pnpm dev:infra). Es idempotente.
 */
import { CreateBucketCommand, HeadBucketCommand, ListBucketsCommand } from '@aws-sdk/client-s3';

import { config, esperar } from './config.ts';
import { crearClienteS3 } from './s3.ts';

const s3 = crearClienteS3();

const esperarS3 = async (intentos = 30): Promise<void> => {
  for (let i = 1; i <= intentos; i++) {
    try {
      await s3.send(new ListBucketsCommand({}));
      return;
    } catch {
      if (i === intentos) {
        throw new Error(`El almacenamiento S3 no responde en ${config.s3.endpoint}`);
      }
      await esperar(1000);
    }
  }
};

const existeBucket = async (bucket: string): Promise<boolean> => {
  try {
    await s3.send(new HeadBucketCommand({ Bucket: bucket }));
    return true;
  } catch {
    return false;
  }
};

await esperarS3();
const { bucket } = config.s3;
if (await existeBucket(bucket)) {
  console.log(`✓ El bucket "${bucket}" ya existe`);
} else {
  await s3.send(new CreateBucketCommand({ Bucket: bucket }));
  console.log(`✓ Bucket "${bucket}" creado (privado)`);
}
s3.destroy();

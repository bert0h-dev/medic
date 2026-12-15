import { S3Client } from '@aws-sdk/client-s3';

import { config } from './config.ts';

export const crearClienteS3 = (): S3Client =>
  new S3Client({
    endpoint: config.s3.endpoint,
    region: config.s3.region,
    forcePathStyle: true, // MinIO usa rutas, no subdominios por bucket
    credentials: {
      accessKeyId: config.s3.accessKey,
      secretAccessKey: config.s3.secretKey,
    },
  });

/**
 * Inventario de rutas: toda ruta declara su acceso. Una ruta nueva sin declaración rompe esta prueba.
 * Arranca AppModule sin `init` (los clientes de BD/Redis/S3 son perezosos: no se conecta a nada).
 */
import { DiscoveryModule, DiscoveryService, Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';

import { AppModule } from '../src/app.module.js';
import { PERMISOS_REQUERIDOS } from '../src/modulos/identidad/http/requiere-permiso.js';
import { PENDIENTE_PERMITIDA } from '../src/modulos/identidad/http/sesion-pendiente-permitida.js';
import { cargarConfig } from '../src/plataforma/config/config.js';
import { PUBLICA } from '../src/plataforma/http/publica.js';

const METODOS = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'ALL', 'OPTIONS', 'HEAD', 'SEARCH'];
/** Rutas que solo exigen sesión completa, sin permiso específico (declaración explícita). */
const SOLO_SESION = new Set(['GET auth/yo', 'POST auth/sede-activa']);

describe('inventario de rutas', () => {
  it('cada ruta declara exactamente una forma de acceso', async () => {
    const config = cargarConfig({
      DATABASE_URL: 'postgresql://u:p@localhost/medic',
      REDIS_URL: 'redis://localhost:6399',
      S3_BUCKET: 'medic-prueba',
      S3_ACCESS_KEY: 'prueba',
      S3_SECRET_KEY: 'prueba-secreto',
      TOTP_CLAVE_CIFRADO: Buffer.alloc(32, 7).toString('base64'),
      GOTENBERG_URL: 'http://localhost:3001',
      SMTP_URL: 'smtp://localhost:1025',
      LOG_NIVEL: 'error',
    });
    const modulo = await Test.createTestingModule({
      imports: [AppModule.con(config), DiscoveryModule],
    }).compile();
    try {
      const reflector = new Reflector();
      const malas: string[] = [];
      let rutas = 0;
      for (const c of modulo.get(DiscoveryService).getControllers()) {
        const clase = c.metatype as new () => object;
        const base = String(reflector.get('path', clase));
        for (const nombre of Object.getOwnPropertyNames(clase.prototype)) {
          const handler = (clase.prototype as Record<string, unknown>)[nombre] as () => void;
          const metodo = reflector.get<number | undefined>('method', handler);
          if (metodo === undefined) continue;
          rutas++;
          const ruta =
            `${METODOS[metodo] ?? String(metodo)} ${base}/${String(reflector.get('path', handler))}`
              .replace(/\/\/+/g, '/')
              .replace(/\/$/, '');
          const marcas = [PUBLICA, PENDIENTE_PERMITIDA, PERMISOS_REQUERIDOS].filter(
            (k) => reflector.getAllAndOverride(k, [handler, clase]) !== undefined,
          ).length;
          const explicita = SOLO_SESION.has(ruta) ? 1 : 0;
          if (marcas + explicita !== 1) malas.push(ruta);
        }
      }
      expect(rutas).toBeGreaterThan(5);
      expect(malas, 'rutas sin declaración de acceso (o con más de una)').toEqual([]);
    } finally {
      await modulo.close();
    }
  });
});

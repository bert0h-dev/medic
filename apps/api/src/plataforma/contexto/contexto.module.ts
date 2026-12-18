import { Module } from '@nestjs/common';
import type { Idioma } from '@medic/shared';
import { randomUUIDv7 } from 'node:crypto';
import { ClsModule, type ClsStore } from 'nestjs-cls';

/** Datos que viajan con cada petición/job. El tenant lo asigna la autenticación (semana 2). */
export interface ContextoPeticion extends ClsStore {
  tenantId?: string;
  /** Lo fija la sesión (semana 2); sin valor se usa `es`. */
  idioma?: Idioma;
}

/** Contexto por petición (AsyncLocalStorage). En el worker no se monta middleware: los jobs usan `cls.run()`. */
@Module({})
export class ContextoModule {
  static http = ClsModule.forRoot({
    global: true,
    middleware: { mount: true, generateId: true, idGenerator: () => randomUUIDv7() },
  });
  static worker = ClsModule.forRoot({ global: true });
}

import { Module } from '@nestjs/common';
import { ClsModule, type ClsStore } from 'nestjs-cls';

/** Datos que viajan con cada petición/job. El tenant lo asigna la autenticación (semana 2). */
export interface ContextoPeticion extends ClsStore {
  tenantId?: string;
}

/** Contexto por petición (AsyncLocalStorage). En el worker no se monta middleware: los jobs usan `cls.run()`. */
@Module({})
export class ContextoModule {
  static http = ClsModule.forRoot({ global: true, middleware: { mount: true } });
  static worker = ClsModule.forRoot({ global: true });
}

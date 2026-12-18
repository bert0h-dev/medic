import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';

import { AuditoriaService } from './aplicacion/auditoria.service.js';
import { SelladoService } from './aplicacion/sellado.service.js';
import { TareaSellado } from './aplicacion/tarea-sellado.js';
import { AuditarLecturaInterceptor } from './http/auditar-lectura.js';

/** Proceso api: registrar eventos y auditar lecturas (`@AuditarLectura`). */
@Module({
  providers: [
    AuditoriaService,
    SelladoService,
    { provide: APP_INTERCEPTOR, useClass: AuditarLecturaInterceptor },
  ],
  exports: [AuditoriaService, SelladoService],
})
export class AuditoriaModule {}

/** Proceso worker: job `auditoria.sellar` y particiones mensuales. */
@Module({ providers: [SelladoService, TareaSellado] })
export class AuditoriaWorkerModule {}

import { Module } from '@nestjs/common';

import { AuditoriaModule } from '../auditoria/index.js';
import { AdminCatalogosService } from './aplicacion/admin-catalogos.service.js';
import { CatalogosService } from './aplicacion/catalogos.service.js';
import { AdminCatalogosController } from './http/admin-catalogos.controller.js';
import { CatalogosController } from './http/catalogos.controller.js';

@Module({
  imports: [AuditoriaModule],
  controllers: [CatalogosController, AdminCatalogosController],
  providers: [CatalogosService, AdminCatalogosService],
  exports: [CatalogosService],
})
export class CatalogosModule {}

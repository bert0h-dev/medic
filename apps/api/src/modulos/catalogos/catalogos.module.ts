import { Module } from '@nestjs/common';

import { CatalogosService } from './aplicacion/catalogos.service.js';
import { CatalogosController } from './http/catalogos.controller.js';

@Module({
  controllers: [CatalogosController],
  providers: [CatalogosService],
  exports: [CatalogosService],
})
export class CatalogosModule {}

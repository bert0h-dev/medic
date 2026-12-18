import { Module } from '@nestjs/common';

import { AuditoriaModule } from '../auditoria/index.js';
import { IdentidadModule } from '../identidad/index.js';
import { OrganizacionService } from './aplicacion/organizacion.service.js';
import { SedesController } from './http/sedes.controller.js';

@Module({
  imports: [AuditoriaModule, IdentidadModule],
  controllers: [SedesController],
  providers: [OrganizacionService],
})
export class OrganizacionModule {}

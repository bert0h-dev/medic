import { Module } from '@nestjs/common';

import { SedesController } from './http/sedes.controller.js';

@Module({ controllers: [SedesController] })
export class OrganizacionModule {}

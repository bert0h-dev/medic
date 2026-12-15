import { type DynamicModule, Module } from '@nestjs/common';

import { type Config } from './plataforma/config/config.js';
import { ConfiguracionModule } from './plataforma/config/configuracion.module.js';
import { ConexionesModule } from './plataforma/conexiones/conexiones.module.js';
import { Latido } from './plataforma/proceso/latido.js';

/** Módulo raíz del proceso `worker`: outbox, colas y tareas programadas (sin HTTP). */
@Module({})
export class WorkerModule {
  static con(config: Config): DynamicModule {
    return {
      module: WorkerModule,
      imports: [ConfiguracionModule.con(config), ConexionesModule],
      providers: [Latido],
    };
  }
}

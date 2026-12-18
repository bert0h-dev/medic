import { type DynamicModule, Module } from '@nestjs/common';

import { AuditoriaWorkerModule } from './modulos/auditoria/index.js';
import { BdModule } from './plataforma/bd/bd.module.js';
import { type Config } from './plataforma/config/config.js';
import { ConfiguracionModule } from './plataforma/config/configuracion.module.js';
import { ConexionesModule } from './plataforma/conexiones/conexiones.module.js';
import { ContextoModule } from './plataforma/contexto/contexto.module.js';
import { EventosModule, EventosWorkerModule } from './plataforma/eventos/index.js';
import { LoggerModule } from './plataforma/logger/logger.module.js';
import { Latido } from './plataforma/proceso/latido.js';

/** Módulo raíz del proceso `worker`: outbox, colas y tareas programadas (sin HTTP). */
@Module({})
export class WorkerModule {
  static con(config: Config): DynamicModule {
    return {
      module: WorkerModule,
      imports: [
        ConfiguracionModule.con(config),
        LoggerModule.con(config),
        ConexionesModule,
        ContextoModule.worker,
        BdModule,
        AuditoriaWorkerModule,
        EventosModule,
        EventosWorkerModule,
      ],
      providers: [Latido],
    };
  }
}

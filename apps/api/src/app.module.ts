import { type DynamicModule, Module } from '@nestjs/common';

import { AuditoriaModule } from './modulos/auditoria/index.js';
import { CatalogosModule } from './modulos/catalogos/index.js';
import { IdentidadModule } from './modulos/identidad/index.js';
import { OrganizacionModule } from './modulos/organizacion/organizacion.module.js';
import { BdModule } from './plataforma/bd/bd.module.js';
import { type Config } from './plataforma/config/config.js';
import { ConfiguracionModule } from './plataforma/config/configuracion.module.js';
import { ConexionesModule } from './plataforma/conexiones/conexiones.module.js';
import { ContextoModule } from './plataforma/contexto/contexto.module.js';
import { EventosModule } from './plataforma/eventos/index.js';
import { LoggerModule } from './plataforma/logger/logger.module.js';
import { SaludModule } from './plataforma/salud/salud.module.js';

/** Módulo raíz del proceso `api` (HTTP). Los módulos de dominio se agregan aquí. */
@Module({})
export class AppModule {
  static con(config: Config): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfiguracionModule.con(config),
        LoggerModule.con(config),
        ConexionesModule,
        ContextoModule.http,
        BdModule,
        EventosModule,
        SaludModule,
        AuditoriaModule,
        IdentidadModule,
        OrganizacionModule,
        CatalogosModule,
      ],
    };
  }
}

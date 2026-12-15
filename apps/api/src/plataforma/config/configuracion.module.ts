import { type DynamicModule, Global, Module } from '@nestjs/common';

import { type Config } from './config.js';

/** Token para inyectar la configuración: `@Inject(CONFIG) private readonly config: Config`. */
export const CONFIG = Symbol('CONFIG');

/**
 * La configuración se carga una sola vez en el arranque (main.*.ts) y se registra aquí,
 * así los arranques pueden usarla antes de crear la aplicación (puerto, nivel de log).
 */
@Global()
@Module({})
export class ConfiguracionModule {
  static con(config: Config): DynamicModule {
    return {
      module: ConfiguracionModule,
      providers: [{ provide: CONFIG, useValue: config }],
      exports: [CONFIG],
    };
  }
}

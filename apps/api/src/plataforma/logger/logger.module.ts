import { type DynamicModule, Module } from '@nestjs/common';
import { LoggerModule as PinoModule } from 'nestjs-pino';

import { type Config } from '../config/config.js';
import { opcionesPino } from './opciones-pino.js';

/** Logger JSON (pino). pino-http no registra cuerpos de petición/respuesta. */
@Module({})
export class LoggerModule {
  static con(config: Config): DynamicModule {
    return {
      module: LoggerModule,
      imports: [PinoModule.forRoot({ pinoHttp: opcionesPino(config.logNivel) })],
    };
  }
}

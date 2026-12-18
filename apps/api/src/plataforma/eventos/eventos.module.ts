import { Global, Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';

import { DespachadorOutbox } from './despachador.js';
import { PublicadorEventos } from './evento.js';

/** Publicar eventos (api y worker). */
@Global()
@Module({ providers: [PublicadorEventos], exports: [PublicadorEventos] })
export class EventosModule {}

/** Despachador del outbox: solo en el proceso worker. */
@Module({
  imports: [DiscoveryModule],
  providers: [DespachadorOutbox],
  exports: [DespachadorOutbox],
})
export class EventosWorkerModule {}

import { Controller, Get, HttpException, HttpStatus } from '@nestjs/common';

import { type ResultadoListo, SaludService } from './salud.service.js';

/**
 * Endpoints para el orquestador de contenedores y el monitor externo.
 * Quedan fuera del prefijo /api/v1 (ver configurar-app.ts).
 */
@Controller('salud')
export class SaludController {
  constructor(private readonly salud: SaludService) {}

  /** Liveness: el proceso responde. No consulta dependencias. */
  @Get('vivo')
  vivo(): { estado: 'vivo'; segundosActivo: number } {
    return { estado: 'vivo', segundosActivo: this.salud.segundosActivo() };
  }

  /** Readiness: BD, Redis y S3 responden. 503 si alguna falla. */
  @Get('listo')
  async listo(): Promise<ResultadoListo> {
    const resultado = await this.salud.listo();
    if (resultado.estado !== 'listo') {
      throw new HttpException(resultado, HttpStatus.SERVICE_UNAVAILABLE);
    }
    return resultado;
  }
}

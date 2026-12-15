import { Inject, Injectable, Logger } from '@nestjs/common';

/** Una dependencia que debe responder para que el proceso esté "listo". */
export interface VerificadorSalud {
  nombre: string;
  verificar: () => Promise<void>;
}

export const VERIFICADORES_SALUD = Symbol('VERIFICADORES_SALUD');

export interface ResultadoVerificacion {
  estado: 'ok' | 'error';
  ms: number;
}

export interface ResultadoListo {
  estado: 'listo' | 'no_listo';
  verificaciones: Record<string, ResultadoVerificacion>;
}

/** Tiempo máximo por verificación (Neon puede tardar en despertar si escaló a cero). */
export const LIMITE_VERIFICACION_MS = 5000;

const conLimite = async <T>(promesa: Promise<T>, ms: number): Promise<T> => {
  let temporizador: NodeJS.Timeout | undefined;
  const limite = new Promise<never>((_, rechazar) => {
    temporizador = setTimeout(() => {
      rechazar(new Error(`sin respuesta en ${String(ms)} ms`));
    }, ms);
  });
  try {
    return await Promise.race([promesa, limite]);
  } finally {
    clearTimeout(temporizador);
  }
};

@Injectable()
export class SaludService {
  private readonly logger = new Logger('Salud');
  private readonly inicio = Date.now();

  constructor(
    @Inject(VERIFICADORES_SALUD) private readonly verificadores: readonly VerificadorSalud[],
  ) {}

  segundosActivo(): number {
    return Math.floor((Date.now() - this.inicio) / 1000);
  }

  async listo(limiteMs = LIMITE_VERIFICACION_MS): Promise<ResultadoListo> {
    const pares = await Promise.all(
      this.verificadores.map(async (v): Promise<[string, ResultadoVerificacion]> => {
        const t0 = performance.now();
        try {
          await conLimite(v.verificar(), limiteMs);
          return [v.nombre, { estado: 'ok', ms: Math.round(performance.now() - t0) }];
        } catch (error) {
          // El detalle solo va al log: el endpoint es público y no debe revelar infraestructura
          this.logger.error(
            `${v.nombre}: ${error instanceof Error ? error.message : String(error)}`,
          );
          return [v.nombre, { estado: 'error', ms: Math.round(performance.now() - t0) }];
        }
      }),
    );
    const verificaciones = Object.fromEntries(pares);
    const todoOk = pares.every(([, r]) => r.estado === 'ok');
    return { estado: todoOk ? 'listo' : 'no_listo', verificaciones };
  }
}

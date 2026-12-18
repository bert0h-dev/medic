/** Error de regla de negocio: `codigo` estable para el frontend; `params` interpolan el detail. */
export class ErrorNegocio extends Error {
  constructor(
    readonly codigo: string,
    readonly status = 422,
    readonly params?: Record<string, string | number>,
    /** Cabeceras de la respuesta de error (p. ej. `Retry-After`). */
    readonly cabeceras?: Record<string, string>,
  ) {
    super(codigo);
    this.name = 'ErrorNegocio';
  }
}

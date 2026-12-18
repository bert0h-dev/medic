/** Cliente fetch único: agrega X-Requested-With (CSRF) y convierte problem+json en ErrorApi. */
import { type CodigoError } from '@medic/shared';

export interface ProblemaApi {
  type?: string;
  title?: string;
  status?: number;
  codigo?: string;
  detail?: string;
  instance?: string;
  traceId?: string;
  errores?: unknown;
}

export class ErrorApi extends Error {
  readonly status: number;
  readonly codigo: CodigoError | 'RED' | 'DESCONOCIDO';
  readonly detalle: string;
  readonly traceId: string | undefined;
  readonly errores: unknown;

  constructor(status: number, problema: ProblemaApi = {}) {
    const detalle = problema.detail ?? problema.title ?? '';
    super(detalle || `HTTP ${String(status)}`);
    this.name = 'ErrorApi';
    this.status = status;
    this.codigo =
      (problema.codigo as CodigoError | undefined) ?? (status === 0 ? 'RED' : 'DESCONOCIDO');
    this.detalle = detalle;
    this.traceId = problema.traceId;
    this.errores = problema.errores;
  }
}

/** Lee el cuerpo de una respuesta de error; tolera cuerpos vacíos o que no son JSON. */
export async function errorDeRespuesta(res: Response): Promise<ErrorApi> {
  let problema: ProblemaApi = {};
  try {
    const cuerpo: unknown = await res.json();
    if (typeof cuerpo === 'object' && cuerpo !== null) problema = cuerpo;
  } catch {
    // sin cuerpo JSON: queda el estado HTTP
  }
  return new ErrorApi(res.status, problema);
}

export async function api<T>(
  ruta: string,
  opciones: { metodo?: 'GET' | 'POST' | 'PUT' | 'PATCH'; cuerpo?: unknown } = {},
): Promise<T> {
  const { metodo = 'GET', cuerpo } = opciones;
  let res: Response;
  try {
    res = await fetch(`/api/v1${ruta}`, {
      method: metodo,
      credentials: 'same-origin',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
        Accept: 'application/json, application/problem+json',
        ...(cuerpo !== undefined && { 'Content-Type': 'application/json' }),
      },
      ...(cuerpo !== undefined && { body: JSON.stringify(cuerpo) }),
    });
  } catch {
    throw new ErrorApi(0);
  }
  if (!res.ok) throw await errorDeRespuesta(res);
  if (res.status === 204) return undefined as T;
  // la forma del cuerpo la garantiza el contrato de la API; no se valida en tiempo de ejecución
  return (await res.json()) as T;
}

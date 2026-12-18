import { afterEach, describe, expect, it, vi } from 'vitest';

import { api, ErrorApi, errorDeRespuesta } from './api';

const problema = (status: number, cuerpo: object) =>
  new Response(JSON.stringify(cuerpo), {
    status,
    headers: { 'content-type': 'application/problem+json' },
  });

afterEach(() => vi.unstubAllGlobals());

describe('errorDeRespuesta', () => {
  it('convierte problem+json en ErrorApi tipado', async () => {
    const e = await errorDeRespuesta(
      problema(423, {
        codigo: 'CUENTA_BLOQUEADA',
        title: 'Bloqueada',
        detail: 'Intenta en 15 min',
        traceId: 't1',
      }),
    );
    expect(e).toBeInstanceOf(ErrorApi);
    expect(e).toMatchObject({
      status: 423,
      codigo: 'CUENTA_BLOQUEADA',
      detalle: 'Intenta en 15 min',
      traceId: 't1',
    });
  });

  it('usa title si no hay detail y tolera cuerpos que no son JSON', async () => {
    expect((await errorDeRespuesta(problema(401, { codigo: 'X', title: 'No' }))).detalle).toBe(
      'No',
    );
    const e = await errorDeRespuesta(new Response('<html>', { status: 502 }));
    expect(e).toMatchObject({ status: 502, codigo: 'DESCONOCIDO' });
  });
});

describe('api', () => {
  it('envía X-Requested-With y lanza ErrorApi si la respuesta no es ok', async () => {
    const fetchFalso = vi
      .fn()
      .mockResolvedValue(problema(401, { codigo: 'CREDENCIALES_INVALIDAS' }));
    vi.stubGlobal('fetch', fetchFalso);
    await expect(api('/auth/login', { metodo: 'POST', cuerpo: {} })).rejects.toMatchObject({
      status: 401,
      codigo: 'CREDENCIALES_INVALIDAS',
    });
    const init = fetchFalso.mock.calls[0]![1] as RequestInit;
    expect(init.headers).toMatchObject({ 'X-Requested-With': 'XMLHttpRequest' });
  });

  it('un fallo de red es un ErrorApi con estado 0', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('red')));
    await expect(api('/auth/yo')).rejects.toMatchObject({ status: 0, codigo: 'RED' });
  });
});

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import '@/lib/i18n';
import { consultaYo, type Yo } from '@/lib/sesion';

import { DialogoAlta } from './usuarios';

const ROL = '0198a000-0000-7000-8000-0000000000a1';
const SEDE = '0198a000-0000-7000-8000-0000000000b1';
const yo: Yo = {
  usuario: {
    id: 'u1',
    nombre: 'Ana',
    apellidos: 'Prueba',
    email: 'ana@prueba.local',
    idioma: 'es',
  },
  sedeActiva: null,
  sedes: [{ id: SEDE, codigo: 'RS', nombre: 'Rosarito' }],
  roles: ['administrador'],
  permisos: ['identidad.usuario.crear'],
  descuentoMaxPct: '0',
};

const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } });

function montar() {
  const llamadas: { ruta: string; cuerpo: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((ruta: string, init?: RequestInit) => {
      const cuerpo: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
      llamadas.push({ ruta, cuerpo });
      if (ruta.endsWith('/roles'))
        return Promise.resolve(
          json([
            {
              id: ROL,
              codigo: 'recepcion',
              nombre: 'Recepción',
              descuentoMaxPct: '0',
              inactividadMin: 30,
              esSistema: true,
              permisos: [],
            },
          ]),
        );
      if (ruta.endsWith('/sedes')) return Promise.resolve(json([]));
      if (ruta.endsWith('/usuarios') && init?.method === 'POST')
        return Promise.resolve(
          json(
            {
              usuario: { nombre: 'Luis', apellidos: 'Pérez', email: 'luis@prueba.local' },
              contrasenaTemporal: 'ABCD-EFGH-JKLM-NPQR',
            },
            201,
          ),
        );
      return Promise.resolve(json({}, 404));
    }),
  );
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  qc.setQueryData(consultaYo.queryKey, yo);
  render(
    <QueryClientProvider client={qc}>
      <DialogoAlta abierto alCerrar={() => undefined} />
    </QueryClientProvider>,
  );
  return llamadas;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('alta de usuario', () => {
  it('valida con el esquema compartido y no envía si hay campos inválidos', async () => {
    const llamadas = montar();
    const u = userEvent.setup();
    await u.click(screen.getByRole('button', { name: 'Crear usuario' }));
    expect(await screen.findAllByText('Revisa este campo.')).not.toHaveLength(0);
    expect(llamadas.some((l) => l.ruta.endsWith('/usuarios'))).toBe(false);
  });

  it('envía el alta con el rol elegido y muestra la contraseña temporal una sola vez', async () => {
    const llamadas = montar();
    const u = userEvent.setup();
    await u.type(screen.getByLabelText('Nombre'), 'Luis');
    await u.type(screen.getByLabelText('Apellidos'), 'Pérez');
    await u.type(screen.getByLabelText('Correo electrónico'), 'Luis@Prueba.local');
    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Recepción' })).toBeInTheDocument();
    });
    await u.selectOptions(screen.getByLabelText('Rol'), ROL);
    await u.click(screen.getByRole('button', { name: 'Crear usuario' }));

    expect(await screen.findByText('ABCD-EFGH-JKLM-NPQR')).toBeInTheDocument();
    expect(screen.getByText('Esta es la única vez que la verás')).toBeInTheDocument();
    const alta = llamadas.find((l) => l.ruta.endsWith('/usuarios'));
    expect(alta?.cuerpo).toEqual({
      nombre: 'Luis',
      apellidos: 'Pérez',
      email: 'Luis@Prueba.local',
      idioma: 'es',
      roles: [{ rolId: ROL, sedeId: null }],
    });
    expect(screen.getByRole('button', { name: 'Ya la entregué' })).toBeInTheDocument();
  });
});

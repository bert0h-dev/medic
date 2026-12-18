import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import '@/lib/i18n';
import { SelectorTema } from '@/componentes/selector-tema';

import { ProveedorTema } from './tema';

beforeEach(() => {
  localStorage.clear();
  document.documentElement.className = '';
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: false,
    media: q,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
});

describe('selector de tema', () => {
  it('aplica la clase dark, la persiste y vuelve a claro', async () => {
    const u = userEvent.setup();
    render(
      <ProveedorTema>
        <SelectorTema />
      </ProveedorTema>,
    );
    await u.click(screen.getByRole('button', { name: /tema/i }));
    await u.click(await screen.findByRole('menuitemradio', { name: 'Oscuro' }));
    expect(document.documentElement).toHaveClass('dark');
    expect(localStorage.getItem('medic.tema')).toBe('oscuro');

    await u.click(screen.getByRole('button', { name: /tema/i }));
    await u.click(await screen.findByRole('menuitemradio', { name: 'Claro' }));
    expect(document.documentElement).not.toHaveClass('dark');
  });
});

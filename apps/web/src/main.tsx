import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import './estilos.css';
import './lib/i18n';
import { ProveedorTema } from './lib/tema';
import { Aplicacion } from './router';

// eslint-disable-next-line @typescript-eslint/non-nullable-type-assertion-style
createRoot(document.getElementById('raiz') as HTMLElement).render(
  <StrictMode>
    <ProveedorTema>
      <Aplicacion />
    </ProveedorTema>
  </StrictMode>,
);

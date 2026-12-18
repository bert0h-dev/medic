import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Marca } from './marca';
import { Olas } from './olas';

/** Pantalla dividida: panel de marca (solo escritorio) + columna angosta del formulario. */
export function PantallaDividida({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const sedes = t('marca.sedes', { returnObjects: true }) as string[];
  return (
    <div className="grid min-h-dvh md:grid-cols-[45%_1fr]">
      <aside className="relative hidden overflow-hidden bg-acento-suave md:block">
        <Olas />
        <div className="relative flex h-full flex-col p-12 lg:p-14">
          <h2 className="max-w-[14ch] text-5xl font-semibold text-balance">{t('marca.nombre')}</h2>
          <ul className="mt-5 flex gap-6 text-base text-secundario">
            {sedes.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
      </aside>
      <main id="contenido" className="flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-[360px]">
          <Marca className="mb-10 md:hidden" />
          {children}
        </div>
      </main>
    </div>
  );
}

/** Pantalla centrada para los pasos posteriores al login (2FA, sede). */
export function PantallaCentrada({
  children,
  ancho = 'max-w-md',
}: {
  children: ReactNode;
  ancho?: string;
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="px-6 py-5 sm:px-10">
        <Marca />
      </header>
      <main id="contenido" className="flex flex-1 justify-center px-4 pt-4 pb-12 sm:px-6">
        <div className={`w-full ${ancho}`}>{children}</div>
      </main>
    </div>
  );
}

import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { type Modulo } from '@/lib/modulos';
import { useTitulo } from '@/lib/usar';

/** Página honesta mientras el módulo no existe: qué hará, sin datos inventados. */
export function PaginaMarcador({ modulo }: { modulo: Modulo }) {
  const { t } = useTranslation();
  useTitulo(t(`modulos.${modulo.id}.nombre`));
  return (
    <div className="max-w-xl">
      <div className="flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-control bg-acento-suave text-acento-texto">
          <modulo.icono className="size-5" aria-hidden />
        </span>
        <h1 className="text-3xl font-semibold">{t(`modulos.${modulo.id}.nombre`)}</h1>
      </div>
      <section className="mt-8 rounded-panel border border-borde bg-superficie p-6">
        <h2 className="text-xl font-semibold">{t('marcador.titulo')}</h2>
        <p className="mt-4 text-sm font-medium">{t('marcador.queHara')}</p>
        <p className="mt-1 text-secundario">{t(`marcador.${modulo.id}`)}</p>
      </section>
      <Link
        to="/"
        className="mt-6 inline-block text-sm font-medium text-acento-texto underline-offset-4 hover:underline"
      >
        {t('marcador.volver')}
      </Link>
    </div>
  );
}

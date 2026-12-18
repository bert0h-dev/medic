import { Link, Outlet } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { seccionesPermitidas } from '@/lib/admin-secciones';
import { useTitulo, useYo } from '@/lib/usar';

/** Navegación secundaria: solo las secciones que los permisos del usuario abren. */
export function AdministracionLayout() {
  const { t } = useTranslation();
  useTitulo(t('modulos.administracion.nombre'));
  const { permisos } = useYo();
  return (
    <div>
      <h1 className="text-3xl font-semibold">{t('modulos.administracion.nombre')}</h1>
      <nav
        aria-label={t('admin.navAria')}
        className="mt-6 mb-8 flex gap-1 overflow-x-auto border-b border-borde"
      >
        {seccionesPermitidas(permisos).map((s) => (
          <Link
            key={s.id}
            to={s.ruta}
            activeProps={{ className: 'border-acento !text-acento-texto' }}
            className="-mb-px shrink-0 border-b-2 border-transparent px-3 py-2.5 text-sm font-medium text-secundario transition-colors hover:text-texto"
          >
            {t(`admin.nav.${s.id}`)}
          </Link>
        ))}
      </nav>
      <Outlet />
    </div>
  );
}

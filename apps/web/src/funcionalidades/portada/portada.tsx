import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { fechaLarga, horaEnZona, momentoDelDia } from '@/lib/fechas';
import { modulosPermitidos } from '@/lib/modulos';
import { useTitulo, useYo } from '@/lib/usar';

export function PaginaPortada() {
  const { t, i18n } = useTranslation();
  useTitulo(t('titulos.inicio'));
  const { usuario, sedeActiva, permisos } = useYo();
  const modulos = modulosPermitidos(permisos);

  return (
    <div className="space-y-10">
      <header>
        <h1 className="text-3xl font-semibold">
          {t(`portada.saludo.${momentoDelDia(horaEnZona())}`, { nombre: usuario.nombre })}
        </h1>
        <p className="mt-1.5 text-secundario">
          {sedeActiva && <span>{t('portada.sedeActiva', { sede: sedeActiva.nombre })}. </span>}
          <span>{fechaLarga(i18n.language)}</span>
        </p>
      </header>

      <section aria-labelledby="accesos">
        <h2 id="accesos" className="mb-4 text-xl font-semibold">
          {t('portada.accesos')}
        </h2>
        {modulos.length === 0 ? (
          <p className="text-secundario">{t('portada.sinAccesos')}</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {modulos.map((m) => (
              <li key={m.id}>
                <Link
                  to={m.ruta}
                  className="flex h-full items-start gap-3.5 rounded-panel border border-borde bg-superficie p-4 transition-colors hover:border-acento"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-acento-suave text-acento-texto">
                    <m.icono className="size-[18px]" aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-medium">{t(`modulos.${m.id}.nombre`)}</span>
                    <span className="mt-0.5 block text-xs text-secundario">
                      {t(`modulos.${m.id}.descripcion`)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { PantallaCentrada } from '@/componentes/pantalla-auth';
import { cambiarSede, consultaYo } from '@/lib/sesion';
import { useTitulo, useYo } from '@/lib/usar';

import { AvisoError } from './aviso-error';

export function PaginaElegirSede() {
  const { t } = useTranslation();
  useTitulo(t('titulos.sede'));
  const { sedes } = useYo();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const elegir = useMutation({
    mutationFn: cambiarSede,
    onSuccess: async (yo) => {
      qc.setQueryData(consultaYo.queryKey, yo);
      await navigate({ to: '/' });
    },
  });

  return (
    <PantallaCentrada ancho="max-w-xl">
      <h1 className="text-3xl font-semibold">{t('sede.titulo')}</h1>
      <p className="mt-1.5 text-secundario">{t('sede.texto')}</p>
      {elegir.isError && (
        <div className="mt-6">
          <AvisoError error={elegir.error} />
        </div>
      )}
      <ul className="mt-8 grid gap-3 sm:grid-cols-2">
        {sedes.map((s) => (
          <li key={s.id}>
            <button
              type="button"
              disabled={elegir.isPending}
              onClick={() => {
                elegir.mutate(s.id);
              }}
              className="group flex w-full flex-col items-start gap-6 rounded-panel border border-borde bg-superficie p-5 text-left transition-colors hover:border-acento hover:bg-acento-suave disabled:opacity-60"
            >
              <MapPin className="size-5 text-acento-texto" aria-hidden />
              <span>
                <span className="block text-xl font-semibold">{s.nombre}</span>
                <span className="num mt-0.5 block text-sm text-secundario">
                  {t('sede.codigo', { codigo: s.codigo })}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </PantallaCentrada>
  );
}

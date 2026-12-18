import { useSuspenseQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { consultaYo } from './sesion';

/** Sesión cargada por el guard del router; se mantiene fresca con la caché de TanStack Query. */
export const useYo = () => useSuspenseQuery(consultaYo).data;

/** Título del documento por ruta. */
export function useTitulo(titulo: string) {
  const { t } = useTranslation();
  useEffect(() => {
    document.title = `${titulo} · ${t('marca.nombre')}`;
  }, [titulo, t]);
}

export function useCopiar() {
  const [copiado, setCopiado] = useState(false);
  useEffect(() => {
    if (!copiado) return;
    const id = setTimeout(() => {
      setCopiado(false);
    }, 2000);
    return () => {
      clearTimeout(id);
    };
  }, [copiado]);
  const copiar = async (texto: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
    } catch {
      // portapapeles no disponible (contexto no seguro): el usuario puede seleccionar el texto
    }
  };
  return { copiado, copiar };
}

import { useTranslation } from 'react-i18next';

import { Aviso } from '@/componentes/ui/aviso';
import { ErrorApi } from '@/lib/api';

/** Muestra el `detail` ya traducido por la API; bloqueo (423) y límite (429) son advertencias. */
export function AvisoError({ error }: { error: unknown }) {
  const { t } = useTranslation();
  const api = error instanceof ErrorApi ? error : null;
  const detalle = api?.detalle ?? '';
  const texto =
    api?.status === 0 ? t('comun.errorRed') : detalle === '' ? t('comun.errorGenerico') : detalle;
  const leve = api?.status === 423 || api?.status === 429;
  return <Aviso variante={leve ? 'advertencia' : 'peligro'}>{texto}</Aviso>;
}

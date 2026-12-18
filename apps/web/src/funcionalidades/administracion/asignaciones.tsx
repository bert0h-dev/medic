import { type AsignacionRol, type RolAdmin } from '@medic/shared';
import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Boton } from '@/componentes/ui/boton';
import { CampoSelect } from '@/componentes/ui/select';
import { adminApi } from '@/lib/admin';
import { useYo } from '@/lib/usar';

/** Una asignación en el formulario: `sedeId` '' = todas las sedes. */
export interface FilaAsignacion {
  rolId: string;
  sedeId: string;
}

export const aAsignaciones = (filas: FilaAsignacion[]): AsignacionRol[] =>
  filas.map((f) => ({ rolId: f.rolId, sedeId: f.sedeId === '' ? null : f.sedeId }));

export const desdeAsignaciones = (
  roles: { rolId: string; sedeId: string | null }[],
): FilaAsignacion[] => roles.map((r) => ({ rolId: r.rolId, sedeId: r.sedeId ?? '' }));

/** Roles y sedes asignables; si el usuario no puede listar sedes se usan las de su sesión. */
export function useOpcionesAsignacion() {
  const yo = useYo();
  const roles = useQuery({ queryKey: ['admin', 'roles'], queryFn: adminApi.roles });
  const sedes = useQuery({ queryKey: ['admin', 'sedes'], queryFn: adminApi.sedes, retry: false });
  const listaSedes = sedes.data
    ? sedes.data.filter((s) => s.activa).map((s) => ({ id: s.id, nombre: s.nombre }))
    : yo.sedes.map((s) => ({ id: s.id, nombre: s.nombre }));
  return { roles, sedes: listaSedes };
}

export function EditorAsignaciones({
  valor,
  alCambiar,
  roles,
  sedes,
  error,
  deshabilitado = false,
}: {
  valor: FilaAsignacion[];
  alCambiar: (v: FilaAsignacion[]) => void;
  roles: RolAdmin[];
  sedes: { id: string; nombre: string }[];
  error?: string | undefined;
  deshabilitado?: boolean;
}) {
  const { t } = useTranslation();
  const poner = (i: number, parcial: Partial<FilaAsignacion>) => {
    alCambiar(valor.map((f, j) => (j === i ? { ...f, ...parcial } : f)));
  };
  return (
    <fieldset className="space-y-3" disabled={deshabilitado}>
      <legend className="mb-1 text-sm font-medium">{t('admin.usuarios.roles')}</legend>
      {valor.length === 0 && (
        <p className="text-sm text-secundario">{t('admin.usuarios.sinRoles')}</p>
      )}
      {valor.map((f, i) => (
        <div
          key={i}
          className="flex items-end gap-2 rounded-panel border border-borde bg-superficie p-3"
        >
          <div className="grid flex-1 gap-3 sm:grid-cols-2">
            <CampoSelect
              etiqueta={t('admin.usuarios.rol')}
              value={f.rolId}
              onChange={(e) => {
                poner(i, { rolId: e.target.value });
              }}
            >
              <option value="">{t('admin.usuarios.elegirRol')}</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.nombre}
                </option>
              ))}
            </CampoSelect>
            <CampoSelect
              etiqueta={t('admin.usuarios.sede')}
              value={f.sedeId}
              onChange={(e) => {
                poner(i, { sedeId: e.target.value });
              }}
            >
              <option value="">{t('admin.comun.todasLasSedes')}</option>
              {sedes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nombre}
                </option>
              ))}
            </CampoSelect>
          </div>
          <Boton
            type="button"
            variante="fantasma"
            tamano="icono"
            aria-label={t('admin.usuarios.quitarRol')}
            onClick={() => {
              alCambiar(valor.filter((_, j) => j !== i));
            }}
          >
            <Trash2 />
          </Boton>
        </div>
      ))}
      {error && <p className="text-xs text-peligro-texto">{error}</p>}
      <Boton
        type="button"
        variante="secundario"
        onClick={() => {
          alCambiar([...valor, { rolId: '', sedeId: '' }]);
        }}
      >
        <Plus />
        {t('admin.usuarios.agregarRol')}
      </Boton>
    </fieldset>
  );
}

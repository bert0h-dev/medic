import {
  esquemaCrearRol,
  esquemaEditarRol,
  type PermisoCatalogo,
  type RolAdmin,
} from '@medic/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { Boton } from '@/componentes/ui/boton';
import { Campo } from '@/componentes/ui/campo';
import { Casilla } from '@/componentes/ui/checkbox';
import { AccionesDialogo, Dialogo } from '@/componentes/ui/dialogo';
import { Insignia } from '@/componentes/ui/insignia';
import { Fila, Tabla, TablaCabecera, TablaCuerpo, Td, Th } from '@/componentes/ui/tabla';
import { AvisoError } from '@/funcionalidades/auth/aviso-error';
import { adminApi } from '@/lib/admin';
import { puede } from '@/lib/admin-secciones';
import { useTitulo, useYo } from '@/lib/usar';

import { Cabecera, camposInvalidos, EstadoConsulta } from './comun';

/** Permisos agrupados por módulo, en el orden en que llegan. */
const agrupar = (permisos: PermisoCatalogo[]) => {
  const grupos = new Map<string, PermisoCatalogo[]>();
  for (const p of permisos) grupos.set(p.modulo, [...(grupos.get(p.modulo) ?? []), p]);
  return [...grupos.entries()];
};

function DialogoRol({
  rol,
  abierto,
  alCerrar,
  editable,
}: {
  /** null = rol nuevo. */
  rol: RolAdmin | null;
  abierto: boolean;
  alCerrar: () => void;
  editable: boolean;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const catalogo = useQuery({ queryKey: ['admin', 'permisos'], queryFn: adminApi.permisos });
  const [codigo, setCodigo] = useState(rol?.codigo ?? '');
  const [nombre, setNombre] = useState(rol?.nombre ?? '');
  const [descuento, setDescuento] = useState(rol?.descuentoMaxPct ?? '0');
  const [inactividad, setInactividad] = useState(String(rol?.inactividadMin ?? 30));
  const [permisos, setPermisos] = useState<Set<string>>(new Set(rol?.permisos ?? []));
  const [invalidos, setInvalidos] = useState<Set<string>>(new Set());

  const guardar = useMutation({
    mutationFn: (c: Record<string, unknown>) =>
      rol ? adminApi.editarRol(rol.id, c) : adminApi.crearRol(c),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['admin', 'roles'] });
      alCerrar();
    },
  });

  const enviar = (e: SubmitEvent) => {
    e.preventDefault();
    const cuerpo = {
      nombre,
      descuentoMaxPct: descuento.trim(),
      inactividadMin: Number(inactividad),
      permisos: [...permisos],
    };
    const datos = rol ? cuerpo : { codigo, ...cuerpo };
    const malos = camposInvalidos(rol ? esquemaEditarRol : esquemaCrearRol, datos);
    setInvalidos(malos);
    if (malos.size === 0) guardar.mutate(datos);
  };
  const msg = (c: string) => (invalidos.has(c) ? t('admin.comun.campoInvalido') : undefined);
  const alternar = (codigoPermiso: string, marcado: boolean) => {
    const siguiente = new Set(permisos);
    if (marcado) siguiente.add(codigoPermiso);
    else siguiente.delete(codigoPermiso);
    setPermisos(siguiente);
  };

  return (
    <Dialogo
      abierto={abierto}
      alCambiar={(a) => {
        if (!a) alCerrar();
      }}
      titulo={rol ? rol.nombre : t('admin.roles.nuevo')}
      {...(rol?.esSistema && { descripcion: t('admin.roles.sistemaAviso') })}
      ancho="max-w-3xl"
    >
      <form onSubmit={enviar} noValidate className="space-y-5">
        {guardar.isError && <AvisoError error={guardar.error} />}
        <fieldset disabled={!editable} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo
              etiqueta={t('admin.roles.codigo')}
              ayuda={rol ? t('admin.roles.codigoFijo') : t('admin.roles.codigoAyuda')}
              value={codigo}
              disabled={rol !== null}
              error={msg('codigo')}
              onChange={(e) => {
                setCodigo(e.target.value);
              }}
            />
            <Campo
              etiqueta={t('admin.comun.nombre')}
              value={nombre}
              error={msg('nombre')}
              onChange={(e) => {
                setNombre(e.target.value);
              }}
            />
            <Campo
              etiqueta={t('admin.roles.descuento')}
              inputMode="decimal"
              value={descuento}
              error={msg('descuentoMaxPct')}
              onChange={(e) => {
                setDescuento(e.target.value);
              }}
            />
            <Campo
              etiqueta={t('admin.roles.inactividad')}
              inputMode="numeric"
              value={inactividad}
              error={msg('inactividadMin')}
              onChange={(e) => {
                setInactividad(e.target.value);
              }}
            />
          </div>
          <div>
            <h3 className="mb-3 text-sm font-medium">{t('admin.roles.permisos')}</h3>
            <EstadoConsulta consulta={catalogo} vacio={false} textoVacio="">
              <div className="space-y-4">
                {agrupar(catalogo.data ?? []).map(([modulo, lista]) => {
                  const marcados = lista.filter((p) => permisos.has(p.codigo)).length;
                  return (
                    <fieldset key={modulo} className="rounded-panel border border-borde p-4">
                      <legend className="px-1 text-sm font-semibold">
                        {t(`admin.roles.modulos.${modulo}`, { defaultValue: modulo })}
                      </legend>
                      <div className="mb-3">
                        <Casilla
                          etiqueta={t('admin.roles.todoElModulo')}
                          checked={
                            marcados === lista.length
                              ? true
                              : marcados === 0
                                ? false
                                : 'indeterminate'
                          }
                          onCheckedChange={(v) => {
                            const siguiente = new Set(permisos);
                            for (const p of lista)
                              if (v === true) siguiente.add(p.codigo);
                              else siguiente.delete(p.codigo);
                            setPermisos(siguiente);
                          }}
                        />
                      </div>
                      <div className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
                        {lista.map((p) => (
                          <Casilla
                            key={p.codigo}
                            etiqueta={p.codigo}
                            ayuda={p.descripcion}
                            checked={permisos.has(p.codigo)}
                            onCheckedChange={(v) => {
                              alternar(p.codigo, v === true);
                            }}
                          />
                        ))}
                      </div>
                    </fieldset>
                  );
                })}
              </div>
            </EstadoConsulta>
          </div>
        </fieldset>
        <AccionesDialogo>
          <Boton type="button" variante="secundario" onClick={alCerrar}>
            {editable ? t('admin.comun.cancelar') : t('admin.comun.cerrar')}
          </Boton>
          {editable && (
            <Boton type="submit" cargando={guardar.isPending}>
              {t('admin.comun.guardar')}
            </Boton>
          )}
        </AccionesDialogo>
      </form>
    </Dialogo>
  );
}

export function PaginaRoles() {
  const { t } = useTranslation();
  useTitulo(t('admin.nav.roles'));
  const { permisos } = useYo();
  const puedeAdministrar = puede(permisos, 'identidad.rol.administrar');
  const consulta = useQuery({ queryKey: ['admin', 'roles'], queryFn: adminApi.roles });
  const [abierto, setAbierto] = useState<{ rol: RolAdmin | null } | null>(null);

  return (
    <section aria-label={t('admin.nav.roles')}>
      <Cabecera
        titulo={t('admin.nav.roles')}
        descripcion={t('admin.roles.descripcion')}
        accion={
          puedeAdministrar && (
            <Boton
              onClick={() => {
                setAbierto({ rol: null });
              }}
            >
              <Plus />
              {t('admin.roles.nuevo')}
            </Boton>
          )
        }
      />
      <EstadoConsulta
        consulta={consulta}
        vacio={(consulta.data?.length ?? 0) === 0}
        textoVacio={t('admin.roles.vacio')}
      >
        <Tabla>
          <TablaCabecera>
            <tr>
              <Th>{t('admin.comun.nombre')}</Th>
              <Th>{t('admin.roles.descuento')}</Th>
              <Th>{t('admin.roles.inactividad')}</Th>
              <Th>{t('admin.roles.permisos')}</Th>
            </tr>
          </TablaCabecera>
          <TablaCuerpo>
            {(consulta.data ?? []).map((r) => (
              <Fila key={r.id} className="hover:bg-acento-suave/50">
                <Td>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className="font-medium text-acento-texto underline-offset-4 hover:underline"
                      onClick={() => {
                        setAbierto({ rol: r });
                      }}
                    >
                      {r.nombre}
                    </button>
                    {r.esSistema && <Insignia>{t('admin.roles.sistema')}</Insignia>}
                  </div>
                  <p className="num text-xs text-secundario">{r.codigo}</p>
                </Td>
                <Td className="num">{r.descuentoMaxPct} %</Td>
                <Td className="num">{r.inactividadMin} min</Td>
                <Td className="num">{r.permisos.length}</Td>
              </Fila>
            ))}
          </TablaCuerpo>
        </Tabla>
      </EstadoConsulta>
      {abierto && (
        <DialogoRol
          key={abierto.rol?.id ?? 'nuevo'}
          rol={abierto.rol}
          abierto
          editable={puedeAdministrar && !abierto.rol?.esSistema}
          alCerrar={() => {
            setAbierto(null);
          }}
        />
      )}
    </section>
  );
}

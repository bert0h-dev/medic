import {
  esquemaAreaCrear,
  esquemaRecursoCrear,
  esquemaSedeCrear,
  MONEDAS,
  TIPOS_AREA,
  TIPOS_RECURSO,
  type Moneda,
} from '@medic/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { ChevronLeft, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Boton } from '@/componentes/ui/boton';
import { Campo } from '@/componentes/ui/campo';
import { Casilla } from '@/componentes/ui/checkbox';
import { Insignia } from '@/componentes/ui/insignia';
import { CampoSelect } from '@/componentes/ui/select';
import { Fila, Tabla, TablaCabecera, TablaCuerpo, Td, Th } from '@/componentes/ui/tabla';
import { adminApi, type AreaAdmin, type RecursoAdmin, type SedeAdmin } from '@/lib/admin';
import { puede } from '@/lib/admin-secciones';
import { useTitulo, useYo } from '@/lib/usar';

import {
  Cabecera,
  camposInvalidos,
  DialogoConfirmar,
  DialogoFormulario,
  EstadoConsulta,
} from './comun';

export const ZONAS_HORARIAS = [
  'America/Tijuana',
  'America/Mexico_City',
  'America/Hermosillo',
  'America/Mazatlan',
  'America/Monterrey',
  'America/Cancun',
];

function DialogoSede({
  sede,
  alCerrar,
}: {
  /** null = sede nueva. */
  sede: SedeAdmin | null;
  alCerrar: () => void;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [codigo, setCodigo] = useState(sede?.codigo ?? '');
  const [nombre, setNombre] = useState(sede?.nombre ?? '');
  const [zona, setZona] = useState(sede?.zonaHoraria ?? 'America/Tijuana');
  const [moneda, setMoneda] = useState<Moneda>(sede?.monedaBase ?? 'MXN');
  const [invalidos, setInvalidos] = useState<Set<string>>(new Set());
  const zonas = ZONAS_HORARIAS.includes(zona) ? ZONAS_HORARIAS : [...ZONAS_HORARIAS, zona];
  const guardar = useMutation({
    mutationFn: (c: unknown) => (sede ? adminApi.editarSede(sede.id, c) : adminApi.crearSede(c)),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['admin', 'sedes'] });
      await qc.invalidateQueries({ queryKey: ['yo'] });
      alCerrar();
    },
  });
  const msg = (c: string) => (invalidos.has(c) ? t('admin.comun.campoInvalido') : undefined);
  return (
    <DialogoFormulario
      abierto
      alCerrar={alCerrar}
      titulo={sede ? t('admin.sedes.editar') : t('admin.sedes.nueva')}
      error={guardar.error}
      pendiente={guardar.isPending}
      alEnviar={() => {
        const datos = { codigo, nombre, zonaHoraria: zona, monedaBase: moneda };
        const malos = camposInvalidos(esquemaSedeCrear, datos);
        setInvalidos(malos);
        if (malos.size === 0) guardar.mutate(datos);
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo
          etiqueta={t('admin.comun.codigo')}
          value={codigo}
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
        <CampoSelect
          etiqueta={t('admin.sedes.zona')}
          value={zona}
          onChange={(e) => {
            setZona(e.target.value);
          }}
        >
          {zonas.map((z) => (
            <option key={z} value={z}>
              {z}
            </option>
          ))}
        </CampoSelect>
        <CampoSelect
          etiqueta={t('admin.sedes.moneda')}
          value={moneda}
          onChange={(e) => {
            setMoneda(e.target.value === 'USD' ? 'USD' : 'MXN');
          }}
        >
          {MONEDAS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </CampoSelect>
      </div>
    </DialogoFormulario>
  );
}

export function PaginaSedes() {
  const { t } = useTranslation();
  useTitulo(t('admin.nav.sedes'));
  const navigate = useNavigate();
  const consulta = useQuery({ queryKey: ['admin', 'sedes'], queryFn: adminApi.sedes });
  const [nueva, setNueva] = useState(false);
  return (
    <section aria-label={t('admin.nav.sedes')}>
      <Cabecera
        titulo={t('admin.nav.sedes')}
        descripcion={t('admin.sedes.descripcion')}
        accion={
          <Boton
            onClick={() => {
              setNueva(true);
            }}
          >
            <Plus />
            {t('admin.sedes.nueva')}
          </Boton>
        }
      />
      <EstadoConsulta
        consulta={consulta}
        vacio={(consulta.data?.length ?? 0) === 0}
        textoVacio={t('admin.sedes.vacio')}
      >
        <Tabla>
          <TablaCabecera>
            <tr>
              <Th>{t('admin.comun.nombre')}</Th>
              <Th>{t('admin.comun.codigo')}</Th>
              <Th>{t('admin.sedes.zona')}</Th>
              <Th>{t('admin.sedes.moneda')}</Th>
              <Th>{t('admin.comun.estado')}</Th>
            </tr>
          </TablaCabecera>
          <TablaCuerpo>
            {(consulta.data ?? []).map((s) => (
              <Fila key={s.id} className="hover:bg-acento-suave/50">
                <Td>
                  <button
                    type="button"
                    className="font-medium text-acento-texto underline-offset-4 hover:underline"
                    onClick={() => {
                      void navigate({
                        to: '/administracion/sedes/$sedeId',
                        params: { sedeId: s.id },
                      });
                    }}
                  >
                    {s.nombre}
                  </button>
                </Td>
                <Td className="num">{s.codigo}</Td>
                <Td className="text-secundario">{s.zonaHoraria}</Td>
                <Td className="num">{s.monedaBase}</Td>
                <Td>
                  <Insignia variante={s.activa ? 'exito' : 'neutra'}>
                    {s.activa ? t('admin.comun.activo') : t('admin.comun.inactivo')}
                  </Insignia>
                </Td>
              </Fila>
            ))}
          </TablaCuerpo>
        </Tabla>
      </EstadoConsulta>
      {nueva && (
        <DialogoSede
          sede={null}
          alCerrar={() => {
            setNueva(false);
          }}
        />
      )}
    </section>
  );
}

export function PaginaSedeDetalle({ id }: { id: string }) {
  const { t } = useTranslation();
  const { permisos } = useYo();
  const qc = useQueryClient();
  const consulta = useQuery({ queryKey: ['admin', 'sede', id], queryFn: () => adminApi.sede(id) });
  useTitulo(consulta.data?.nombre ?? t('admin.nav.sedes'));
  const [editando, setEditando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const sede = consulta.data;
  const cambiarEstado = useMutation({
    mutationFn: () => adminApi.estadoSede(id, sede?.activa ? 'desactivar' : 'activar'),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['admin', 'sedes'] });
      await qc.invalidateQueries({ queryKey: ['admin', 'sede', id] });
      await qc.invalidateQueries({ queryKey: ['yo'] });
      setConfirmar(false);
    },
  });
  return (
    <section className="space-y-8">
      <Link
        to="/administracion/sedes"
        className="inline-flex items-center gap-1 text-sm font-medium text-acento-texto underline-offset-4 hover:underline"
      >
        <ChevronLeft className="size-4" aria-hidden />
        {t('admin.sedes.volver')}
      </Link>
      <EstadoConsulta consulta={consulta} vacio={false} textoVacio="">
        {sede && (
          <>
            <header className="flex flex-wrap items-center gap-3">
              <h2 className="text-3xl font-semibold">{sede.nombre}</h2>
              <Insignia variante={sede.activa ? 'exito' : 'neutra'}>
                {sede.activa ? t('admin.comun.activo') : t('admin.comun.inactivo')}
              </Insignia>
              <p className="num basis-full text-secundario">
                {sede.codigo} · {sede.zonaHoraria} · {sede.monedaBase}
              </p>
              <div className="flex gap-2">
                <Boton
                  variante="secundario"
                  onClick={() => {
                    setEditando(true);
                  }}
                >
                  <Pencil />
                  {t('admin.comun.editar')}
                </Boton>
                <Boton
                  variante="secundario"
                  onClick={() => {
                    setConfirmar(true);
                  }}
                >
                  {sede.activa ? t('admin.comun.desactivar') : t('admin.comun.activar')}
                </Boton>
              </div>
            </header>
            {puede(permisos, 'organizacion.recurso.administrar') && (
              <>
                <Areas sedeId={id} />
                <Recursos sedeId={id} />
              </>
            )}
            {editando && (
              <DialogoSede
                sede={sede}
                alCerrar={() => {
                  setEditando(false);
                }}
              />
            )}
            <DialogoConfirmar
              abierto={confirmar}
              alCambiar={setConfirmar}
              titulo={
                sede.activa ? t('admin.sedes.desactivarTitulo') : t('admin.sedes.activarTitulo')
              }
              texto={
                sede.activa
                  ? t('admin.sedes.desactivarTexto', { nombre: sede.nombre })
                  : t('admin.sedes.activarTexto', { nombre: sede.nombre })
              }
              boton={sede.activa ? t('admin.comun.desactivar') : t('admin.comun.activar')}
              peligro={sede.activa}
              mutacion={cambiarEstado}
            />
          </>
        )}
      </EstadoConsulta>
    </section>
  );
}

function Areas({ sedeId }: { sedeId: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const consulta = useQuery({
    queryKey: ['admin', 'sede', sedeId, 'areas'],
    queryFn: () => adminApi.areas(sedeId),
  });
  const [abierta, setAbierta] = useState<{ area: AreaAdmin | null } | null>(null);
  return (
    <section aria-label={t('admin.sedes.areas')}>
      <Cabecera
        titulo={t('admin.sedes.areas')}
        accion={
          <Boton
            variante="secundario"
            onClick={() => {
              setAbierta({ area: null });
            }}
          >
            <Plus />
            {t('admin.sedes.nuevaArea')}
          </Boton>
        }
      />
      <EstadoConsulta
        consulta={consulta}
        vacio={(consulta.data?.length ?? 0) === 0}
        textoVacio={t('admin.sedes.areasVacio')}
      >
        <Tabla>
          <TablaCabecera>
            <tr>
              <Th>{t('admin.comun.nombre')}</Th>
              <Th>{t('admin.comun.tipo')}</Th>
              <Th className="w-0">
                <span className="sr-only">{t('admin.comun.acciones')}</span>
              </Th>
            </tr>
          </TablaCabecera>
          <TablaCuerpo>
            {(consulta.data ?? []).map((a) => (
              <Fila key={a.id}>
                <Td className="font-medium">{a.nombre}</Td>
                <Td>{t(`admin.sedes.tiposArea.${a.tipo}`, { defaultValue: a.tipo })}</Td>
                <Td>
                  <Boton
                    variante="enlace"
                    onClick={() => {
                      setAbierta({ area: a });
                    }}
                  >
                    {t('admin.comun.editar')}
                  </Boton>
                </Td>
              </Fila>
            ))}
          </TablaCuerpo>
        </Tabla>
      </EstadoConsulta>
      {abierta && (
        <DialogoArea
          sedeId={sedeId}
          area={abierta.area}
          alCerrar={() => {
            setAbierta(null);
          }}
          alGuardar={async () => {
            await qc.invalidateQueries({ queryKey: ['admin', 'sede', sedeId] });
          }}
        />
      )}
    </section>
  );
}

function DialogoArea({
  sedeId,
  area,
  alCerrar,
  alGuardar,
}: {
  sedeId: string;
  area: AreaAdmin | null;
  alCerrar: () => void;
  alGuardar: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const [nombre, setNombre] = useState(area?.nombre ?? '');
  const [tipo, setTipo] = useState<string>(area?.tipo ?? TIPOS_AREA[0]);
  const [invalidos, setInvalidos] = useState<Set<string>>(new Set());
  const guardar = useMutation({
    mutationFn: (c: unknown) =>
      area ? adminApi.editarArea(sedeId, area.id, c) : adminApi.crearArea(sedeId, c),
    onSuccess: async () => {
      await alGuardar();
      alCerrar();
    },
  });
  return (
    <DialogoFormulario
      abierto
      alCerrar={alCerrar}
      titulo={area ? t('admin.sedes.editarArea') : t('admin.sedes.nuevaArea')}
      error={guardar.error}
      pendiente={guardar.isPending}
      alEnviar={() => {
        const datos = { nombre, tipo };
        const malos = camposInvalidos(esquemaAreaCrear, datos);
        setInvalidos(malos);
        if (malos.size === 0) guardar.mutate(datos);
      }}
    >
      <Campo
        etiqueta={t('admin.comun.nombre')}
        value={nombre}
        error={invalidos.has('nombre') ? t('admin.comun.campoInvalido') : undefined}
        onChange={(e) => {
          setNombre(e.target.value);
        }}
      />
      <CampoSelect
        etiqueta={t('admin.comun.tipo')}
        value={tipo}
        onChange={(e) => {
          setTipo(e.target.value);
        }}
      >
        {TIPOS_AREA.map((x) => (
          <option key={x} value={x}>
            {t(`admin.sedes.tiposArea.${x}`)}
          </option>
        ))}
      </CampoSelect>
    </DialogoFormulario>
  );
}

function Recursos({ sedeId }: { sedeId: string }) {
  const { t } = useTranslation();
  const consulta = useQuery({
    queryKey: ['admin', 'sede', sedeId, 'recursos'],
    queryFn: () => adminApi.recursos(sedeId),
  });
  const areas = useQuery({
    queryKey: ['admin', 'sede', sedeId, 'areas'],
    queryFn: () => adminApi.areas(sedeId),
  });
  const qc = useQueryClient();
  const [abierto, setAbierto] = useState<{ recurso: RecursoAdmin | null } | null>(null);
  const nombreArea = (id: string) => areas.data?.find((a) => a.id === id)?.nombre ?? '';
  return (
    <section aria-label={t('admin.sedes.recursos')}>
      <Cabecera
        titulo={t('admin.sedes.recursos')}
        accion={
          <Boton
            variante="secundario"
            disabled={(areas.data?.length ?? 0) === 0}
            onClick={() => {
              setAbierto({ recurso: null });
            }}
          >
            <Plus />
            {t('admin.sedes.nuevoRecurso')}
          </Boton>
        }
      />
      {(areas.data?.length ?? 0) === 0 && areas.isSuccess && (
        <p className="mb-3 text-sm text-secundario">{t('admin.sedes.recursoSinAreas')}</p>
      )}
      <EstadoConsulta
        consulta={consulta}
        vacio={(consulta.data?.length ?? 0) === 0}
        textoVacio={t('admin.sedes.recursosVacio')}
      >
        <Tabla>
          <TablaCabecera>
            <tr>
              <Th>{t('admin.comun.nombre')}</Th>
              <Th>{t('admin.comun.tipo')}</Th>
              <Th>{t('admin.sedes.area')}</Th>
              <Th>{t('admin.comun.estado')}</Th>
              <Th className="w-0">
                <span className="sr-only">{t('admin.comun.acciones')}</span>
              </Th>
            </tr>
          </TablaCabecera>
          <TablaCuerpo>
            {(consulta.data ?? []).map((r) => (
              <Fila key={r.id}>
                <Td className="font-medium">{r.nombre}</Td>
                <Td>{t(`admin.sedes.tiposRecurso.${r.tipo}`, { defaultValue: r.tipo })}</Td>
                <Td className="text-secundario">{nombreArea(r.areaId)}</Td>
                <Td>
                  <Insignia variante={r.activo ? 'exito' : 'neutra'}>
                    {r.activo ? t('admin.comun.activo') : t('admin.comun.inactivo')}
                  </Insignia>
                </Td>
                <Td>
                  <Boton
                    variante="enlace"
                    onClick={() => {
                      setAbierto({ recurso: r });
                    }}
                  >
                    {t('admin.comun.editar')}
                  </Boton>
                </Td>
              </Fila>
            ))}
          </TablaCuerpo>
        </Tabla>
      </EstadoConsulta>
      {abierto && (
        <DialogoRecurso
          sedeId={sedeId}
          recurso={abierto.recurso}
          areas={areas.data ?? []}
          alCerrar={() => {
            setAbierto(null);
          }}
          alGuardar={async () => {
            await qc.invalidateQueries({ queryKey: ['admin', 'sede', sedeId, 'recursos'] });
          }}
        />
      )}
    </section>
  );
}

function DialogoRecurso({
  sedeId,
  recurso,
  areas,
  alCerrar,
  alGuardar,
}: {
  sedeId: string;
  recurso: RecursoAdmin | null;
  areas: AreaAdmin[];
  alCerrar: () => void;
  alGuardar: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const [nombre, setNombre] = useState(recurso?.nombre ?? '');
  const [tipo, setTipo] = useState<string>(recurso?.tipo ?? TIPOS_RECURSO[0]);
  const [areaId, setAreaId] = useState(recurso?.areaId ?? areas[0]?.id ?? '');
  const [activo, setActivo] = useState(recurso?.activo ?? true);
  const [invalidos, setInvalidos] = useState<Set<string>>(new Set());
  const guardar = useMutation({
    mutationFn: (c: unknown) =>
      recurso ? adminApi.editarRecurso(sedeId, recurso.id, c) : adminApi.crearRecurso(sedeId, c),
    onSuccess: async () => {
      await alGuardar();
      alCerrar();
    },
  });
  return (
    <DialogoFormulario
      abierto
      alCerrar={alCerrar}
      titulo={recurso ? t('admin.sedes.editarRecurso') : t('admin.sedes.nuevoRecurso')}
      error={guardar.error}
      pendiente={guardar.isPending}
      alEnviar={() => {
        const datos = { nombre, tipo, areaId };
        const malos = camposInvalidos(esquemaRecursoCrear, datos);
        setInvalidos(malos);
        if (malos.size === 0) guardar.mutate(recurso ? { ...datos, activo } : datos);
      }}
    >
      <Campo
        etiqueta={t('admin.comun.nombre')}
        value={nombre}
        error={invalidos.has('nombre') ? t('admin.comun.campoInvalido') : undefined}
        onChange={(e) => {
          setNombre(e.target.value);
        }}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoSelect
          etiqueta={t('admin.comun.tipo')}
          value={tipo}
          onChange={(e) => {
            setTipo(e.target.value);
          }}
        >
          {TIPOS_RECURSO.map((x) => (
            <option key={x} value={x}>
              {t(`admin.sedes.tiposRecurso.${x}`)}
            </option>
          ))}
        </CampoSelect>
        <CampoSelect
          etiqueta={t('admin.sedes.area')}
          value={areaId}
          error={invalidos.has('areaId') ? t('admin.comun.campoInvalido') : undefined}
          onChange={(e) => {
            setAreaId(e.target.value);
          }}
        >
          {areas.map((a) => (
            <option key={a.id} value={a.id}>
              {a.nombre}
            </option>
          ))}
        </CampoSelect>
      </div>
      {recurso && (
        <Casilla
          etiqueta={t('admin.comun.activo')}
          checked={activo}
          onCheckedChange={(v) => {
            setActivo(v === true);
          }}
        />
      )}
    </DialogoFormulario>
  );
}

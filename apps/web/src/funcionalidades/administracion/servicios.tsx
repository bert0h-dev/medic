import {
  CATEGORIAS_FISCALES,
  EMISORES_POR_DEFECTO,
  esquemaEspecialidadCrear,
  esquemaServicioCrear,
  esquemaServicioEditar,
  TIPOS_AREA,
  TIPOS_SERVICIO,
} from '@medic/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Boton } from '@/componentes/ui/boton';
import { Campo } from '@/componentes/ui/campo';
import { Casilla } from '@/componentes/ui/checkbox';
import { Insignia } from '@/componentes/ui/insignia';
import { CampoSelect } from '@/componentes/ui/select';
import { Fila, Tabla, TablaCabecera, TablaCuerpo, Td, Th } from '@/componentes/ui/tabla';
import { AvisoError } from '@/funcionalidades/auth/aviso-error';
import { adminApi, type EspecialidadAdmin, type ServicioAdmin } from '@/lib/admin';
import { puede } from '@/lib/admin-secciones';
import { useTitulo, useYo } from '@/lib/usar';

import { Cabecera, camposInvalidos, DialogoFormulario, EstadoConsulta } from './comun';

const nulo = (s: string) => (s.trim() === '' ? null : s.trim());

function DialogoServicio({
  servicio,
  especialidades,
  alCerrar,
}: {
  servicio: ServicioAdmin | null;
  especialidades: EspecialidadAdmin[];
  alCerrar: () => void;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [codigo, setCodigo] = useState(servicio?.codigo ?? '');
  const [nombreEs, setNombreEs] = useState(servicio?.nombreEs ?? '');
  const [nombreEn, setNombreEn] = useState(servicio?.nombreEn ?? '');
  const [tipo, setTipo] = useState<string>(servicio?.tipo ?? TIPOS_SERVICIO[0]);
  const [especialidadId, setEspecialidadId] = useState(servicio?.especialidadId ?? '');
  const [areaTipo, setAreaTipo] = useState(servicio?.areaTipo ?? '');
  const [duracion, setDuracion] = useState(servicio?.duracionMin?.toString() ?? '');
  const [agendable, setAgendable] = useState(servicio?.agendable ?? false);
  const [prodServ, setProdServ] = useState(servicio?.claveProdServSat ?? '');
  const [unidad, setUnidad] = useState(servicio?.claveUnidadSat ?? '');
  const [objeto, setObjeto] = useState(servicio?.objetoImpuesto ?? '');
  const [categoria, setCategoria] = useState<string>(
    servicio?.categoriaFiscal ?? CATEGORIAS_FISCALES[0],
  );
  const [emisor, setEmisor] = useState<string>(
    servicio?.emisorPorDefecto ?? EMISORES_POR_DEFECTO[0],
  );
  const [invalidos, setInvalidos] = useState<Set<string>>(new Set());
  const guardar = useMutation({
    mutationFn: (c: unknown) =>
      servicio ? adminApi.editarServicio(servicio.id, c) : adminApi.crearServicio(c),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['admin', 'servicios'] });
      alCerrar();
    },
  });
  const msg = (c: string) => (invalidos.has(c) ? t('admin.comun.campoInvalido') : undefined);
  const texto = (
    etiqueta: string,
    campo: string,
    valor: string,
    poner: (v: string) => void,
    extra: { ayuda?: string } = {},
  ) => (
    <Campo
      etiqueta={etiqueta}
      value={valor}
      error={msg(campo)}
      onChange={(e) => {
        poner(e.target.value);
      }}
      {...extra}
    />
  );
  return (
    <DialogoFormulario
      abierto
      alCerrar={alCerrar}
      titulo={servicio ? t('admin.servicios.editar') : t('admin.servicios.nuevo')}
      error={guardar.error}
      pendiente={guardar.isPending}
      alEnviar={() => {
        const cuerpo = {
          nombreEs,
          nombreEn: nulo(nombreEn),
          tipo,
          especialidadId: nulo(especialidadId),
          areaTipo: nulo(areaTipo),
          duracionMin: duracion.trim() === '' ? null : Number(duracion),
          agendable,
          claveProdServSat: nulo(prodServ),
          claveUnidadSat: nulo(unidad),
          objetoImpuesto: nulo(objeto),
          categoriaFiscal: categoria,
          emisorPorDefecto: emisor,
        };
        const datos = servicio ? cuerpo : { codigo, ...cuerpo };
        const malos = camposInvalidos(
          servicio ? esquemaServicioEditar : esquemaServicioCrear,
          datos,
        );
        setInvalidos(malos);
        if (malos.size === 0) guardar.mutate(datos);
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo
          etiqueta={t('admin.comun.codigo')}
          value={codigo}
          disabled={servicio !== null}
          error={msg('codigo')}
          onChange={(e) => {
            setCodigo(e.target.value);
          }}
        />
        <CampoSelect
          etiqueta={t('admin.comun.tipo')}
          value={tipo}
          onChange={(e) => {
            setTipo(e.target.value);
          }}
        >
          {TIPOS_SERVICIO.map((x) => (
            <option key={x} value={x}>
              {t(`admin.servicios.tipos.${x}`)}
            </option>
          ))}
        </CampoSelect>
        {texto(t('admin.servicios.nombreEs'), 'nombreEs', nombreEs, setNombreEs)}
        {texto(t('admin.servicios.nombreEn'), 'nombreEn', nombreEn, setNombreEn)}
        <CampoSelect
          etiqueta={t('admin.servicios.especialidad')}
          value={especialidadId}
          onChange={(e) => {
            setEspecialidadId(e.target.value);
          }}
        >
          <option value="">{t('admin.servicios.sinEspecialidad')}</option>
          {especialidades.map((x) => (
            <option key={x.id} value={x.id}>
              {x.nombreEs}
            </option>
          ))}
        </CampoSelect>
        <CampoSelect
          etiqueta={t('admin.servicios.areaTipo')}
          value={areaTipo}
          onChange={(e) => {
            setAreaTipo(e.target.value);
          }}
        >
          <option value="">{t('admin.servicios.sinArea')}</option>
          {TIPOS_AREA.map((x) => (
            <option key={x} value={x}>
              {t(`admin.sedes.tiposArea.${x}`)}
            </option>
          ))}
        </CampoSelect>
        <Campo
          etiqueta={t('admin.servicios.duracion')}
          inputMode="numeric"
          value={duracion}
          error={msg('duracionMin')}
          onChange={(e) => {
            setDuracion(e.target.value);
          }}
        />
        <div className="flex items-end pb-2">
          <Casilla
            etiqueta={t('admin.servicios.agendable')}
            checked={agendable}
            onCheckedChange={(v) => {
              setAgendable(v === true);
            }}
          />
        </div>
      </div>
      <h3 className="pt-2 text-sm font-semibold">{t('admin.servicios.fiscal')}</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        {texto(t('admin.servicios.claveProdServ'), 'claveProdServSat', prodServ, setProdServ)}
        {texto(t('admin.servicios.claveUnidad'), 'claveUnidadSat', unidad, setUnidad)}
        {texto(t('admin.servicios.objetoImpuesto'), 'objetoImpuesto', objeto, setObjeto)}
        <CampoSelect
          etiqueta={t('admin.servicios.categoriaFiscal')}
          value={categoria}
          onChange={(e) => {
            setCategoria(e.target.value);
          }}
        >
          {CATEGORIAS_FISCALES.map((x) => (
            <option key={x} value={x}>
              {t(`admin.categorias.${x}`)}
            </option>
          ))}
        </CampoSelect>
        <CampoSelect
          etiqueta={t('admin.servicios.emisor')}
          value={emisor}
          onChange={(e) => {
            setEmisor(e.target.value);
          }}
        >
          {EMISORES_POR_DEFECTO.map((x) => (
            <option key={x} value={x}>
              {t(`admin.servicios.emisores.${x}`)}
            </option>
          ))}
        </CampoSelect>
      </div>
    </DialogoFormulario>
  );
}

function DialogoEspecialidad({
  especialidad,
  alCerrar,
}: {
  especialidad: EspecialidadAdmin | null;
  alCerrar: () => void;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [codigo, setCodigo] = useState(especialidad?.codigo ?? '');
  const [nombreEs, setNombreEs] = useState(especialidad?.nombreEs ?? '');
  const [nombreEn, setNombreEn] = useState(especialidad?.nombreEn ?? '');
  const [conf, setConf] = useState(especialidad?.confidencialPorDefecto ?? false);
  const [invalidos, setInvalidos] = useState<Set<string>>(new Set());
  const guardar = useMutation({
    mutationFn: (c: unknown) =>
      especialidad
        ? adminApi.editarEspecialidad(especialidad.id, c)
        : adminApi.crearEspecialidad(c),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['admin', 'especialidades'] });
      alCerrar();
    },
  });
  const msg = (c: string) => (invalidos.has(c) ? t('admin.comun.campoInvalido') : undefined);
  return (
    <DialogoFormulario
      abierto
      alCerrar={alCerrar}
      titulo={
        especialidad
          ? t('admin.servicios.editarEspecialidad')
          : t('admin.servicios.nuevaEspecialidad')
      }
      error={guardar.error}
      pendiente={guardar.isPending}
      alEnviar={() => {
        const datos = {
          codigo,
          nombreEs,
          nombreEn: nulo(nombreEn),
          confidencialPorDefecto: conf,
        };
        const malos = camposInvalidos(esquemaEspecialidadCrear, datos);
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
        <div />
        <Campo
          etiqueta={t('admin.servicios.nombreEs')}
          value={nombreEs}
          error={msg('nombreEs')}
          onChange={(e) => {
            setNombreEs(e.target.value);
          }}
        />
        <Campo
          etiqueta={t('admin.servicios.nombreEn')}
          value={nombreEn}
          error={msg('nombreEn')}
          onChange={(e) => {
            setNombreEn(e.target.value);
          }}
        />
      </div>
      <Casilla
        etiqueta={t('admin.servicios.confidencial')}
        ayuda={t('admin.servicios.confidencialAyuda')}
        checked={conf}
        onCheckedChange={(v) => {
          setConf(v === true);
        }}
      />
    </DialogoFormulario>
  );
}

export function PaginaServicios() {
  const { t, i18n } = useTranslation();
  useTitulo(t('admin.nav.servicios'));
  const { permisos } = useYo();
  const administrar = puede(permisos, 'catalogos.servicio.administrar');
  const qc = useQueryClient();
  const [filtro, setFiltro] = useState<'' | 'activos' | 'inactivos'>('');
  const [servicioAbierto, setServicioAbierto] = useState<{ s: ServicioAdmin | null } | null>(null);
  const [especialidadAbierta, setEspecialidadAbierta] = useState<{
    e: EspecialidadAdmin | null;
  } | null>(null);
  const activo = filtro === '' ? undefined : filtro === 'activos';
  const servicios = useQuery({
    queryKey: ['admin', 'servicios', filtro],
    queryFn: () => adminApi.servicios(activo),
  });
  const especialidades = useQuery({
    queryKey: ['admin', 'especialidades'],
    queryFn: adminApi.especialidades,
  });
  const alternar = useMutation({
    mutationFn: (s: ServicioAdmin) =>
      adminApi.estadoServicio(s.id, s.activo ? 'desactivar' : 'activar'),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'servicios'] }),
  });
  const nombreEsp = (id: string | null) =>
    especialidades.data?.find((e) => e.id === id)?.nombreEs ?? '';

  return (
    <div className="space-y-12">
      <section aria-label={t('admin.nav.servicios')}>
        <Cabecera
          titulo={t('admin.nav.servicios')}
          descripcion={t('admin.servicios.descripcion')}
          accion={
            administrar && (
              <Boton
                onClick={() => {
                  setServicioAbierto({ s: null });
                }}
              >
                <Plus />
                {t('admin.servicios.nuevo')}
              </Boton>
            )
          }
        />
        <div className="mb-4">
          <div className="w-full sm:w-56">
            <CampoSelect
              etiqueta={t('admin.comun.estado')}
              etiquetaOculta
              value={filtro}
              onChange={(e) => {
                setFiltro(
                  e.target.value === 'activos'
                    ? 'activos'
                    : e.target.value === 'inactivos'
                      ? 'inactivos'
                      : '',
                );
              }}
            >
              <option value="">{t('admin.servicios.todos')}</option>
              <option value="activos">{t('admin.servicios.soloActivos')}</option>
              <option value="inactivos">{t('admin.servicios.soloInactivos')}</option>
            </CampoSelect>
          </div>
        </div>
        {alternar.isError && (
          <div className="mb-3">
            <AvisoError error={alternar.error} />
          </div>
        )}
        <EstadoConsulta
          consulta={servicios}
          vacio={(servicios.data?.length ?? 0) === 0}
          textoVacio={
            filtro === '' ? t('admin.servicios.vacio') : t('admin.servicios.sinResultados')
          }
        >
          <Tabla>
            <TablaCabecera>
              <tr>
                <Th>{t('admin.comun.nombre')}</Th>
                <Th>{t('admin.comun.tipo')}</Th>
                <Th>{t('admin.servicios.especialidad')}</Th>
                <Th>{t('admin.servicios.duracion')}</Th>
                <Th>{t('admin.comun.estado')}</Th>
                {administrar && (
                  <Th>
                    <span className="sr-only">{t('admin.comun.acciones')}</span>
                  </Th>
                )}
              </tr>
            </TablaCabecera>
            <TablaCuerpo>
              {(servicios.data ?? []).map((s) => (
                <Fila key={s.id}>
                  <Td>
                    <p className="font-medium">
                      {i18n.language === 'en' && s.nombreEn ? s.nombreEn : s.nombreEs}
                    </p>
                    <p className="num text-xs text-secundario">{s.codigo}</p>
                  </Td>
                  <Td>{t(`admin.servicios.tipos.${s.tipo}`)}</Td>
                  <Td className="text-secundario">{nombreEsp(s.especialidadId)}</Td>
                  <Td className="num">{s.duracionMin ? `${String(s.duracionMin)} min` : ''}</Td>
                  <Td>
                    <Insignia variante={s.activo ? 'exito' : 'neutra'}>
                      {s.activo ? t('admin.comun.activo') : t('admin.comun.inactivo')}
                    </Insignia>
                  </Td>
                  {administrar && (
                    <Td className="space-x-4 text-right whitespace-nowrap">
                      <Boton
                        variante="enlace"
                        onClick={() => {
                          setServicioAbierto({ s });
                        }}
                      >
                        {t('admin.comun.editar')}
                      </Boton>
                      <Boton
                        variante="enlace"
                        cargando={alternar.isPending && alternar.variables.id === s.id}
                        onClick={() => {
                          alternar.mutate(s);
                        }}
                      >
                        {s.activo ? t('admin.comun.desactivar') : t('admin.comun.activar')}
                      </Boton>
                    </Td>
                  )}
                </Fila>
              ))}
            </TablaCuerpo>
          </Tabla>
        </EstadoConsulta>
      </section>

      <section aria-label={t('admin.servicios.especialidades')}>
        <Cabecera
          titulo={t('admin.servicios.especialidades')}
          accion={
            administrar && (
              <Boton
                variante="secundario"
                onClick={() => {
                  setEspecialidadAbierta({ e: null });
                }}
              >
                <Plus />
                {t('admin.servicios.nuevaEspecialidad')}
              </Boton>
            )
          }
        />
        <EstadoConsulta
          consulta={especialidades}
          vacio={(especialidades.data?.length ?? 0) === 0}
          textoVacio={t('admin.servicios.especialidadesVacio')}
        >
          <Tabla>
            <TablaCabecera>
              <tr>
                <Th>{t('admin.comun.nombre')}</Th>
                <Th>{t('admin.comun.codigo')}</Th>
                <Th>{t('admin.servicios.confidencial')}</Th>
                {administrar && (
                  <Th>
                    <span className="sr-only">{t('admin.comun.acciones')}</span>
                  </Th>
                )}
              </tr>
            </TablaCabecera>
            <TablaCuerpo>
              {(especialidades.data ?? []).map((e) => (
                <Fila key={e.id}>
                  <Td className="font-medium">
                    {i18n.language === 'en' && e.nombreEn ? e.nombreEn : e.nombreEs}
                  </Td>
                  <Td className="num text-secundario">{e.codigo}</Td>
                  <Td>{e.confidencialPorDefecto ? t('admin.comun.si') : t('admin.comun.no')}</Td>
                  {administrar && (
                    <Td>
                      <Boton
                        variante="enlace"
                        onClick={() => {
                          setEspecialidadAbierta({ e });
                        }}
                      >
                        {t('admin.comun.editar')}
                      </Boton>
                    </Td>
                  )}
                </Fila>
              ))}
            </TablaCuerpo>
          </Tabla>
        </EstadoConsulta>
      </section>

      {servicioAbierto && (
        <DialogoServicio
          servicio={servicioAbierto.s}
          especialidades={especialidades.data ?? []}
          alCerrar={() => {
            setServicioAbierto(null);
          }}
        />
      )}
      {especialidadAbierta && (
        <DialogoEspecialidad
          especialidad={especialidadAbierta.e}
          alCerrar={() => {
            setEspecialidadAbierta(null);
          }}
        />
      )}
    </div>
  );
}

import {
  dinero,
  esIdioma,
  esquemaCambiarPrecio,
  esquemaCerrarVigencia,
  esquemaListaPrecioCrear,
  esquemaPrecioCrear,
  formatearDinero,
  MONEDAS,
  type Moneda,
} from '@medic/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Aviso } from '@/componentes/ui/aviso';
import { Boton } from '@/componentes/ui/boton';
import { Campo } from '@/componentes/ui/campo';
import { Casilla } from '@/componentes/ui/checkbox';
import { Insignia } from '@/componentes/ui/insignia';
import { CampoSelect } from '@/componentes/ui/select';
import { Fila, Tabla, TablaCabecera, TablaCuerpo, Td, Th } from '@/componentes/ui/tabla';
import { AvisoError } from '@/funcionalidades/auth/aviso-error';
import { adminApi, type ListaPrecioAdmin, type PrecioAdmin } from '@/lib/admin';
import { puede } from '@/lib/admin-secciones';
import { diaCivil, hoy } from '@/lib/fechas';
import { useTitulo, useYo } from '@/lib/usar';

import { Cabecera, camposInvalidos, DialogoFormulario, EstadoConsulta } from './comun';

type Accion =
  | { tipo: 'lista'; lista: ListaPrecioAdmin | null }
  | { tipo: 'nuevo' }
  | { tipo: 'cambiar'; precio: PrecioAdmin }
  | { tipo: 'cerrar'; precio: PrecioAdmin };

function DialogoLista({
  lista,
  alCerrar,
}: {
  lista: ListaPrecioAdmin | null;
  alCerrar: () => void;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [codigo, setCodigo] = useState(lista?.codigo ?? '');
  const [nombre, setNombre] = useState(lista?.nombre ?? '');
  const [moneda, setMoneda] = useState<Moneda>(lista?.moneda ?? 'MXN');
  const [activa, setActiva] = useState(lista?.activa ?? true);
  const [invalidos, setInvalidos] = useState<Set<string>>(new Set());
  const guardar = useMutation({
    mutationFn: (c: unknown) =>
      lista ? adminApi.editarLista(lista.id, c) : adminApi.crearLista(c),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['admin', 'listas'] });
      alCerrar();
    },
  });
  const msg = (c: string) => (invalidos.has(c) ? t('admin.comun.campoInvalido') : undefined);
  return (
    <DialogoFormulario
      abierto
      alCerrar={alCerrar}
      titulo={lista ? t('admin.precios.editarLista') : t('admin.precios.nuevaLista')}
      error={guardar.error}
      pendiente={guardar.isPending}
      alEnviar={() => {
        const datos = { codigo, nombre, moneda };
        const malos = camposInvalidos(esquemaListaPrecioCrear, datos);
        setInvalidos(malos);
        if (malos.size === 0) guardar.mutate(lista ? { ...datos, activa } : datos);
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
      {lista && (
        <Casilla
          etiqueta={t('admin.comun.activo')}
          checked={activa}
          onCheckedChange={(v) => {
            setActiva(v === true);
          }}
        />
      )}
    </DialogoFormulario>
  );
}

function DialogoPrecioNuevo({
  lista,
  servicios,
  sedes,
  alCerrar,
}: {
  lista: ListaPrecioAdmin;
  servicios: { id: string; nombre: string }[];
  sedes: { id: string; nombre: string }[];
  alCerrar: () => void;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [servicioId, setServicioId] = useState('');
  const [sedeId, setSedeId] = useState('');
  const [monto, setMonto] = useState('');
  const [desde, setDesde] = useState(hoy());
  const [hasta, setHasta] = useState('');
  const [invalidos, setInvalidos] = useState<Set<string>>(new Set());
  const guardar = useMutation({
    mutationFn: (c: unknown) => adminApi.crearPrecio(c),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['admin', 'precios'] });
      alCerrar();
    },
  });
  const msg = (c: string) => (invalidos.has(c) ? t('admin.comun.campoInvalido') : undefined);
  return (
    <DialogoFormulario
      abierto
      alCerrar={alCerrar}
      titulo={t('admin.precios.nuevo')}
      error={guardar.error}
      pendiente={guardar.isPending}
      alEnviar={() => {
        const datos = {
          listaPrecioId: lista.id,
          servicioId,
          sedeId: sedeId || null,
          monto: monto.trim(),
          desde,
          hasta: hasta || null,
        };
        const malos = camposInvalidos(esquemaPrecioCrear, datos);
        setInvalidos(malos);
        if (malos.size === 0) guardar.mutate(datos);
      }}
    >
      <CampoSelect
        etiqueta={t('admin.precios.servicio')}
        value={servicioId}
        error={msg('servicioId')}
        onChange={(e) => {
          setServicioId(e.target.value);
        }}
      >
        <option value="">{t('admin.precios.elegirServicio')}</option>
        {servicios.map((s) => (
          <option key={s.id} value={s.id}>
            {s.nombre}
          </option>
        ))}
      </CampoSelect>
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoSelect
          etiqueta={t('admin.precios.aplicaA')}
          value={sedeId}
          onChange={(e) => {
            setSedeId(e.target.value);
          }}
        >
          <option value="">{t('admin.comun.todasLasSedes')}</option>
          {sedes.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nombre}
            </option>
          ))}
        </CampoSelect>
        <Campo
          etiqueta={t('admin.precios.monto', { moneda: lista.moneda })}
          inputMode="decimal"
          placeholder="0.00"
          value={monto}
          error={msg('monto')}
          onChange={(e) => {
            setMonto(e.target.value);
          }}
        />
        <Campo
          etiqueta={t('admin.comun.desde')}
          type="date"
          value={desde}
          error={msg('desde')}
          onChange={(e) => {
            setDesde(e.target.value);
          }}
        />
        <Campo
          etiqueta={t('admin.precios.hastaOpcional')}
          type="date"
          value={hasta}
          error={msg('hasta')}
          onChange={(e) => {
            setHasta(e.target.value);
          }}
        />
      </div>
    </DialogoFormulario>
  );
}

function DialogoCambiar({
  precio,
  moneda,
  nombreServicio,
  alCerrar,
}: {
  precio: PrecioAdmin;
  moneda: Moneda;
  nombreServicio: string;
  alCerrar: () => void;
}) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const [monto, setMonto] = useState('');
  const [desde, setDesde] = useState(hoy());
  const [invalidos, setInvalidos] = useState<Set<string>>(new Set());
  const guardar = useMutation({
    mutationFn: (c: unknown) => adminApi.cambiarPrecio(c),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['admin', 'precios'] });
      alCerrar();
    },
  });
  const msg = (c: string) => (invalidos.has(c) ? t('admin.comun.campoInvalido') : undefined);
  const idioma = esIdioma(i18n.language) ? i18n.language : 'es';
  return (
    <DialogoFormulario
      abierto
      alCerrar={alCerrar}
      titulo={t('admin.precios.cambiar')}
      error={guardar.error}
      pendiente={guardar.isPending}
      alEnviar={() => {
        const datos = { precioId: precio.id, monto: monto.trim(), desde };
        const malos = camposInvalidos(esquemaCambiarPrecio, datos);
        setInvalidos(malos);
        if (malos.size === 0) guardar.mutate(datos);
      }}
    >
      <p className="text-sm text-secundario">
        {t('admin.precios.cambiarActual', {
          servicio: nombreServicio,
          monto: formatearDinero(dinero(precio.monto, moneda), idioma),
        })}
      </p>
      <Aviso>{t('admin.precios.cambiarExplicacion')}</Aviso>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo
          etiqueta={t('admin.precios.montoNuevo', { moneda })}
          inputMode="decimal"
          placeholder="0.00"
          value={monto}
          error={msg('monto')}
          onChange={(e) => {
            setMonto(e.target.value);
          }}
        />
        <Campo
          etiqueta={t('admin.precios.empiezaEl')}
          type="date"
          value={desde}
          error={msg('desde')}
          onChange={(e) => {
            setDesde(e.target.value);
          }}
        />
      </div>
    </DialogoFormulario>
  );
}

/** Cierre de una vigencia abierta (precio o tasa): pide el último día vigente. */
export function DialogoCerrarVigencia({
  titulo,
  texto,
  alConfirmar,
  alCerrar,
  invalidar,
}: {
  titulo: string;
  texto: string;
  alConfirmar: (hasta: string) => Promise<unknown>;
  alCerrar: () => void;
  invalidar: string[];
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [hasta, setHasta] = useState(hoy());
  const [malo, setMalo] = useState(false);
  const guardar = useMutation({
    mutationFn: (h: string) => alConfirmar(h),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: invalidar });
      alCerrar();
    },
  });
  return (
    <DialogoFormulario
      abierto
      alCerrar={alCerrar}
      titulo={titulo}
      error={guardar.error}
      pendiente={guardar.isPending}
      alEnviar={() => {
        const invalido = camposInvalidos(esquemaCerrarVigencia, { hasta }).size > 0;
        setMalo(invalido);
        if (!invalido) guardar.mutate(hasta);
      }}
    >
      <p className="text-sm text-secundario">{texto}</p>
      <Campo
        etiqueta={t('admin.precios.ultimoDia')}
        type="date"
        value={hasta}
        error={malo ? t('admin.comun.campoInvalido') : undefined}
        onChange={(e) => {
          setHasta(e.target.value);
        }}
      />
    </DialogoFormulario>
  );
}

export function PaginaPrecios() {
  const { t, i18n } = useTranslation();
  useTitulo(t('admin.nav.precios'));
  const yo = useYo();
  const administrar = puede(yo.permisos, 'catalogos.precio.administrar');
  const qc = useQueryClient();
  const idioma = esIdioma(i18n.language) ? i18n.language : 'es';
  const [elegida, setElegida] = useState('');
  const [accion, setAccion] = useState<Accion | null>(null);
  const listas = useQuery({ queryKey: ['admin', 'listas'], queryFn: adminApi.listas });
  const servicios = useQuery({
    queryKey: ['admin', 'servicios', ''],
    queryFn: () => adminApi.servicios(),
  });
  const sedes = useQuery({ queryKey: ['admin', 'sedes'], queryFn: adminApi.sedes, retry: false });
  const sedesLista = sedes.data
    ? sedes.data.map((s) => ({ id: s.id, nombre: s.nombre }))
    : yo.sedes.map((s) => ({ id: s.id, nombre: s.nombre }));
  const lista =
    listas.data?.find((l) => l.id === elegida) ??
    listas.data?.find((l) => l.esDefault) ??
    listas.data?.[0];
  const precios = useQuery({
    queryKey: ['admin', 'precios', lista?.id],
    queryFn: () => adminApi.precios(lista?.id ?? ''),
    enabled: lista !== undefined,
  });
  const marcarDefault = useMutation({
    mutationFn: () => adminApi.listaDefault(lista?.id ?? ''),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'listas'] }),
  });

  const nombreServicio = (id: string) => {
    const s = servicios.data?.find((x) => x.id === id);
    return s ? (idioma === 'en' && s.nombreEn ? s.nombreEn : s.nombreEs) : id;
  };
  const filas = [...(precios.data ?? [])].sort(
    (a, b) =>
      nombreServicio(a.servicioId).localeCompare(nombreServicio(b.servicioId)) ||
      b.vigenteDesde.localeCompare(a.vigenteDesde),
  );
  const aplicaA = (p: PrecioAdmin) => {
    if (!p.sedeId && !p.medicoId) return t('admin.precios.general');
    const partes = [
      p.sedeId ? (sedesLista.find((s) => s.id === p.sedeId)?.nombre ?? '') : '',
      p.medicoId ? t('admin.precios.medicoEspecifico') : '',
    ];
    return partes.filter(Boolean).join(', ');
  };

  return (
    <section aria-label={t('admin.nav.precios')}>
      <Cabecera
        titulo={t('admin.nav.precios')}
        descripcion={t('admin.precios.descripcion')}
        accion={
          administrar && (
            <Boton
              variante="secundario"
              onClick={() => {
                setAccion({ tipo: 'lista', lista: null });
              }}
            >
              <Plus />
              {t('admin.precios.nuevaLista')}
            </Boton>
          )
        }
      />
      <EstadoConsulta
        consulta={listas}
        vacio={(listas.data?.length ?? 0) === 0}
        textoVacio={t('admin.precios.listasVacio')}
      >
        {lista && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-60">
                <CampoSelect
                  etiqueta={t('admin.precios.lista')}
                  value={lista.id}
                  onChange={(e) => {
                    setElegida(e.target.value);
                  }}
                >
                  {(listas.data ?? []).map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.nombre} ({l.moneda})
                    </option>
                  ))}
                </CampoSelect>
              </div>
              <div className="flex flex-wrap items-center gap-2 pb-1">
                <Insignia variante="acento">{lista.moneda}</Insignia>
                {lista.esDefault && (
                  <Insignia variante="exito">{t('admin.precios.predeterminada')}</Insignia>
                )}
                {!lista.activa && <Insignia>{t('admin.comun.inactivo')}</Insignia>}
              </div>
              {administrar && (
                <div className="ml-auto flex flex-wrap gap-2">
                  <Boton
                    variante="secundario"
                    onClick={() => {
                      setAccion({ tipo: 'lista', lista });
                    }}
                  >
                    <Pencil />
                    {t('admin.precios.editarLista')}
                  </Boton>
                  {!lista.esDefault && (
                    <Boton
                      variante="secundario"
                      cargando={marcarDefault.isPending}
                      onClick={() => {
                        marcarDefault.mutate();
                      }}
                    >
                      {t('admin.precios.marcarPredeterminada')}
                    </Boton>
                  )}
                  <Boton
                    onClick={() => {
                      setAccion({ tipo: 'nuevo' });
                    }}
                  >
                    <Plus />
                    {t('admin.precios.nuevo')}
                  </Boton>
                </div>
              )}
            </div>
            {marcarDefault.isError && <AvisoError error={marcarDefault.error} />}
            <EstadoConsulta
              consulta={precios}
              vacio={filas.length === 0}
              textoVacio={t('admin.precios.vacio')}
            >
              <Tabla>
                <TablaCabecera>
                  <tr>
                    <Th>{t('admin.precios.servicio')}</Th>
                    <Th>{t('admin.precios.aplicaA')}</Th>
                    <Th className="text-right">{t('admin.precios.montoColumna')}</Th>
                    <Th>{t('admin.precios.vigencia')}</Th>
                    {administrar && (
                      <Th>
                        <span className="sr-only">{t('admin.comun.acciones')}</span>
                      </Th>
                    )}
                  </tr>
                </TablaCabecera>
                <TablaCuerpo>
                  {filas.map((p) => (
                    <Fila key={p.id}>
                      <Td className="font-medium">{nombreServicio(p.servicioId)}</Td>
                      <Td className="text-secundario">{aplicaA(p)}</Td>
                      <Td className="num text-right">
                        {formatearDinero(dinero(p.monto, lista.moneda), idioma)}
                      </Td>
                      <Td className="whitespace-nowrap">
                        <span className="num">
                          {diaCivil(p.vigenteDesde, idioma)} –{' '}
                          {p.vigenteHasta ? diaCivil(p.vigenteHasta, idioma) : ''}
                        </span>{' '}
                        {!p.vigenteHasta && (
                          <Insignia variante="exito">{t('admin.precios.vigente')}</Insignia>
                        )}
                      </Td>
                      {administrar && (
                        <Td className="space-x-4 text-right whitespace-nowrap">
                          {!p.vigenteHasta && (
                            <>
                              <Boton
                                variante="enlace"
                                onClick={() => {
                                  setAccion({ tipo: 'cambiar', precio: p });
                                }}
                              >
                                {t('admin.precios.cambiar')}
                              </Boton>
                              <Boton
                                variante="enlace"
                                onClick={() => {
                                  setAccion({ tipo: 'cerrar', precio: p });
                                }}
                              >
                                {t('admin.precios.cerrarVigencia')}
                              </Boton>
                            </>
                          )}
                        </Td>
                      )}
                    </Fila>
                  ))}
                </TablaCuerpo>
              </Tabla>
            </EstadoConsulta>
          </div>
        )}
      </EstadoConsulta>

      {accion?.tipo === 'lista' && (
        <DialogoLista
          lista={accion.lista}
          alCerrar={() => {
            setAccion(null);
          }}
        />
      )}
      {accion?.tipo === 'nuevo' && lista && (
        <DialogoPrecioNuevo
          lista={lista}
          servicios={(servicios.data ?? [])
            .filter((s) => s.activo)
            .map((s) => ({ id: s.id, nombre: nombreServicio(s.id) }))}
          sedes={sedesLista}
          alCerrar={() => {
            setAccion(null);
          }}
        />
      )}
      {accion?.tipo === 'cambiar' && lista && (
        <DialogoCambiar
          precio={accion.precio}
          moneda={lista.moneda}
          nombreServicio={nombreServicio(accion.precio.servicioId)}
          alCerrar={() => {
            setAccion(null);
          }}
        />
      )}
      {accion?.tipo === 'cerrar' && (
        <DialogoCerrarVigencia
          titulo={t('admin.precios.cerrarVigencia')}
          texto={t('admin.precios.cerrarTexto', {
            servicio: nombreServicio(accion.precio.servicioId),
          })}
          alConfirmar={(hasta) => adminApi.cerrarPrecio(accion.precio.id, hasta)}
          invalidar={['admin', 'precios']}
          alCerrar={() => {
            setAccion(null);
          }}
        />
      )}
    </section>
  );
}

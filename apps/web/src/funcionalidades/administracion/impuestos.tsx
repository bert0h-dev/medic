import {
  CATEGORIAS_FISCALES,
  esquemaTasaCrear,
  TIPOS_FACTOR,
  type CategoriaFiscal,
  type TipoFactor,
} from '@medic/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Boton } from '@/componentes/ui/boton';
import { Campo } from '@/componentes/ui/campo';
import { Insignia } from '@/componentes/ui/insignia';
import { CampoSelect } from '@/componentes/ui/select';
import { Fila, Tabla, TablaCabecera, TablaCuerpo, Td, Th } from '@/componentes/ui/tabla';
import { adminApi, type TasaAdmin } from '@/lib/admin';
import { diaCivil, hoy } from '@/lib/fechas';
import { porcentajeATasa, tasaAPorcentaje } from '@/lib/porcentaje';
import { useTitulo, useYo } from '@/lib/usar';

import { Cabecera, camposInvalidos, DialogoFormulario, EstadoConsulta } from './comun';
import { DialogoCerrarVigencia } from './precios';

function DialogoTasa({
  sedes,
  alCerrar,
}: {
  sedes: { id: string; nombre: string }[];
  alCerrar: () => void;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [sedeId, setSedeId] = useState('');
  const [categoria, setCategoria] = useState<CategoriaFiscal>('servicio_medico');
  const [factor, setFactor] = useState<TipoFactor>('Tasa');
  const [pct, setPct] = useState('');
  const [desde, setDesde] = useState(hoy());
  const [hasta, setHasta] = useState('');
  const [invalidos, setInvalidos] = useState<Set<string>>(new Set());
  const guardar = useMutation({
    mutationFn: (c: unknown) => adminApi.crearTasa(c),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['admin', 'tasas'] });
      alCerrar();
    },
  });
  const msg = (c: string) => (invalidos.has(c) ? t('admin.comun.campoInvalido') : undefined);
  return (
    <DialogoFormulario
      abierto
      alCerrar={alCerrar}
      titulo={t('admin.impuestos.nueva')}
      error={guardar.error}
      pendiente={guardar.isPending}
      alEnviar={() => {
        const tasa = factor === 'Exento' ? null : porcentajeATasa(pct);
        const datos = {
          sedeId: sedeId || null,
          categoriaFiscal: categoria,
          tipoFactor: factor,
          tasa,
          desde,
          hasta: hasta || null,
        };
        const malos = camposInvalidos(esquemaTasaCrear, datos);
        setInvalidos(malos);
        if (malos.size === 0) guardar.mutate(datos);
      }}
    >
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
        <CampoSelect
          etiqueta={t('admin.impuestos.categoria')}
          value={categoria}
          onChange={(e) => {
            setCategoria(
              CATEGORIAS_FISCALES.find((c) => c === e.target.value) ?? 'servicio_medico',
            );
          }}
        >
          {CATEGORIAS_FISCALES.map((c) => (
            <option key={c} value={c}>
              {t(`admin.categorias.${c}`)}
            </option>
          ))}
        </CampoSelect>
        <CampoSelect
          etiqueta={t('admin.impuestos.factor')}
          value={factor}
          onChange={(e) => {
            setFactor(e.target.value === 'Exento' ? 'Exento' : 'Tasa');
          }}
        >
          {TIPOS_FACTOR.map((f) => (
            <option key={f} value={f}>
              {t(`admin.impuestos.factores.${f}`)}
            </option>
          ))}
        </CampoSelect>
        {factor === 'Tasa' && (
          <Campo
            etiqueta={t('admin.impuestos.porcentaje')}
            inputMode="decimal"
            placeholder="16"
            value={pct}
            error={msg('tasa')}
            onChange={(e) => {
              setPct(e.target.value);
            }}
          />
        )}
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

export function PaginaImpuestos() {
  const { t, i18n } = useTranslation();
  useTitulo(t('admin.nav.impuestos'));
  const yo = useYo();
  const [nueva, setNueva] = useState(false);
  const [cerrar, setCerrar] = useState<TasaAdmin | null>(null);
  const tasas = useQuery({ queryKey: ['admin', 'tasas'], queryFn: adminApi.tasas });
  const sedes = useQuery({ queryKey: ['admin', 'sedes'], queryFn: adminApi.sedes, retry: false });
  const sedesLista = sedes.data
    ? sedes.data.map((s) => ({ id: s.id, nombre: s.nombre }))
    : yo.sedes.map((s) => ({ id: s.id, nombre: s.nombre }));
  return (
    <section aria-label={t('admin.nav.impuestos')}>
      <Cabecera
        titulo={t('admin.nav.impuestos')}
        descripcion={t('admin.impuestos.descripcion')}
        accion={
          <Boton
            onClick={() => {
              setNueva(true);
            }}
          >
            <Plus />
            {t('admin.impuestos.nueva')}
          </Boton>
        }
      />
      <EstadoConsulta
        consulta={tasas}
        vacio={(tasas.data?.length ?? 0) === 0}
        textoVacio={t('admin.impuestos.vacio')}
      >
        <Tabla>
          <TablaCabecera>
            <tr>
              <Th>{t('admin.impuestos.categoria')}</Th>
              <Th>{t('admin.precios.aplicaA')}</Th>
              <Th className="text-right">{t('admin.impuestos.tasa')}</Th>
              <Th>{t('admin.precios.vigencia')}</Th>
              <Th>
                <span className="sr-only">{t('admin.comun.acciones')}</span>
              </Th>
            </tr>
          </TablaCabecera>
          <TablaCuerpo>
            {(tasas.data ?? []).map((x) => (
              <Fila key={x.id}>
                <Td className="font-medium">{t(`admin.categorias.${x.categoriaFiscal}`)}</Td>
                <Td className="text-secundario">
                  {x.sedeId
                    ? (sedesLista.find((s) => s.id === x.sedeId)?.nombre ?? '')
                    : t('admin.comun.todasLasSedes')}
                </Td>
                <Td className="num text-right">
                  {x.tasa === null
                    ? t('admin.impuestos.factores.Exento')
                    : `${tasaAPorcentaje(x.tasa)} %`}
                </Td>
                <Td className="whitespace-nowrap">
                  <span className="num">
                    {diaCivil(x.vigenteDesde, i18n.language)} –{' '}
                    {x.vigenteHasta ? diaCivil(x.vigenteHasta, i18n.language) : ''}
                  </span>{' '}
                  {!x.vigenteHasta && (
                    <Insignia variante="exito">{t('admin.precios.vigente')}</Insignia>
                  )}
                </Td>
                <Td className="text-right">
                  {!x.vigenteHasta && (
                    <Boton
                      variante="enlace"
                      onClick={() => {
                        setCerrar(x);
                      }}
                    >
                      {t('admin.precios.cerrarVigencia')}
                    </Boton>
                  )}
                </Td>
              </Fila>
            ))}
          </TablaCuerpo>
        </Tabla>
      </EstadoConsulta>
      {nueva && (
        <DialogoTasa
          sedes={sedesLista}
          alCerrar={() => {
            setNueva(false);
          }}
        />
      )}
      {cerrar && (
        <DialogoCerrarVigencia
          titulo={t('admin.precios.cerrarVigencia')}
          texto={t('admin.impuestos.cerrarTexto', {
            categoria: t(`admin.categorias.${cerrar.categoriaFiscal}`),
          })}
          alConfirmar={(hasta) => adminApi.cerrarTasa(cerrar.id, hasta)}
          invalidar={['admin', 'tasas']}
          alCerrar={() => {
            setCerrar(null);
          }}
        />
      )}
    </section>
  );
}

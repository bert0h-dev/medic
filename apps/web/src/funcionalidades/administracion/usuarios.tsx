import {
  ESTADOS_USUARIO,
  esquemaCrearUsuario,
  IDIOMAS,
  type EstadoUsuario,
  type UsuarioAdmin,
  type UsuarioConContrasenaTemporal,
} from '@medic/shared';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Copy, Check, Plus, Search } from 'lucide-react';
import { useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { AccionesDialogo, Dialogo } from '@/componentes/ui/dialogo';
import { Aviso } from '@/componentes/ui/aviso';
import { Boton } from '@/componentes/ui/boton';
import { Campo, claseInput } from '@/componentes/ui/campo';
import { Insignia } from '@/componentes/ui/insignia';
import { CampoSelect } from '@/componentes/ui/select';
import { Fila, Tabla, TablaCabecera, TablaCuerpo, Td, Th } from '@/componentes/ui/tabla';
import { AvisoError } from '@/funcionalidades/auth/aviso-error';
import { adminApi } from '@/lib/admin';
import { puede } from '@/lib/admin-secciones';
import { fechaHora } from '@/lib/fechas';
import { useCopiar, useDebounce, useTitulo, useYo } from '@/lib/usar';

import {
  aAsignaciones,
  EditorAsignaciones,
  type FilaAsignacion,
  useOpcionesAsignacion,
} from './asignaciones';
import { Cabecera, camposInvalidos, EstadoConsulta } from './comun';

export const varianteEstado = (e: EstadoUsuario) =>
  e === 'activo' ? 'exito' : e === 'bloqueado' ? 'advertencia' : 'neutra';

/** Rol y sede como una sola insignia: "Recepción | Rosarito". */
export function InsigniasRoles({ roles }: { roles: UsuarioAdmin['roles'] }) {
  const { t } = useTranslation();
  if (roles.length === 0)
    return <span className="text-secundario">{t('admin.usuarios.sinRoles')}</span>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {roles.map((r) => (
        <Insignia
          key={`${r.rolId}-${r.sedeId ?? 'todas'}`}
          variante="acento"
          className="whitespace-normal"
        >
          <span>{r.nombre}</span>
          <span className="border-l border-acento/30 pl-1.5 text-secundario">
            {r.sedeId === null ? t('admin.comun.todasLasSedes') : (r.sedeCodigo ?? '')}
          </span>
        </Insignia>
      ))}
    </div>
  );
}

/** Contraseña temporal: se muestra una sola vez y el diálogo no se cierra por accidente. */
export function ContrasenaTemporal({
  resultado,
  alCerrar,
}: {
  resultado: UsuarioConContrasenaTemporal;
  alCerrar: () => void;
}) {
  const { t } = useTranslation();
  const { copiado, copiar } = useCopiar();
  const { usuario, contrasenaTemporal } = resultado;
  return (
    <div className="space-y-4">
      <Aviso variante="advertencia" titulo={t('admin.temporal.avisoTitulo')}>
        {t('admin.temporal.aviso')}
      </Aviso>
      <p className="text-sm text-secundario">
        {t('admin.temporal.para', {
          nombre: `${usuario.nombre} ${usuario.apellidos}`,
          correo: usuario.email,
        })}
      </p>
      <div className="flex items-center gap-2 rounded-panel border border-borde bg-superficie p-3">
        <code
          aria-label={t('admin.temporal.etiqueta')}
          className="num flex-1 font-mono text-xl break-all select-all"
        >
          {contrasenaTemporal}
        </code>
        <Boton
          variante="secundario"
          onClick={() => {
            void copiar(contrasenaTemporal);
          }}
        >
          {copiado ? <Check /> : <Copy />}
          {copiado ? t('comun.copiado') : t('comun.copiar')}
        </Boton>
      </div>
      <p className="text-sm text-secundario">{t('admin.temporal.entrega')}</p>
      <AccionesDialogo>
        <Boton onClick={alCerrar}>{t('admin.temporal.yaEntregue')}</Boton>
      </AccionesDialogo>
    </div>
  );
}

export function DialogoAlta({ abierto, alCerrar }: { abierto: boolean; alCerrar: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { roles, sedes } = useOpcionesAsignacion();
  const [nombre, setNombre] = useState('');
  const [apellidos, setApellidos] = useState('');
  const [email, setEmail] = useState('');
  const [idioma, setIdioma] = useState<(typeof IDIOMAS)[number]>('es');
  const [filas, setFilas] = useState<FilaAsignacion[]>([{ rolId: '', sedeId: '' }]);
  const [invalidos, setInvalidos] = useState<Set<string>>(new Set());
  const [creado, setCreado] = useState<UsuarioConContrasenaTemporal | null>(null);

  const crear = useMutation({
    mutationFn: (c: unknown) => adminApi.crearUsuario(c),
    onSuccess: async (r) => {
      setCreado(r);
      await qc.invalidateQueries({ queryKey: ['admin', 'usuarios'] });
    },
  });

  const cerrar = () => {
    setNombre('');
    setApellidos('');
    setEmail('');
    setFilas([{ rolId: '', sedeId: '' }]);
    setInvalidos(new Set());
    setCreado(null);
    crear.reset();
    alCerrar();
  };

  const enviar = (e: SubmitEvent) => {
    e.preventDefault();
    const datos = { nombre, apellidos, email, idioma, roles: aAsignaciones(filas) };
    const malos = camposInvalidos(esquemaCrearUsuario, datos);
    setInvalidos(malos);
    if (malos.size === 0) crear.mutate(datos);
  };
  const msg = (campo: string) =>
    invalidos.has(campo) ? t('admin.comun.campoInvalido') : undefined;

  return (
    <Dialogo
      abierto={abierto}
      alCambiar={(a) => {
        if (!a) cerrar();
      }}
      titulo={creado ? t('admin.temporal.titulo') : t('admin.usuarios.nuevo')}
      bloqueado={creado !== null}
      ancho="max-w-2xl"
    >
      {creado ? (
        <ContrasenaTemporal resultado={creado} alCerrar={cerrar} />
      ) : (
        <form onSubmit={enviar} noValidate className="space-y-4">
          {crear.isError && <AvisoError error={crear.error} />}
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo
              etiqueta={t('admin.usuarios.nombre')}
              value={nombre}
              error={msg('nombre')}
              onChange={(e) => {
                setNombre(e.target.value);
              }}
            />
            <Campo
              etiqueta={t('admin.usuarios.apellidos')}
              value={apellidos}
              error={msg('apellidos')}
              onChange={(e) => {
                setApellidos(e.target.value);
              }}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo
              etiqueta={t('admin.usuarios.correo')}
              type="email"
              autoComplete="off"
              value={email}
              error={msg('email')}
              onChange={(e) => {
                setEmail(e.target.value);
              }}
            />
            <CampoSelect
              etiqueta={t('admin.usuarios.idioma')}
              value={idioma}
              onChange={(e) => {
                setIdioma(e.target.value === 'en' ? 'en' : 'es');
              }}
            >
              {IDIOMAS.map((i) => (
                <option key={i} value={i}>
                  {t(`barra.idiomas.${i}`)}
                </option>
              ))}
            </CampoSelect>
          </div>
          {roles.isError ? (
            <AvisoError error={roles.error} />
          ) : (
            <EditorAsignaciones
              valor={filas}
              alCambiar={setFilas}
              roles={roles.data ?? []}
              sedes={sedes}
              error={msg('roles')}
            />
          )}
          <p className="text-xs text-secundario">{t('admin.usuarios.temporalNota')}</p>
          <AccionesDialogo>
            <Boton type="button" variante="secundario" onClick={cerrar}>
              {t('admin.comun.cancelar')}
            </Boton>
            <Boton type="submit" cargando={crear.isPending}>
              {t('admin.usuarios.crear')}
            </Boton>
          </AccionesDialogo>
        </form>
      )}
    </Dialogo>
  );
}

export function PaginaUsuarios() {
  const { t, i18n } = useTranslation();
  useTitulo(t('admin.nav.usuarios'));
  const { permisos } = useYo();
  const navigate = useNavigate();
  const [busqueda, setBusqueda] = useState('');
  const [estado, setEstado] = useState<'' | EstadoUsuario>('');
  const [alta, setAlta] = useState(false);
  const q = useDebounce(busqueda.trim());

  const lista = useInfiniteQuery({
    queryKey: ['admin', 'usuarios', { q, estado }],
    queryFn: ({ pageParam }) => adminApi.usuarios({ q, estado, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.siguienteCursor ?? undefined,
  });
  const filas = lista.data?.pages.flatMap((p) => p.datos) ?? [];
  const hayFiltro = q !== '' || estado !== '';

  return (
    <section aria-label={t('admin.nav.usuarios')}>
      <Cabecera
        titulo={t('admin.nav.usuarios')}
        descripcion={t('admin.usuarios.descripcion')}
        accion={
          puede(permisos, 'identidad.usuario.crear') && (
            <Boton
              onClick={() => {
                setAlta(true);
              }}
            >
              <Plus />
              {t('admin.usuarios.nuevo')}
            </Boton>
          )
        }
      />
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative min-w-56 flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secundario"
            aria-hidden
          />
          <input
            type="search"
            aria-label={t('admin.usuarios.buscar')}
            placeholder={t('admin.usuarios.buscar')}
            className={`${claseInput} pl-9`}
            value={busqueda}
            onChange={(e) => {
              setBusqueda(e.target.value);
            }}
          />
        </div>
        <div className="w-full sm:w-56">
          <CampoSelect
            etiqueta={t('admin.comun.estado')}
            etiquetaOculta
            value={estado}
            onChange={(e) => {
              setEstado(ESTADOS_USUARIO.find((x) => x === e.target.value) ?? '');
            }}
          >
            <option value="">{t('admin.usuarios.todosLosEstados')}</option>
            {ESTADOS_USUARIO.map((e) => (
              <option key={e} value={e}>
                {t(`admin.usuarios.estados.${e}`)}
              </option>
            ))}
          </CampoSelect>
        </div>
      </div>

      <EstadoConsulta
        consulta={lista}
        vacio={filas.length === 0}
        textoVacio={hayFiltro ? t('admin.usuarios.sinResultados') : t('admin.usuarios.vacio')}
      >
        <Tabla>
          <TablaCabecera>
            <tr>
              <Th>{t('admin.usuarios.usuario')}</Th>
              <Th>{t('admin.usuarios.roles')}</Th>
              <Th className="hidden md:table-cell">{t('admin.comun.estado')}</Th>
              <Th className="hidden md:table-cell">{t('admin.usuarios.dosFactor')}</Th>
              <Th className="hidden md:table-cell">{t('admin.usuarios.ultimoAcceso')}</Th>
            </tr>
          </TablaCabecera>
          <TablaCuerpo>
            {filas.map((u) => (
              <Fila key={u.id} className="hover:bg-acento-suave/50">
                <Td>
                  <button
                    type="button"
                    className="text-left font-medium text-acento-texto underline-offset-4 hover:underline"
                    onClick={() => {
                      void navigate({
                        to: '/administracion/usuarios/$usuarioId',
                        params: { usuarioId: u.id },
                      });
                    }}
                  >
                    {u.nombre} {u.apellidos}
                  </button>
                  <p className="text-xs break-all text-secundario">{u.email}</p>
                  <Insignia variante={varianteEstado(u.estado)} className="mt-1.5 md:hidden">
                    {t(`admin.usuarios.estados.${u.estado}`)}
                  </Insignia>
                </Td>
                <Td>
                  <InsigniasRoles roles={u.roles} />
                </Td>
                <Td className="hidden md:table-cell">
                  <Insignia variante={varianteEstado(u.estado)}>
                    {t(`admin.usuarios.estados.${u.estado}`)}
                  </Insignia>
                </Td>
                <Td className="hidden md:table-cell">
                  <Insignia variante={u.totpActivo ? 'exito' : 'neutra'}>
                    {u.totpActivo
                      ? t('admin.usuarios.dosFactorActivo')
                      : t('admin.usuarios.dosFactorPendiente')}
                  </Insignia>
                </Td>
                <Td className="hidden whitespace-nowrap text-secundario md:table-cell">
                  {u.ultimoAccesoEn
                    ? fechaHora(u.ultimoAccesoEn, i18n.language)
                    : t('admin.usuarios.nunca')}
                </Td>
              </Fila>
            ))}
          </TablaCuerpo>
        </Tabla>
        {lista.hasNextPage && (
          <div className="mt-4 flex justify-center">
            <Boton
              variante="secundario"
              cargando={lista.isFetchingNextPage}
              onClick={() => {
                void lista.fetchNextPage();
              }}
            >
              {t('admin.comun.cargarMas')}
            </Boton>
          </div>
        )}
      </EstadoConsulta>
      <DialogoAlta
        abierto={alta}
        alCerrar={() => {
          setAlta(false);
        }}
      />
    </section>
  );
}

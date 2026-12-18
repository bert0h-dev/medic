import {
  esquemaEditarUsuario,
  esquemaAsignarRoles,
  IDIOMAS,
  type UsuarioAdmin,
  type UsuarioConContrasenaTemporal,
} from '@medic/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ChevronLeft, KeyRound, Lock, LockOpen, ShieldOff } from 'lucide-react';
import { useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { Aviso } from '@/componentes/ui/aviso';
import { Boton } from '@/componentes/ui/boton';
import { Campo } from '@/componentes/ui/campo';
import { Dialogo } from '@/componentes/ui/dialogo';
import { Insignia } from '@/componentes/ui/insignia';
import { CampoSelect } from '@/componentes/ui/select';
import { AvisoError } from '@/funcionalidades/auth/aviso-error';
import { adminApi } from '@/lib/admin';
import { puede } from '@/lib/admin-secciones';
import { consultaYo } from '@/lib/sesion';
import { useTitulo, useYo } from '@/lib/usar';

import {
  aAsignaciones,
  desdeAsignaciones,
  EditorAsignaciones,
  type FilaAsignacion,
  useOpcionesAsignacion,
} from './asignaciones';
import { camposInvalidos, DialogoConfirmar, EstadoConsulta } from './comun';
import { ContrasenaTemporal, InsigniasRoles, varianteEstado } from './usuarios';

export function PaginaUsuarioDetalle({ id }: { id: string }) {
  const { t } = useTranslation();
  const consulta = useQuery({
    queryKey: ['admin', 'usuario', id],
    queryFn: () => adminApi.usuario(id),
  });
  useTitulo(
    consulta.data ? `${consulta.data.nombre} ${consulta.data.apellidos}` : t('admin.nav.usuarios'),
  );
  return (
    <section>
      <Link
        to="/administracion/usuarios"
        className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-acento-texto underline-offset-4 hover:underline"
      >
        <ChevronLeft className="size-4" aria-hidden />
        {t('admin.usuarios.volver')}
      </Link>
      <EstadoConsulta consulta={consulta} vacio={false} textoVacio="">
        {consulta.data && <Detalle usuario={consulta.data} />}
      </EstadoConsulta>
    </section>
  );
}

function Detalle({ usuario }: { usuario: UsuarioAdmin }) {
  const { t } = useTranslation();
  const yo = useYo();
  const propio = yo.usuario.id === usuario.id;
  const puedeEditar = puede(yo.permisos, 'identidad.usuario.editar');
  const puedeBloquear = puede(yo.permisos, 'identidad.usuario.bloquear');
  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center gap-3">
        <h2 className="text-3xl font-semibold">
          {usuario.nombre} {usuario.apellidos}
        </h2>
        <Insignia variante={varianteEstado(usuario.estado)}>
          {t(`admin.usuarios.estados.${usuario.estado}`)}
        </Insignia>
        {propio && <Insignia variante="acento">{t('admin.usuarios.esUsted')}</Insignia>}
        <p className="basis-full text-secundario">{usuario.email}</p>
      </header>
      {propio && <Aviso>{t('admin.usuarios.propioAviso')}</Aviso>}
      <Datos usuario={usuario} deshabilitado={!puedeEditar} />
      <Roles
        key={JSON.stringify(usuario.roles)}
        usuario={usuario}
        deshabilitado={!puedeEditar || propio}
      />
      {(puedeEditar || puedeBloquear) && (
        <Acciones
          usuario={usuario}
          propio={propio}
          puedeEditar={puedeEditar}
          puedeBloquear={puedeBloquear}
        />
      )}
    </div>
  );
}

const Panel = ({ titulo, children }: { titulo: string; children: React.ReactNode }) => (
  <section className="rounded-panel border border-borde bg-superficie p-5">
    <h3 className="mb-4 text-xl font-semibold">{titulo}</h3>
    {children}
  </section>
);

function useActualizarUsuario(id: string) {
  const qc = useQueryClient();
  return async () => {
    await qc.invalidateQueries({ queryKey: ['admin', 'usuarios'] });
    await qc.invalidateQueries({ queryKey: ['admin', 'usuario', id] });
  };
}

function Datos({ usuario, deshabilitado }: { usuario: UsuarioAdmin; deshabilitado: boolean }) {
  const { t } = useTranslation();
  const actualizar = useActualizarUsuario(usuario.id);
  const [nombre, setNombre] = useState(usuario.nombre);
  const [apellidos, setApellidos] = useState(usuario.apellidos);
  const [idioma, setIdioma] = useState<(typeof IDIOMAS)[number]>(usuario.idioma);
  const [invalidos, setInvalidos] = useState<Set<string>>(new Set());
  const guardar = useMutation({
    mutationFn: (c: unknown) => adminApi.editarUsuario(usuario.id, c),
    onSuccess: actualizar,
  });
  const enviar = (e: SubmitEvent) => {
    e.preventDefault();
    const datos = { nombre, apellidos, idioma };
    const malos = camposInvalidos(esquemaEditarUsuario, datos);
    setInvalidos(malos);
    if (malos.size === 0) guardar.mutate(datos);
  };
  const msg = (c: string) => (invalidos.has(c) ? t('admin.comun.campoInvalido') : undefined);
  return (
    <Panel titulo={t('admin.usuarios.datos')}>
      <form onSubmit={enviar} noValidate className="space-y-4">
        {guardar.isError && <AvisoError error={guardar.error} />}
        {guardar.isSuccess && <Aviso variante="exito">{t('admin.comun.guardado')}</Aviso>}
        <fieldset disabled={deshabilitado} className="grid gap-4 sm:grid-cols-3">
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
        </fieldset>
        {!deshabilitado && (
          <Boton type="submit" cargando={guardar.isPending}>
            {t('admin.comun.guardar')}
          </Boton>
        )}
      </form>
    </Panel>
  );
}

function Roles({ usuario, deshabilitado }: { usuario: UsuarioAdmin; deshabilitado: boolean }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const yo = useYo();
  const actualizar = useActualizarUsuario(usuario.id);
  const { roles, sedes } = useOpcionesAsignacion();
  const [filas, setFilas] = useState<FilaAsignacion[]>(() => desdeAsignaciones(usuario.roles));
  const [invalido, setInvalido] = useState(false);
  const guardar = useMutation({
    mutationFn: () => adminApi.asignarRoles(usuario.id, aAsignaciones(filas)),
    onSuccess: async () => {
      await actualizar();
      if (usuario.id === yo.usuario.id)
        await qc.invalidateQueries({ queryKey: consultaYo.queryKey });
    },
  });
  const enviar = (e: SubmitEvent) => {
    e.preventDefault();
    const malo = camposInvalidos(esquemaAsignarRoles, { roles: aAsignaciones(filas) }).size > 0;
    setInvalido(malo);
    if (!malo) guardar.mutate();
  };
  return (
    <Panel titulo={t('admin.usuarios.roles')}>
      {deshabilitado ? (
        <InsigniasRoles roles={usuario.roles} />
      ) : (
        <form onSubmit={enviar} noValidate className="space-y-4">
          {guardar.isError && <AvisoError error={guardar.error} />}
          {guardar.isSuccess && <Aviso variante="exito">{t('admin.comun.guardado')}</Aviso>}
          {roles.isError ? (
            <AvisoError error={roles.error} />
          ) : (
            <EditorAsignaciones
              valor={filas}
              alCambiar={setFilas}
              roles={roles.data ?? []}
              sedes={sedes}
              error={invalido ? t('admin.comun.campoInvalido') : undefined}
            />
          )}
          <p className="text-xs text-secundario">{t('admin.usuarios.rolesNota')}</p>
          <Boton type="submit" cargando={guardar.isPending}>
            {t('admin.usuarios.guardarRoles')}
          </Boton>
        </form>
      )}
    </Panel>
  );
}

function Acciones({
  usuario,
  propio,
  puedeEditar,
  puedeBloquear,
}: {
  usuario: UsuarioAdmin;
  propio: boolean;
  puedeEditar: boolean;
  puedeBloquear: boolean;
}) {
  const { t } = useTranslation();
  const actualizar = useActualizarUsuario(usuario.id);
  const [confirmar, setConfirmar] = useState<
    'bloquear' | 'desbloquear' | 'contrasena' | '2fa' | null
  >(null);
  const [temporal, setTemporal] = useState<UsuarioConContrasenaTemporal | null>(null);
  const cerrar = () => {
    setConfirmar(null);
  };
  const estado = useMutation({
    mutationFn: (accion: 'bloquear' | 'desbloquear' | 'restablecer-2fa') =>
      adminApi.accionUsuario(usuario.id, accion),
    onSuccess: async () => {
      await actualizar();
      cerrar();
    },
  });
  const contrasena = useMutation({
    mutationFn: () => adminApi.restablecerContrasena(usuario.id),
    onSuccess: async (r) => {
      await actualizar();
      cerrar();
      setTemporal(r);
    },
  });
  const bloqueado = usuario.estado === 'bloqueado';
  const accion = (a: 'bloquear' | 'desbloquear' | 'restablecer-2fa') => ({
    mutate: () => {
      estado.mutate(a);
    },
    reset: estado.reset,
    isPending: estado.isPending,
    error: estado.error,
  });

  return (
    <Panel titulo={t('admin.usuarios.acciones')}>
      {propio && (
        <p className="mb-4 text-sm text-secundario">{t('admin.usuarios.accionesPropio')}</p>
      )}
      <div className="flex flex-wrap gap-3">
        {puedeBloquear && usuario.estado !== 'baja' && (
          <Boton
            variante="secundario"
            disabled={propio}
            onClick={() => {
              setConfirmar(bloqueado ? 'desbloquear' : 'bloquear');
            }}
          >
            {bloqueado ? <LockOpen /> : <Lock />}
            {bloqueado ? t('admin.usuarios.desbloquear') : t('admin.usuarios.bloquear')}
          </Boton>
        )}
        {puedeEditar && (
          <>
            <Boton
              variante="secundario"
              disabled={propio}
              onClick={() => {
                setConfirmar('contrasena');
              }}
            >
              <KeyRound />
              {t('admin.usuarios.restablecerContrasena')}
            </Boton>
            <Boton
              variante="secundario"
              disabled={propio}
              onClick={() => {
                setConfirmar('2fa');
              }}
            >
              <ShieldOff />
              {t('admin.usuarios.restablecer2fa')}
            </Boton>
          </>
        )}
      </div>

      <DialogoConfirmar
        abierto={confirmar === 'bloquear'}
        alCambiar={(a) => {
          if (!a) cerrar();
        }}
        titulo={t('admin.usuarios.bloquearTitulo')}
        texto={t('admin.usuarios.bloquearTexto', { nombre: usuario.nombre })}
        boton={t('admin.usuarios.bloquear')}
        peligro
        mutacion={accion('bloquear')}
      />
      <DialogoConfirmar
        abierto={confirmar === 'desbloquear'}
        alCambiar={(a) => {
          if (!a) cerrar();
        }}
        titulo={t('admin.usuarios.desbloquearTitulo')}
        texto={t('admin.usuarios.desbloquearTexto', { nombre: usuario.nombre })}
        boton={t('admin.usuarios.desbloquear')}
        mutacion={accion('desbloquear')}
      />
      <DialogoConfirmar
        abierto={confirmar === '2fa'}
        alCambiar={(a) => {
          if (!a) cerrar();
        }}
        titulo={t('admin.usuarios.restablecer2faTitulo')}
        texto={t('admin.usuarios.restablecer2faTexto', { nombre: usuario.nombre })}
        boton={t('admin.usuarios.restablecer2fa')}
        peligro
        mutacion={accion('restablecer-2fa')}
      />
      <DialogoConfirmar
        abierto={confirmar === 'contrasena'}
        alCambiar={(a) => {
          if (!a) cerrar();
        }}
        titulo={t('admin.usuarios.restablecerContrasenaTitulo')}
        texto={t('admin.usuarios.restablecerContrasenaTexto', { nombre: usuario.nombre })}
        boton={t('admin.usuarios.restablecerContrasena')}
        peligro
        mutacion={contrasena}
      />
      <Dialogo
        abierto={temporal !== null}
        alCambiar={() => undefined}
        titulo={t('admin.temporal.titulo')}
        bloqueado
      >
        {temporal && (
          <ContrasenaTemporal
            resultado={temporal}
            alCerrar={() => {
              setTemporal(null);
            }}
          />
        )}
      </Dialogo>
    </Panel>
  );
}

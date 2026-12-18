import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { PantallaCentrada } from '@/componentes/pantalla-auth';
import { Aviso } from '@/componentes/ui/aviso';
import { Boton } from '@/componentes/ui/boton';
import { Campo } from '@/componentes/ui/campo';
import { AccionesDialogo, Dialogo } from '@/componentes/ui/dialogo';
import { cambiarContrasena, salir, type PasoPendiente } from '@/lib/sesion';
import { useTitulo } from '@/lib/usar';

import { AvisoError } from './aviso-error';

export const LONGITUD_MINIMA = 12;

/** Formulario común del cambio obligatorio (login) y del voluntario (menú de usuario). */
export function FormularioContrasena({
  etiquetaActual,
  alExito,
  alCancelar,
}: {
  etiquetaActual: string;
  alExito: (paso: PasoPendiente | null) => void | Promise<void>;
  alCancelar?: () => void;
}) {
  const { t } = useTranslation();
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [errorLocal, setErrorLocal] = useState<string | null>(null);
  const cambiar = useMutation({
    mutationFn: () => cambiarContrasena(actual, nueva),
    onSuccess: (r) => alExito(r.pasoPendiente),
  });
  const enviar = (e: SubmitEvent) => {
    e.preventDefault();
    if (nueva.length < LONGITUD_MINIMA)
      setErrorLocal(t('contrasena.errorLongitud', { minimo: LONGITUD_MINIMA }));
    else if (nueva !== confirmacion) setErrorLocal(t('contrasena.errorConfirmacion'));
    else {
      setErrorLocal(null);
      cambiar.mutate();
    }
  };
  return (
    <form onSubmit={enviar} className="space-y-5">
      {errorLocal && <Aviso variante="peligro">{errorLocal}</Aviso>}
      {cambiar.isError && <AvisoError error={cambiar.error} />}
      <Campo
        etiqueta={etiquetaActual}
        type="password"
        name="actual"
        autoComplete="current-password"
        required
        autoFocus
        value={actual}
        onChange={(e) => {
          setActual(e.target.value);
        }}
      />
      <Campo
        etiqueta={t('contrasena.nueva')}
        type="password"
        name="nueva"
        autoComplete="new-password"
        required
        value={nueva}
        onChange={(e) => {
          setNueva(e.target.value);
        }}
        ayuda={t('contrasena.politica', { minimo: LONGITUD_MINIMA })}
      />
      <Campo
        etiqueta={t('contrasena.confirmacion')}
        type="password"
        name="confirmacion"
        autoComplete="new-password"
        required
        value={confirmacion}
        onChange={(e) => {
          setConfirmacion(e.target.value);
        }}
      />
      <AccionesDialogo>
        {alCancelar && (
          <Boton type="button" variante="secundario" onClick={alCancelar}>
            {t('admin.comun.cancelar')}
          </Boton>
        )}
        <Boton
          type="submit"
          cargando={cambiar.isPending}
          className={alCancelar ? '' : 'w-full'}
          tamano={alCancelar ? 'md' : 'lg'}
        >
          {t('contrasena.boton')}
        </Boton>
      </AccionesDialogo>
    </form>
  );
}

/** Paso del login cuando la contraseña es temporal. */
export function PaginaContrasena() {
  const { t } = useTranslation();
  useTitulo(t('titulos.contrasena'));
  const navigate = useNavigate();
  const qc = useQueryClient();
  const salirDeLaCuenta = useMutation({
    mutationFn: salir,
    onSettled: async () => {
      qc.clear();
      await navigate({ to: '/entrar' });
    },
  });
  return (
    <PantallaCentrada>
      <h1 className="text-3xl font-semibold">{t('contrasena.titulo')}</h1>
      <p className="mt-1.5 text-secundario">{t('contrasena.texto')}</p>
      <div className="mt-8">
        <FormularioContrasena
          etiquetaActual={t('contrasena.temporal')}
          alExito={async (paso) => {
            qc.removeQueries({ queryKey: ['2fa-configurar'] });
            if (paso === 'configurar_2fa')
              await navigate({ to: '/entrar/2fa', search: { paso: 'configurar' } });
            else if (paso === 'verificar_2fa')
              await navigate({ to: '/entrar/2fa', search: { paso: 'verificar' } });
            else {
              await qc.invalidateQueries({ queryKey: ['yo'] });
              await navigate({ to: '/' });
            }
          }}
        />
      </div>
      <button
        type="button"
        onClick={() => {
          salirDeLaCuenta.mutate();
        }}
        className="mt-6 text-sm font-medium text-acento-texto underline-offset-4 hover:underline"
      >
        {t('dosFactor.otraCuenta')}
      </button>
    </PantallaCentrada>
  );
}

/** Cambio voluntario de contraseña desde el menú de usuario (sesión completa). */
export function DialogoCambiarContrasena({
  abierto,
  alCerrar,
}: {
  abierto: boolean;
  alCerrar: () => void;
}) {
  const { t } = useTranslation();
  const [hecho, setHecho] = useState(false);
  const cerrar = () => {
    setHecho(false);
    alCerrar();
  };
  return (
    <Dialogo
      abierto={abierto}
      alCambiar={(a) => {
        if (!a) cerrar();
      }}
      titulo={t('contrasena.cambiar')}
    >
      {hecho ? (
        <div className="space-y-4">
          <Aviso variante="exito">{t('contrasena.exito')}</Aviso>
          <AccionesDialogo>
            <Boton onClick={cerrar}>{t('admin.comun.cerrar')}</Boton>
          </AccionesDialogo>
        </div>
      ) : (
        <FormularioContrasena
          etiquetaActual={t('contrasena.actual')}
          alExito={() => {
            setHecho(true);
          }}
          alCancelar={cerrar}
        />
      )}
    </Dialogo>
  );
}

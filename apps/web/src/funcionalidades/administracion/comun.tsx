import { type ReactNode, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { AvisoError } from '@/funcionalidades/auth/aviso-error';
import { AccionesDialogo, Dialogo } from '@/componentes/ui/dialogo';
import { Boton } from '@/componentes/ui/boton';

/** Encabezado de una sección: título, descripción y la acción principal a la derecha. */
export function Cabecera({
  titulo,
  descripcion,
  accion,
}: {
  titulo: string;
  descripcion?: string;
  accion?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-xl font-semibold">{titulo}</h2>
        {descripcion && <p className="mt-1 text-sm text-secundario">{descripcion}</p>}
      </div>
      {accion}
    </div>
  );
}

/** Carga, error y estado vacío (con dirección) de una consulta. */
export function EstadoConsulta({
  consulta,
  vacio,
  textoVacio,
  children,
}: {
  consulta: { isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown };
  vacio: boolean;
  textoVacio: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  if (consulta.isPending)
    return (
      <p role="status" className="py-10 text-center text-secundario">
        {t('comun.cargando')}
      </p>
    );
  if (consulta.isError)
    return (
      <div className="space-y-3">
        <AvisoError error={consulta.error} />
        <Boton
          variante="secundario"
          onClick={() => {
            void consulta.refetch();
          }}
        >
          {t('comun.reintentar')}
        </Boton>
      </div>
    );
  if (vacio)
    return (
      <p className="rounded-panel border border-dashed border-borde px-4 py-10 text-center text-secundario">
        {textoVacio}
      </p>
    );
  return <>{children}</>;
}

/** Campos (primer segmento de la ruta) que el esquema compartido rechaza; vacío = válido. */
export function camposInvalidos(
  esquema: {
    safeParse: (
      d: unknown,
    ) => { success: true } | { success: false; error: { issues: { path: PropertyKey[] }[] } };
  },
  datos: unknown,
): Set<string> {
  const r = esquema.safeParse(datos);
  return r.success ? new Set() : new Set(r.error.issues.map((i) => String(i.path[0] ?? '')));
}

interface Mutacion {
  mutate: (v: undefined) => void;
  reset: () => void;
  isPending: boolean;
  error: unknown;
}

/** Confirmación de una acción con su efecto explicado; muestra el error de la API sin cerrarse. */
export function DialogoConfirmar({
  abierto,
  alCambiar,
  titulo,
  texto,
  boton,
  peligro = false,
  mutacion,
}: {
  abierto: boolean;
  alCambiar: (abierto: boolean) => void;
  titulo: string;
  texto: string;
  boton: string;
  peligro?: boolean;
  mutacion: Mutacion;
}) {
  const { t } = useTranslation();
  const cambiar = (a: boolean) => {
    if (!a) mutacion.reset();
    alCambiar(a);
  };
  return (
    <Dialogo abierto={abierto} alCambiar={cambiar} titulo={titulo}>
      <p className="text-secundario">{texto}</p>
      {mutacion.error != null && (
        <div className="mt-4">
          <AvisoError error={mutacion.error} />
        </div>
      )}
      <AccionesDialogo>
        <Boton
          variante="secundario"
          onClick={() => {
            cambiar(false);
          }}
        >
          {t('admin.comun.cancelar')}
        </Boton>
        <Boton
          variante={peligro ? 'peligro' : 'primario'}
          cargando={mutacion.isPending}
          onClick={() => {
            mutacion.mutate(undefined);
          }}
        >
          {boton}
        </Boton>
      </AccionesDialogo>
    </Dialogo>
  );
}

/** Formulario de diálogo genérico: título, cuerpo y botones guardar/cancelar con el error de la API. */
export function DialogoFormulario({
  abierto,
  alCerrar,
  titulo,
  alEnviar,
  error,
  pendiente,
  children,
}: {
  abierto: boolean;
  alCerrar: () => void;
  titulo: string;
  alEnviar: () => void;
  error: unknown;
  pendiente: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Dialogo
      abierto={abierto}
      alCambiar={(a) => {
        if (!a) alCerrar();
      }}
      titulo={titulo}
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e: SubmitEvent) => {
          e.preventDefault();
          alEnviar();
        }}
      >
        {error != null && <AvisoError error={error} />}
        {children}
        <AccionesDialogo>
          <Boton type="button" variante="secundario" onClick={alCerrar}>
            {t('admin.comun.cancelar')}
          </Boton>
          <Boton type="submit" cargando={pendiente}>
            {t('admin.comun.guardar')}
          </Boton>
        </AccionesDialogo>
      </form>
    </Dialogo>
  );
}

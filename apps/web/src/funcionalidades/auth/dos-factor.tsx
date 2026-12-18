import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Navigate, useNavigate } from '@tanstack/react-router';
import { Check, Copy, Download } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState, type SubmitEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { PantallaCentrada } from '@/componentes/pantalla-auth';
import { Aviso } from '@/componentes/ui/aviso';
import { Boton } from '@/componentes/ui/boton';
import { Campo } from '@/componentes/ui/campo';
import { ErrorApi } from '@/lib/api';
import { configurar2fa, salir, verificar2fa } from '@/lib/sesion';
import { useCopiar, useTitulo } from '@/lib/usar';

import { AvisoError } from './aviso-error';

/** Extrae el secreto base32 de la URI otpauth:// y lo agrupa de 4 en 4. */
export const claveDeUri = (uri: string) => {
  const secreto = new URL(uri).searchParams.get('secret') ?? '';
  return secreto.replace(/(.{4})/g, '$1 ').trim();
};

export function PaginaDosFactor({ paso }: { paso: 'configurar' | 'verificar' | undefined }) {
  const { t } = useTranslation();
  useTitulo(t('titulos.dosFactor'));
  // Sin indicación (p. ej. se llegó por el guard) se intenta configurar: si ya está activo la API responde 409
  const config = useQuery({
    queryKey: ['2fa-configurar'],
    queryFn: configurar2fa,
    enabled: paso !== 'verificar',
    staleTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const [codigos, setCodigos] = useState<string[] | null>(null);

  if (codigos) return <Recuperacion codigos={codigos} />;
  // contraseña temporal sin cambiar: el 2FA aún no se puede tocar
  if (config.error instanceof ErrorApi && config.error.codigo === 'CAMBIO_CONTRASENA_REQUERIDO')
    return <Navigate to="/entrar/contrasena" />;
  if (
    paso === 'verificar' ||
    (config.isError && config.error instanceof ErrorApi && config.error.status === 409)
  )
    return <Verificar />;
  if (config.isError)
    return (
      <PantallaCentrada>
        <AvisoError error={config.error} />
      </PantallaCentrada>
    );
  if (!config.data)
    return (
      <PantallaCentrada>
        <p role="status" className="text-secundario">
          {t('comun.cargando')}
        </p>
      </PantallaCentrada>
    );
  return <Configurar uri={config.data.uri} alActivar={setCodigos} />;
}

function useSesionLista() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  return async () => {
    qc.removeQueries({ queryKey: ['2fa-configurar'] });
    await qc.invalidateQueries({ queryKey: ['yo'] });
    await navigate({ to: '/' });
  };
}

function CampoCodigo({
  valor,
  alCambiar,
  recuperacion = false,
}: {
  valor: string;
  alCambiar: (v: string) => void;
  recuperacion?: boolean;
}) {
  const { t } = useTranslation();
  return recuperacion ? (
    <Campo
      etiqueta={t('dosFactor.codigoRecuperacion')}
      name="codigo"
      autoComplete="off"
      autoCapitalize="characters"
      spellCheck={false}
      required
      autoFocus
      className="num font-mono"
      value={valor}
      onChange={(e) => {
        alCambiar(e.target.value);
      }}
    />
  ) : (
    <Campo
      etiqueta={t('dosFactor.codigo')}
      name="codigo"
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9]{6}"
      maxLength={6}
      required
      autoFocus
      className="num text-xl tracking-[0.3em]"
      value={valor}
      onChange={(e) => {
        alCambiar(e.target.value.replace(/\D/g, ''));
      }}
    />
  );
}

function Configurar({ uri, alActivar }: { uri: string; alActivar: (c: string[]) => void }) {
  const { t } = useTranslation();
  const [codigo, setCodigo] = useState('');
  const [qr, setQr] = useState<string | null>(null);
  const [falloQr, setFalloQr] = useState(false);
  const [verClave, setVerClave] = useState(false);
  const { copiado, copiar } = useCopiar();
  const listo = useSesionLista();
  const clave = claveDeUri(uri);

  useEffect(() => {
    let vigente = true;
    QRCode.toString(uri, {
      type: 'svg',
      margin: 0,
      errorCorrectionLevel: 'M',
      // El QR siempre oscuro sobre blanco (en tema oscuro también) para que los lectores lo reconozcan
      color: { dark: '#1C1A24', light: '#FFFFFF' },
    })
      .then((svg) => {
        if (vigente) setQr(`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`);
      })
      .catch(() => {
        if (vigente) setFalloQr(true);
      });
    return () => {
      vigente = false;
    };
  }, [uri]);

  const activar = useMutation({
    mutationFn: () => verificar2fa(codigo),
    onSuccess: async (r) => {
      if (r.codigosRecuperacion?.length) alActivar(r.codigosRecuperacion);
      else await listo();
    },
  });
  const enviar = (e: SubmitEvent) => {
    e.preventDefault();
    activar.mutate();
  };

  return (
    <PantallaCentrada ancho="max-w-lg">
      <h1 className="text-3xl font-semibold">{t('dosFactor.configurar.titulo')}</h1>
      <p className="mt-1.5 text-secundario">{t('dosFactor.configurar.intro')}</p>

      <ol className="mt-8 space-y-8">
        <Paso n={1} titulo={t('dosFactor.configurar.paso1Titulo')}>
          <p className="text-secundario">{t('dosFactor.configurar.paso1Texto')}</p>
        </Paso>

        <Paso n={2} titulo={t('dosFactor.configurar.paso2Titulo')}>
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            <div className="size-40 shrink-0 rounded-panel border border-borde bg-white p-3">
              {qr && <img src={qr} alt={t('dosFactor.configurar.qrAlt')} className="size-full" />}
              {falloQr && (
                <p className="text-xs text-peligro-texto">{t('dosFactor.configurar.errorQr')}</p>
              )}
            </div>
            <div className="min-w-0 space-y-3">
              <Boton
                variante="enlace"
                aria-expanded={verClave}
                onClick={() => {
                  setVerClave((v) => !v);
                }}
              >
                {t('dosFactor.configurar.sinEscanear')}
              </Boton>
              {verClave && (
                <div className="space-y-2">
                  <p className="text-xs text-secundario">{t('dosFactor.configurar.clave')}</p>
                  <p className="num rounded-control border border-borde bg-superficie px-3 py-2 font-mono text-sm select-all">
                    {clave.split(' ').map((g) => (
                      <span key={g} className="mr-2.5 inline-block last:mr-0">
                        {g}
                      </span>
                    ))}
                  </p>
                  <Boton
                    variante="secundario"
                    onClick={() => {
                      void copiar(clave.replaceAll(' ', ''));
                    }}
                  >
                    {copiado ? <Check /> : <Copy />}
                    {copiado ? t('comun.copiado') : t('comun.copiar')}
                  </Boton>
                </div>
              )}
            </div>
          </div>
        </Paso>

        <Paso n={3} titulo={t('dosFactor.configurar.paso3Titulo')}>
          <p className="mb-4 text-secundario">{t('dosFactor.configurar.paso3Texto')}</p>
          <form onSubmit={enviar} className="max-w-xs space-y-4">
            {activar.isError && <AvisoError error={activar.error} />}
            <CampoCodigo valor={codigo} alCambiar={setCodigo} />
            <Boton
              type="submit"
              className="w-full"
              cargando={activar.isPending}
              disabled={codigo.length !== 6}
            >
              {activar.isPending
                ? t('dosFactor.configurar.activando')
                : t('dosFactor.configurar.boton')}
            </Boton>
          </form>
        </Paso>
      </ol>
    </PantallaCentrada>
  );
}

function Paso({ n, titulo, children }: { n: number; titulo: string; children: ReactNode }) {
  return (
    <li className="flex gap-4">
      <span
        aria-hidden
        className="num flex size-7 shrink-0 items-center justify-center rounded-full bg-acento-suave text-sm font-semibold text-acento-texto"
      >
        {n}
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="mb-2 text-base font-semibold">{titulo}</h2>
        {children}
      </div>
    </li>
  );
}

function Verificar() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const listo = useSesionLista();
  const [recuperacion, setRecuperacion] = useState(false);
  const [codigo, setCodigo] = useState('');
  const verificar = useMutation({
    mutationFn: () => verificar2fa(codigo.trim()),
    onSuccess: listo,
    onError: async (e) => {
      if (e instanceof ErrorApi && e.codigo === 'CAMBIO_CONTRASENA_REQUERIDO')
        await navigate({ to: '/entrar/contrasena' });
    },
  });
  const otraCuenta = useMutation({
    mutationFn: salir,
    onSettled: () => navigate({ to: '/entrar' }),
  });
  const enviar = (e: SubmitEvent) => {
    e.preventDefault();
    verificar.mutate();
  };
  const listoParaEnviar = recuperacion ? codigo.trim().length >= 8 : codigo.length === 6;

  return (
    <PantallaCentrada>
      <h1 className="text-3xl font-semibold">{t('dosFactor.verificar.titulo')}</h1>
      <p className="mt-1.5 text-secundario">
        {recuperacion ? t('dosFactor.verificar.textoRecuperacion') : t('dosFactor.verificar.texto')}
      </p>
      <form onSubmit={enviar} className="mt-8 max-w-sm space-y-5">
        {verificar.isError && <AvisoError error={verificar.error} />}
        <CampoCodigo
          key={String(recuperacion)}
          valor={codigo}
          alCambiar={setCodigo}
          recuperacion={recuperacion}
        />
        <Boton
          type="submit"
          tamano="lg"
          className="w-full"
          cargando={verificar.isPending}
          disabled={!listoParaEnviar}
        >
          {verificar.isPending
            ? t('dosFactor.verificar.verificando')
            : t('dosFactor.verificar.boton')}
        </Boton>
      </form>
      <div className="mt-5 flex flex-col items-start gap-3">
        <Boton
          variante="enlace"
          onClick={() => {
            setRecuperacion((v) => !v);
            setCodigo('');
            verificar.reset();
          }}
        >
          {recuperacion
            ? t('dosFactor.verificar.usarApp')
            : t('dosFactor.verificar.usarRecuperacion')}
        </Boton>
        <Boton
          variante="enlace"
          className="text-secundario"
          onClick={() => {
            otraCuenta.mutate();
          }}
        >
          {t('dosFactor.otraCuenta')}
        </Boton>
      </div>
    </PantallaCentrada>
  );
}

function Recuperacion({ codigos }: { codigos: string[] }) {
  const { t } = useTranslation();
  const [guardados, setGuardados] = useState(false);
  const { copiado, copiar } = useCopiar();
  const listo = useSesionLista();
  const texto = codigos.join('\n');

  const descargar = () => {
    const blob = new Blob(
      [`${t('recuperacion.encabezadoArchivo', { cuenta: t('marca.nombre') })}\n\n${texto}\n`],
      {
        type: 'text/plain',
      },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = t('recuperacion.archivo');
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <PantallaCentrada ancho="max-w-lg">
      <h1 className="text-3xl font-semibold">{t('recuperacion.titulo')}</h1>
      <p className="mt-1.5 text-secundario">{t('recuperacion.texto')}</p>
      <Aviso variante="advertencia" titulo={t('recuperacion.avisoTitulo')} className="mt-6">
        {t('recuperacion.aviso')}
      </Aviso>
      <ul
        aria-label={t('recuperacion.titulo')}
        className="num mt-6 grid gap-x-6 gap-y-3 rounded-panel border border-borde bg-superficie p-5 font-mono text-sm sm:grid-cols-2"
      >
        {codigos.map((c) => (
          <li key={c} className="select-all">
            {c}
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <Boton
          variante="secundario"
          onClick={() => {
            void copiar(texto);
          }}
        >
          {copiado ? <Check /> : <Copy />}
          {copiado ? t('comun.copiado') : t('comun.copiar')}
        </Boton>
        <Boton variante="secundario" onClick={descargar}>
          <Download />
          {t('recuperacion.descargar')}
        </Boton>
      </div>
      <label className="mt-8 flex cursor-pointer items-center gap-3 text-sm font-medium">
        <input
          type="checkbox"
          checked={guardados}
          onChange={(e) => {
            setGuardados(e.target.checked);
          }}
          className="size-4 accent-acento"
        />
        {t('recuperacion.yaLosGuarde')}
      </label>
      <Boton
        className="mt-4"
        tamano="lg"
        disabled={!guardados}
        onClick={() => {
          void listo();
        }}
      >
        {t('comun.continuar')}
      </Boton>
    </PantallaCentrada>
  );
}

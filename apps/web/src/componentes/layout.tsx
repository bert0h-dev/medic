import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, Outlet, useNavigate } from '@tanstack/react-router';
import {
  ChevronDown,
  Globe,
  Home,
  KeyRound,
  LogOut,
  MapPin,
  Menu as IconoMenu,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { DialogoCambiarContrasena } from '@/funcionalidades/auth/contrasena';
import i18n from '@/lib/i18n';
import { modulosPermitidos } from '@/lib/modulos';
import { cambiarSede, consultaYo, salir } from '@/lib/sesion';
import { useYo } from '@/lib/usar';
import { cn } from '@/lib/utilidades';

import { Marca, SimboloMarca } from './marca';
import { SelectorTema } from './selector-tema';
import { Boton } from './ui/boton';
import {
  Menu,
  MenuContenido,
  MenuDisparador,
  MenuEtiqueta,
  MenuGrupoRadio,
  MenuItem,
  MenuItemRadio,
  MenuSeparador,
} from './ui/menu';

const CLAVE_MENU = 'medic.menu-colapsado';

function Navegacion({ colapsado, alNavegar }: { colapsado: boolean; alNavegar?: () => void }) {
  const { t } = useTranslation();
  const { permisos } = useYo();
  const claseItem =
    'flex h-10 items-center gap-3 rounded-control px-3 text-sm font-medium text-secundario transition-colors hover:bg-acento-suave hover:text-texto [&_svg]:size-[18px] [&_svg]:shrink-0';
  const activo = { className: 'bg-acento-suave !text-acento-texto' };
  const enlaces = [
    { to: '/' as const, icono: Home, nombre: t('modulos.inicio'), exacto: true },
    ...modulosPermitidos(permisos).map((m) => ({
      to: m.ruta,
      icono: m.icono,
      nombre: t(`modulos.${m.id}.nombre`),
      exacto: false,
    })),
  ];
  return (
    <nav aria-label={t('barra.navegacion')} className="flex flex-col gap-1">
      {enlaces.map(({ to, icono: Icono, nombre, exacto }) => (
        <Link
          key={to}
          to={to}
          activeOptions={{ exact: exacto }}
          activeProps={activo}
          className={cn(claseItem, colapsado && 'justify-center px-0')}
          title={colapsado ? nombre : undefined}
          aria-label={colapsado ? nombre : undefined}
          onClick={alNavegar}
        >
          <Icono aria-hidden />
          {!colapsado && <span className="truncate">{nombre}</span>}
        </Link>
      ))}
    </nav>
  );
}

function SelectorSede() {
  const { t } = useTranslation();
  const { sedes, sedeActiva } = useYo();
  const qc = useQueryClient();
  const cambiar = useMutation({
    mutationFn: cambiarSede,
    onSuccess: async (yo) => {
      qc.setQueryData(consultaYo.queryKey, yo);
      // los datos dependen de la sede: se vuelve a consultar todo lo demás
      await qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'yo' });
    },
  });
  return (
    <Menu>
      <MenuDisparador asChild>
        <Boton variante="secundario" aria-label={t('barra.sede')} className="max-w-56 gap-2 px-3">
          <MapPin className="text-acento-texto" aria-hidden />
          <span className="truncate">{sedeActiva?.nombre ?? t('barra.sinSede')}</span>
          <ChevronDown className="text-secundario" aria-hidden />
        </Boton>
      </MenuDisparador>
      <MenuContenido align="start">
        <MenuEtiqueta>{t('barra.sede')}</MenuEtiqueta>
        <MenuGrupoRadio
          value={sedeActiva?.id ?? ''}
          onValueChange={(id) => {
            if (id !== sedeActiva?.id) cambiar.mutate(id);
          }}
        >
          {sedes.map((s) => (
            <MenuItemRadio key={s.id} value={s.id}>
              <span className="flex-1">{s.nombre}</span>
              <span className="num text-xs text-secundario">{s.codigo}</span>
            </MenuItemRadio>
          ))}
        </MenuGrupoRadio>
      </MenuContenido>
    </Menu>
  );
}

function MenuUsuario() {
  const { t } = useTranslation();
  const { usuario } = useYo();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const cerrar = useMutation({
    mutationFn: salir,
    onSettled: async () => {
      await navigate({ to: '/entrar' });
      qc.clear(); // después de salir de las pantallas que leen la sesión
    },
  });
  const [cambiando, setCambiando] = useState(false);
  const iniciales = `${usuario.nombre.charAt(0)}${usuario.apellidos.charAt(0)}`.toUpperCase();
  return (
    <>
      <Menu>
        <MenuDisparador asChild>
          <button
            type="button"
            aria-label={t('barra.usuario')}
            className="flex size-9 items-center justify-center rounded-full bg-acento-suave text-sm font-semibold text-acento-texto transition-colors hover:bg-acento hover:text-sobre-acento"
          >
            {iniciales}
          </button>
        </MenuDisparador>
        <MenuContenido className="min-w-60">
          <div className="px-2.5 py-2">
            <p className="font-medium">
              {usuario.nombre} {usuario.apellidos}
            </p>
            <p className="truncate text-xs text-secundario">{usuario.email}</p>
          </div>
          <MenuSeparador />
          <MenuEtiqueta className="flex items-center gap-1.5">
            <Globe className="size-3.5" aria-hidden />
            {t('barra.idioma')}
          </MenuEtiqueta>
          <MenuGrupoRadio
            value={i18n.language}
            onValueChange={(l) => {
              void i18n.changeLanguage(l);
            }}
          >
            {(['es', 'en'] as const).map((l) => (
              <MenuItemRadio key={l} value={l}>
                {t(`barra.idiomas.${l}`)}
              </MenuItemRadio>
            ))}
          </MenuGrupoRadio>
          <MenuSeparador />
          <MenuItem
            onSelect={() => {
              setCambiando(true);
            }}
          >
            <KeyRound className="size-4 text-secundario" aria-hidden />
            {t('contrasena.cambiar')}
          </MenuItem>
          <MenuItem
            onSelect={() => {
              cerrar.mutate();
            }}
          >
            <LogOut className="size-4 text-secundario" aria-hidden />
            {t('comun.salir')}
          </MenuItem>
        </MenuContenido>
      </Menu>
      <DialogoCambiarContrasena
        abierto={cambiando}
        alCerrar={() => {
          setCambiando(false);
        }}
      />
    </>
  );
}

export function Layout() {
  const { t } = useTranslation();
  const { usuario } = useYo();
  const [colapsado, setColapsado] = useState(() => localStorage.getItem(CLAVE_MENU) === '1');
  const [cajon, setCajon] = useState(false);

  // Tras el login se usa el idioma del usuario
  useEffect(() => {
    void i18n.changeLanguage(usuario.idioma);
  }, [usuario.idioma]);

  const alternar = () => {
    localStorage.setItem(CLAVE_MENU, colapsado ? '0' : '1');
    setColapsado(!colapsado);
  };

  return (
    <div className="flex h-dvh">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-acento focus:px-3 focus:py-2 focus:text-sobre-acento"
      >
        {t('barra.saltar')}
      </a>
      <aside
        className={cn(
          'hidden shrink-0 flex-col border-r border-borde bg-superficie transition-[width] duration-200 md:flex',
          colapsado ? 'w-16' : 'w-64',
        )}
      >
        <div
          className={cn(
            'flex h-14 items-center border-b border-borde',
            colapsado ? 'justify-center' : 'px-4',
          )}
        >
          {colapsado ? <SimboloMarca /> : <Marca className="[&_span]:text-sm" />}
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          <Navegacion colapsado={colapsado} />
        </div>
        <div className={cn('border-t border-borde p-3', colapsado && 'flex justify-center')}>
          <Boton
            variante="fantasma"
            tamano={colapsado ? 'icono' : 'md'}
            className={cn(!colapsado && 'w-full justify-start')}
            onClick={alternar}
            aria-label={colapsado ? t('barra.expandir') : t('barra.colapsar')}
          >
            {colapsado ? <PanelLeftOpen /> : <PanelLeftClose />}
            {!colapsado && t('barra.colapsar')}
          </Boton>
        </div>
      </aside>

      <Dialog.Root open={cajon} onOpenChange={setCajon}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40 data-[state=open]:animate-in data-[state=open]:fade-in-0 md:hidden" />
          <Dialog.Content
            aria-describedby={undefined}
            className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-superficie shadow-flotante data-[state=open]:animate-in data-[state=open]:slide-in-from-left md:hidden"
          >
            <div className="flex h-14 items-center justify-between border-b border-borde px-4">
              <Dialog.Title asChild>
                <Marca className="[&_span]:text-sm" />
              </Dialog.Title>
              <Dialog.Close asChild>
                <Boton variante="fantasma" tamano="icono" aria-label={t('barra.cerrarMenu')}>
                  <X />
                </Boton>
              </Dialog.Close>
            </div>
            <div className="flex-1 overflow-y-auto p-3">
              <Navegacion
                colapsado={false}
                alNavegar={() => {
                  setCajon(false);
                }}
              />
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-borde bg-superficie px-3 sm:px-5">
          <Boton
            variante="fantasma"
            tamano="icono"
            className="md:hidden"
            aria-label={t('barra.abrirMenu')}
            onClick={() => {
              setCajon(true);
            }}
          >
            <IconoMenu />
          </Boton>
          <SelectorSede />
          <div className="ml-auto flex items-center gap-1.5">
            <SelectorTema />
            <MenuUsuario />
          </div>
        </header>
        <main id="contenido" className="flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-8 sm:py-10">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

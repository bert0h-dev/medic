import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Outlet,
  redirect,
  RouterProvider,
} from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { Layout } from '@/componentes/layout';
import { PantallaCentrada } from '@/componentes/pantalla-auth';
import { Aviso } from '@/componentes/ui/aviso';
import { PaginaUsuarioDetalle } from '@/funcionalidades/administracion/usuario-detalle';
import { AdministracionLayout } from '@/funcionalidades/administracion/layout';
import { PaginaImpuestos } from '@/funcionalidades/administracion/impuestos';
import { PaginaPrecios } from '@/funcionalidades/administracion/precios';
import { PaginaRoles } from '@/funcionalidades/administracion/roles';
import { PaginaSedeDetalle, PaginaSedes } from '@/funcionalidades/administracion/sedes';
import { PaginaServicios } from '@/funcionalidades/administracion/servicios';
import { PaginaUsuarios } from '@/funcionalidades/administracion/usuarios';
import { PaginaContrasena } from '@/funcionalidades/auth/contrasena';
import { PaginaDosFactor } from '@/funcionalidades/auth/dos-factor';
import { PaginaElegirSede } from '@/funcionalidades/auth/elegir-sede';
import { PaginaEntrar } from '@/funcionalidades/auth/entrar';
import { PaginaMarcador } from '@/funcionalidades/modulos/marcador';
import { PaginaPortada } from '@/funcionalidades/portada/portada';
import { ErrorApi } from '@/lib/api';
import { type SeccionId, SECCIONES, seccionesPermitidas } from '@/lib/admin-secciones';
import { MODULOS, modulosPermitidos } from '@/lib/modulos';
import { consultaYo, type Yo } from '@/lib/sesion';
import { useTitulo } from '@/lib/usar';

export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    // Sesión vencida o revocada durante el uso: se vuelven a evaluar los guards (llevan a /entrar).
    // La consulta de la sesión se excluye: sus 401 los resuelven los guards y evitaría un bucle.
    onError: (error, query) => {
      if (error instanceof ErrorApi && error.status === 401 && query.queryKey[0] !== 'yo')
        void router.invalidate();
    },
  }),
  defaultOptions: { queries: { refetchOnWindowFocus: false } },
});

type EstadoSesion = { tipo: 'anonima' } | { tipo: 'pendiente' } | { tipo: 'activa'; yo: Yo };

/** Estado de la sesión según GET /auth/yo: 401 anónima, 403 SEGUNDO_FACTOR_REQUERIDO pendiente. */
async function estadoSesion(fresco = false): Promise<EstadoSesion> {
  try {
    const yo = await queryClient.query(fresco ? { ...consultaYo, staleTime: 0 } : consultaYo);
    return { tipo: 'activa', yo };
  } catch (e) {
    if (e instanceof ErrorApi) {
      if (e.status === 401) return { tipo: 'anonima' };
      if (e.status === 403 && e.codigo === 'SEGUNDO_FACTOR_REQUERIDO') return { tipo: 'pendiente' };
    }
    throw e;
  }
}

const necesitaSede = (yo: Yo) => yo.sedeActiva === null && yo.sedes.length > 1;

const raiz = createRootRoute({
  component: Outlet,
  notFoundComponent: NoEncontrada,
  errorComponent: ({ error, reset }) => <ErrorGeneral error={error} reset={reset} />,
});

// Pantallas públicas: una sesión ya iniciada se manda a donde corresponda
const entrar = createRoute({
  getParentRoute: () => raiz,
  path: '/entrar',
  beforeLoad: async () => {
    const s = await estadoSesion(true);
    if (s.tipo === 'pendiente') throw redirect({ to: '/entrar/2fa' });
    if (s.tipo === 'activa') throw redirect({ to: necesitaSede(s.yo) ? '/sede' : '/' });
  },
  component: PaginaEntrar,
});

// Contraseña temporal: la sesión sigue pendiente hasta cambiarla (y hacer el 2FA)
const contrasena = createRoute({
  getParentRoute: () => raiz,
  path: '/entrar/contrasena',
  beforeLoad: async () => {
    const s = await estadoSesion(true);
    if (s.tipo === 'anonima') throw redirect({ to: '/entrar' });
    if (s.tipo === 'activa') throw redirect({ to: necesitaSede(s.yo) ? '/sede' : '/' });
  },
  component: PaginaContrasena,
});

const dosFactor = createRoute({
  getParentRoute: () => raiz,
  path: '/entrar/2fa',
  validateSearch: (s: Record<string, unknown>): { paso?: 'configurar' | 'verificar' } =>
    s['paso'] === 'configurar' || s['paso'] === 'verificar' ? { paso: s['paso'] } : {},
  beforeLoad: async () => {
    const s = await estadoSesion(true);
    if (s.tipo === 'anonima') throw redirect({ to: '/entrar' });
    if (s.tipo === 'activa') throw redirect({ to: necesitaSede(s.yo) ? '/sede' : '/' });
  },
  component: function Pagina() {
    return <PaginaDosFactor paso={dosFactor.useSearch().paso} />;
  },
});

// Todo lo demás exige sesión completa
const protegida = createRoute({
  getParentRoute: () => raiz,
  id: 'app',
  beforeLoad: async ({ location }) => {
    const s = await estadoSesion();
    if (s.tipo === 'anonima') throw redirect({ to: '/entrar' });
    if (s.tipo === 'pendiente') throw redirect({ to: '/entrar/2fa' });
    if (necesitaSede(s.yo) && location.pathname !== '/sede') throw redirect({ to: '/sede' });
  },
});

const sede = createRoute({
  getParentRoute: () => protegida,
  path: '/sede',
  component: PaginaElegirSede,
});

const conLayout = createRoute({ getParentRoute: () => protegida, id: 'layout', component: Layout });

const inicio = createRoute({
  getParentRoute: () => conLayout,
  path: '/',
  component: PaginaPortada,
});

const rutasModulos = MODULOS.filter((m) => m.id !== 'administracion').map((m) =>
  createRoute({
    getParentRoute: () => conLayout,
    path: m.ruta,
    beforeLoad: async () => {
      const s = await estadoSesion();
      if (s.tipo === 'activa' && !modulosPermitidos(s.yo.permisos).some((x) => x.id === m.id))
        throw redirect({ to: '/' });
    },
    component: () => <PaginaMarcador modulo={m} />,
  }),
);

// Administración: cada sección exige su permiso (el menú ya oculta las demás)
const administracion = createRoute({
  getParentRoute: () => conLayout,
  path: '/administracion',
  beforeLoad: async ({ location }) => {
    const s = await estadoSesion();
    if (s.tipo !== 'activa') return;
    const permitidas = seccionesPermitidas(s.yo.permisos);
    const primera = permitidas[0];
    if (!primera) throw redirect({ to: '/' });
    if (location.pathname.replace(/\/$/, '') === '/administracion')
      throw redirect({ to: primera.ruta });
  },
  component: AdministracionLayout,
});

const seccion = <T extends string>(id: SeccionId, path: T, component: () => React.JSX.Element) =>
  createRoute({
    getParentRoute: () => administracion,
    path,
    beforeLoad: async () => {
      const s = await estadoSesion();
      const def = SECCIONES.find((x) => x.id === id);
      if (
        s.tipo === 'activa' &&
        def &&
        !seccionesPermitidas(s.yo.permisos).some((x) => x.id === id)
      )
        throw redirect({ to: '/administracion' });
    },
    component,
  });

const rutaUsuarios = seccion('usuarios', '/usuarios', PaginaUsuarios);
const rutaUsuarioDetalle = seccion('usuarios', '/usuarios/$usuarioId', function Pagina() {
  return <PaginaUsuarioDetalle id={rutaUsuarioDetalle.useParams().usuarioId} />;
});
const rutaRoles = seccion('roles', '/roles', PaginaRoles);
const rutaSedes = seccion('sedes', '/sedes', PaginaSedes);
const rutaSedeDetalle = seccion('sedes', '/sedes/$sedeId', function Pagina() {
  return <PaginaSedeDetalle id={rutaSedeDetalle.useParams().sedeId} />;
});
const rutaServicios = seccion('servicios', '/servicios', PaginaServicios);
const rutaPrecios = seccion('precios', '/precios', PaginaPrecios);
const rutaImpuestos = seccion('impuestos', '/impuestos', PaginaImpuestos);

function NoEncontrada() {
  const { t } = useTranslation();
  useTitulo(t('titulos.noEncontrada'));
  return (
    <PantallaCentrada>
      <h1 className="text-3xl font-semibold">{t('noEncontrada.titulo')}</h1>
      <p className="mt-1.5 text-secundario">{t('noEncontrada.texto')}</p>
      <Link
        to="/"
        className="mt-6 inline-block text-sm font-medium text-acento-texto underline-offset-4 hover:underline"
      >
        {t('noEncontrada.volver')}
      </Link>
    </PantallaCentrada>
  );
}

function ErrorGeneral({ error, reset }: { error: unknown; reset: () => void }) {
  const { t } = useTranslation();
  const texto =
    error instanceof ErrorApi && error.status === 0
      ? t('comun.errorRed')
      : t('comun.errorGenerico');
  return (
    <PantallaCentrada>
      <Aviso variante="peligro">{texto}</Aviso>
      <button
        type="button"
        onClick={reset}
        className="mt-4 text-sm font-medium text-acento-texto hover:underline"
      >
        {t('comun.reintentar')}
      </button>
    </PantallaCentrada>
  );
}

const arbol = raiz.addChildren([
  entrar,
  contrasena,
  dosFactor,
  protegida.addChildren([
    sede,
    conLayout.addChildren([
      inicio,
      ...rutasModulos,
      administracion.addChildren([
        rutaUsuarios,
        rutaUsuarioDetalle,
        rutaRoles,
        rutaSedes,
        rutaSedeDetalle,
        rutaServicios,
        rutaPrecios,
        rutaImpuestos,
      ]),
    ]),
  ]),
]);

export const router = createRouter({ routeTree: arbol, defaultPreload: 'intent' });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

export function Aplicacion() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}

import type { CodigoPermiso } from '@medic/shared';
import {
  Banknote,
  CalendarDays,
  ChartNoAxesColumn,
  FileText,
  FolderHeart,
  ScrollText,
  Settings,
  Users,
  type LucideIcon,
} from 'lucide-react';

/** Única tabla módulo -> permiso. El menú y la portada se derivan de aquí. */
export interface Modulo {
  id:
    | 'agenda'
    | 'pacientes'
    | 'expediente'
    | 'caja'
    | 'facturacion'
    | 'reportes'
    | 'administracion'
    | 'auditoria';
  ruta: string;
  icono: LucideIcon;
  /** Basta con tener uno de estos permisos; un `*` final es un prefijo (cualquier `reportes.*.leer`). */
  permisos: (CodigoPermiso | 'reportes.*.leer')[];
}

export const MODULOS: Modulo[] = [
  { id: 'agenda', ruta: '/agenda', icono: CalendarDays, permisos: ['agenda.cita.leer'] },
  { id: 'pacientes', ruta: '/pacientes', icono: Users, permisos: ['pacientes.paciente.leer'] },
  { id: 'expediente', ruta: '/expediente', icono: FolderHeart, permisos: ['expediente.leer'] },
  { id: 'caja', ruta: '/caja', icono: Banknote, permisos: ['caja.cargo.leer'] },
  { id: 'facturacion', ruta: '/facturacion', icono: FileText, permisos: ['facturacion.cfdi.leer'] },
  { id: 'reportes', ruta: '/reportes', icono: ChartNoAxesColumn, permisos: ['reportes.*.leer'] },
  {
    id: 'administracion',
    ruta: '/administracion',
    icono: Settings,
    permisos: [
      'organizacion.sede.administrar',
      'identidad.usuario.leer',
      'catalogos.servicio.administrar',
    ],
  },
  { id: 'auditoria', ruta: '/auditoria', icono: ScrollText, permisos: ['auditoria.evento.leer'] },
];

const coincide = (patron: string, permiso: string) =>
  patron.includes('*')
    ? new RegExp(`^${patron.replaceAll('.', '\\.').replaceAll('*', '[^.]+')}$`).test(permiso)
    : patron === permiso;

export const modulosPermitidos = (permisos: readonly string[]): Modulo[] =>
  MODULOS.filter((m) => m.permisos.some((p) => permisos.some((x) => coincide(p, x))));

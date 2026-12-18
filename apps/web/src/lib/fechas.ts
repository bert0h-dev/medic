import {
  ZONA_SEDE_PREDETERMINADA,
  esIdioma,
  fechaLocal,
  formatearFecha,
  formatearHora,
  horaLocal,
} from '@medic/shared';

export const ZONA = ZONA_SEDE_PREDETERMINADA;

/** Hora (0-23) actual en la zona de la sede. */
export const horaEnZona = (fecha = new Date()) => horaLocal(fecha, ZONA);

export const momentoDelDia = (hora: number) =>
  hora < 12 ? 'manana' : hora < 19 ? 'tarde' : 'noche';

export const fechaLarga = (idioma: string, fecha = new Date()) => {
  const texto = formatearFecha(fecha, ZONA, esIdioma(idioma) ? idioma : 'es', 'completa');
  return texto.charAt(0).toUpperCase() + texto.slice(1);
};

const idiomaDe = (i: string) => (esIdioma(i) ? i : 'es');

/** Instante ISO -> "17 dic 2026, 10:30" en la zona de la sede. */
export const fechaHora = (iso: string, idioma: string) => {
  const d = new Date(iso);
  return `${formatearFecha(d, ZONA, idiomaDe(idioma))}, ${formatearHora(d, ZONA, idiomaDe(idioma))}`;
};

/** Día civil 'YYYY-MM-DD' (vigencias) -> fecha legible; no depende de la zona del navegador. */
export const diaCivil = (dia: string, idioma: string) =>
  formatearFecha(new Date(`${dia}T12:00:00Z`), 'UTC', idiomaDe(idioma));

/** Hoy como día civil en la zona de la sede. */
export const hoy = () => fechaLocal(new Date(), ZONA);

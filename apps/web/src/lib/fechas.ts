import { ZONA_SEDE_PREDETERMINADA, esIdioma, formatearFecha, horaLocal } from '@medic/shared';

export const ZONA = ZONA_SEDE_PREDETERMINADA;

/** Hora (0-23) actual en la zona de la sede. */
export const horaEnZona = (fecha = new Date()) => horaLocal(fecha, ZONA);

export const momentoDelDia = (hora: number) =>
  hora < 12 ? 'manana' : hora < 19 ? 'tarde' : 'noche';

export const fechaLarga = (idioma: string, fecha = new Date()) => {
  const texto = formatearFecha(fecha, ZONA, esIdioma(idioma) ? idioma : 'es', 'completa');
  return texto.charAt(0).toUpperCase() + texto.slice(1);
};

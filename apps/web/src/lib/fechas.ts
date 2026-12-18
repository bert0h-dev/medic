export const ZONA = 'America/Tijuana';

/** Hora (0-23) actual en la zona de la sede. */
export const horaEnZona = (fecha = new Date()) =>
  Number(
    new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: ZONA }).format(
      fecha,
    ),
  );

export const momentoDelDia = (hora: number) =>
  hora < 12 ? 'manana' : hora < 19 ? 'tarde' : 'noche';

export const fechaLarga = (idioma: string, fecha = new Date()) => {
  const texto = new Intl.DateTimeFormat(idioma, { dateStyle: 'full', timeZone: ZONA }).format(
    fecha,
  );
  return texto.charAt(0).toUpperCase() + texto.slice(1);
};

/** Conversión tasa (fracción "0.160000") <-> porcentaje ("16") solo con cadenas: sin float. */

const recortar = (s: string) => (s.includes('.') ? s.replace(/\.?0+$/, '') : s);

/** "0.125000" -> "12.5". */
export function tasaAPorcentaje(tasa: string): string {
  const [ent = '0', dec = ''] = tasa.split('.');
  const d = dec.padEnd(2, '0');
  const entero = (ent + d.slice(0, 2)).replace(/^0+(?=\d)/, '');
  return recortar(d.length > 2 ? `${entero}.${d.slice(2)}` : entero);
}

/** "12.5" -> "0.125000"; null si no es un porcentaje entre 0 y 100 con hasta 4 decimales. */
export function porcentajeATasa(pct: string): string | null {
  const texto = pct.trim();
  if (!/^\d{1,3}(\.\d{1,4})?$/.test(texto)) return null;
  const [ent = '', dec = ''] = texto.split('.');
  if (Number(ent) > 100 || (ent === '100' && /[1-9]/.test(dec))) return null;
  // pct x 10^4 es la tasa x 10^6: basta colocar el punto seis lugares desde la derecha
  const n = (ent + dec.padEnd(4, '0')).padStart(7, '0');
  return `${n.slice(0, -6)}.${n.slice(-6)}`;
}

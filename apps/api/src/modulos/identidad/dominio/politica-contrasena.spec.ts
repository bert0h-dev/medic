import { describe, expect, it } from 'vitest';

import { generarContrasenaTemporal, motivoDeContrasenaDebil } from './politica-contrasena.js';

const datos = {
  email: 'maria.lopez@prueba.local',
  nombre: 'María Fernanda',
  apellidos: 'López Cruz',
};
const actual = 'Actual-Segura-9981';

describe('política de contraseñas', () => {
  it.each([
    ['Corta-1a', 'corta'],
    [actual, 'igual_a_la_actual'],
    ['xx-maria.lopez-xx-99', 'contiene_datos_personales'],
    ['Mi-Fernanda-2026-ok', 'contiene_datos_personales'],
    ['Password12345', 'comun'],
    ['Correcta-Caballo-Pila-42', null],
  ])('%s -> %s', (nueva, esperado) => {
    expect(motivoDeContrasenaDebil(nueva, actual, datos)).toBe(esperado);
  });

  it('la temporal tiene 16 caracteres legibles y no se repite', () => {
    const a = generarContrasenaTemporal();
    expect(a).toMatch(/^([A-Za-z2-9]{4}-){3}[A-Za-z2-9]{4}$/);
    expect(a).not.toBe(generarContrasenaTemporal());
  });
});

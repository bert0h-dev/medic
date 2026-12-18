import { randomUUID } from 'node:crypto';

import { expect, type Page, test } from '@playwright/test';
import { generateSync } from 'otplib';

import { crearUsuarioPrueba } from './usuario-prueba';

const NUEVA_CONTRASENA = 'Nueva-Contrasena-E2E-2026';

let admin: Awaited<ReturnType<typeof crearUsuarioPrueba>>;
const sufijo = randomUUID().slice(0, 8);
const emailNuevo = `e2e-nuevo-${sufijo}@prueba.local`;
const PREFIJO_SERVICIO = `e2e-${sufijo}`;
const nombreServicio = `Servicio E2E ${sufijo}`;

test.beforeAll(async () => {
  admin = await crearUsuarioPrueba();
});
test.afterAll(async () => {
  await admin.eliminar({ emails: [emailNuevo], prefijoServicio: PREFIJO_SERVICIO });
});

/** Activa el 2FA con el secreto mostrado y confirma los códigos de recuperación. */
async function configurar2fa(page: Page) {
  await expect(page).toHaveURL(/\/entrar\/2fa\?paso=configurar/);
  await page.getByRole('button', { name: /Escribe la clave/ }).click();
  const clave = (await page.locator('p.font-mono').innerText()).replaceAll(/\s/g, '');
  await page.getByLabel('Código', { exact: true }).fill(generateSync({ secret: clave }));
  await page.getByRole('button', { name: 'Activar' }).click();
  await page.getByLabel('Ya los guardé').check();
  await page.getByRole('button', { name: 'Continuar' }).click();
}

const iniciarSesion = async (page: Page, email: string, contrasena: string) => {
  await page.goto('/entrar');
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(contrasena);
  await page.getByRole('button', { name: 'Entrar' }).click();
};

test('administrador da de alta a recepción, que cambia su contraseña; luego cambia un precio', async ({
  browser,
  page,
}) => {
  test.setTimeout(180_000);

  // --- administrador: sesión completa en Rosarito ---
  await iniciarSesion(page, admin.email, admin.contrasena);
  await configurar2fa(page);
  await page.getByRole('button', { name: /Rosarito/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Ana');

  // --- alta de usuario con rol Recepción en una sede ---
  await page
    .getByRole('navigation', { name: 'Navegación principal' })
    .getByRole('link', { name: 'Administración' })
    .click();
  await expect(page).toHaveURL(/\/administracion\/usuarios$/);
  await page.getByRole('button', { name: 'Nuevo usuario' }).click();
  const dialogo = page.getByRole('dialog');
  await dialogo.getByLabel('Nombre', { exact: true }).fill('Luis');
  await dialogo.getByLabel('Apellidos', { exact: true }).fill('Recepcionista');
  await dialogo.getByLabel('Correo electrónico', { exact: true }).fill(emailNuevo);
  await dialogo.getByLabel('Rol', { exact: true }).selectOption({ label: 'Recepción' });
  await dialogo.getByLabel('Sede', { exact: true }).selectOption({ label: 'Rosarito' });
  await dialogo.getByRole('button', { name: 'Crear usuario' }).click();

  // contraseña temporal: una sola vez, el diálogo no se cierra por fuera
  await expect(dialogo.getByText('Esta es la única vez que la verás')).toBeVisible();
  const temporal = (await dialogo.locator('code').innerText()).trim();
  expect(temporal).toMatch(/^[A-Za-z0-9]{4}(-[A-Za-z0-9]{4}){3}$/);
  await page.keyboard.press('Escape');
  await expect(dialogo).toBeVisible();
  await dialogo.getByRole('button', { name: 'Ya la entregué' }).click();
  await expect(dialogo).toBeHidden();
  const fila = page.getByRole('row', { name: new RegExp(emailNuevo) });
  await expect(fila).toContainText('Recepción');
  await expect(fila).toContainText('RS');

  // --- el nuevo usuario entra (otro contexto), cambia la contraseña y configura el 2FA ---
  const ctxNuevo = await browser.newContext({ baseURL: 'http://localhost:5173' });
  const nuevo = await ctxNuevo.newPage();
  await iniciarSesion(nuevo, emailNuevo, temporal);
  await expect(nuevo).toHaveURL(/\/entrar\/contrasena$/);
  await expect(nuevo.getByRole('heading', { name: 'Elige tu contraseña' })).toBeVisible();
  await nuevo.getByLabel('Contraseña temporal').fill(temporal);
  await nuevo.getByLabel('Contraseña nueva', { exact: true }).fill('corta');
  await nuevo.getByLabel('Confirma la contraseña nueva').fill('corta');
  await nuevo.getByRole('button', { name: 'Cambiar contraseña' }).click();
  await expect(nuevo.getByRole('alert')).toContainText('al menos 12 caracteres');
  await nuevo.getByLabel('Contraseña nueva', { exact: true }).fill(NUEVA_CONTRASENA);
  await nuevo.getByLabel('Confirma la contraseña nueva').fill(NUEVA_CONTRASENA);
  await nuevo.getByRole('button', { name: 'Cambiar contraseña' }).click();
  await configurar2fa(nuevo);
  await expect(nuevo.getByRole('heading', { level: 1 })).toContainText('Luis');
  await expect(
    nuevo.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', {
      name: 'Administración',
    }),
  ).toHaveCount(0);
  await nuevo.goto('/administracion');
  await expect(nuevo).toHaveURL(/\/$/);
  await ctxNuevo.close();

  // --- administrador: crea un servicio y cambia su precio ---
  await page.getByRole('link', { name: 'Servicios' }).click();
  await page.getByRole('button', { name: 'Nuevo servicio' }).click();
  await page.getByRole('dialog').getByLabel('Código', { exact: true }).fill(PREFIJO_SERVICIO);
  await page.getByRole('dialog').getByLabel('Nombre (español)').fill(nombreServicio);
  await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('row', { name: new RegExp(nombreServicio) })).toBeVisible();

  await page.getByRole('link', { name: 'Precios' }).click();
  await page.getByRole('button', { name: 'Nuevo precio' }).click();
  await page
    .getByRole('dialog')
    .getByLabel('Servicio', { exact: true })
    .selectOption({ label: nombreServicio });
  await page.getByRole('dialog').getByLabel('Monto (MXN)').fill('100.00');
  await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click();
  const filas = page.getByRole('row', { name: new RegExp(nombreServicio) });
  await expect(filas).toHaveCount(1);
  await expect(filas.first()).toContainText('$100.00');
  await expect(filas.first()).toContainText('Vigente');

  const pasadoManana = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
  await filas.first().getByRole('button', { name: 'Cambiar precio' }).click();
  await page.getByRole('dialog').getByLabel('Monto nuevo (MXN)').fill('120.00');
  await page.getByRole('dialog').getByLabel('Empieza el').fill(pasadoManana);
  await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click();

  // el anterior queda cerrado (sin "Vigente") y el nuevo vigente
  await expect(filas).toHaveCount(2);
  const vigente = filas.filter({ hasText: 'Vigente' });
  await expect(vigente).toHaveCount(1);
  await expect(vigente).toContainText('$120.00');
  await expect(filas.filter({ hasNotText: 'Vigente' })).toContainText('$100.00');
});

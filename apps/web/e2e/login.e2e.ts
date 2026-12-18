import { expect, test } from '@playwright/test';
import { generateSync } from 'otplib';

import { crearUsuarioPrueba } from './usuario-prueba';

let usuario: Awaited<ReturnType<typeof crearUsuarioPrueba>>;
test.beforeAll(async () => {
  usuario = await crearUsuarioPrueba();
});
test.afterAll(async () => {
  await usuario.eliminar();
});

test('login, 2FA, códigos de recuperación, sede, portada y salir', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/entrar$/);

  await page.getByLabel('Correo electrónico').fill(usuario.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(usuario.contrasena);
  await page.getByRole('button', { name: 'Entrar' }).click();

  // 2FA: configurar con el secreto mostrado
  await expect(page).toHaveURL(/\/entrar\/2fa\?paso=configurar/);
  await page.getByRole('button', { name: /Escribe la clave/ }).click();
  const clave = (await page.locator('p.font-mono').innerText()).replaceAll(/\s/g, '');
  expect(clave).toMatch(/^[A-Z2-7]{16,}$/);
  await page.getByLabel('Código', { exact: true }).fill(generateSync({ secret: clave }));
  await page.getByRole('button', { name: 'Activar' }).click();

  // códigos de recuperación: se muestran una vez y "Continuar" exige confirmar
  await expect(
    page.getByRole('heading', { name: 'Guarda tus códigos de recuperación' }),
  ).toBeVisible();
  await expect(
    page.getByRole('list', { name: /códigos de recuperación/i }).getByRole('listitem'),
  ).not.toHaveCount(0);
  const continuar = page.getByRole('button', { name: 'Continuar' });
  await expect(continuar).toBeDisabled();
  await page.getByLabel('Ya los guardé').check();
  await continuar.click();

  // sede (administrador sin sede: ve todas, ninguna activa)
  await expect(page.getByRole('heading', { name: '¿En qué sede trabajas hoy?' })).toBeVisible();
  await page.getByRole('button', { name: /Rosarito/ }).click();

  // portada con Administración en el menú
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Ana');
  await expect(
    page
      .getByRole('navigation', { name: 'Navegación principal' })
      .getByRole('link', { name: 'Administración' }),
  ).toBeVisible();

  // salir
  await page.getByRole('button', { name: 'Menú de usuario' }).click();
  await page.getByRole('menuitem', { name: 'Salir' }).click();
  await expect(page).toHaveURL(/\/entrar$/);
  await page.goto('/');
  await expect(page).toHaveURL(/\/entrar$/);
});

test('contraseña incorrecta muestra el error de la API', async ({ page }) => {
  await page.goto('/entrar');
  await page.getByLabel('Correo electrónico').fill(usuario.email);
  await page.getByLabel('Contraseña', { exact: true }).fill('incorrecta-123456');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page).toHaveURL(/\/entrar$/);
});

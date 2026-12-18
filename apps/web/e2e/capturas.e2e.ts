// Capturas para revisar el diseño: `pnpm --filter @medic/web capturas` (no corre con `e2e`).
import { mkdirSync } from 'node:fs';

import { type Browser, type Page, expect, test } from '@playwright/test';
import { generateSync } from 'otplib';

import { crearUsuarioPrueba } from './usuario-prueba';

test.skip(process.env['CAPTURAS'] !== '1', 'solo con CAPTURAS=1');

const DIR = process.env['CAPTURAS_DIR'] ?? 'capturas';

const contexto = (browser: Browser, tema: 'claro' | 'oscuro', ancho: number, alto: number) =>
  browser.newContext({
    viewport: { width: ancho, height: alto },
    colorScheme: tema === 'oscuro' ? 'dark' : 'light',
    baseURL: 'http://localhost:5173',
    storageState: {
      cookies: [],
      origins: [
        { origin: 'http://localhost:5173', localStorage: [{ name: 'medic.tema', value: tema }] },
      ],
    },
  });

// Captura la pantalla actual en claro y en oscuro (con espera: los colores tienen transición)
const ambos = async (page: Page, nombre: string, fullPage = false) => {
  await page.waitForTimeout(300); // fin de las animaciones de entrada (diálogos) y transiciones
  await page.screenshot({ path: `${DIR}/${nombre}-claro.png`, fullPage });
  await page.evaluate(() => {
    document.documentElement.classList.add('dark');
  });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${DIR}/${nombre}-oscuro.png`, fullPage });
  await page.evaluate(() => {
    document.documentElement.classList.remove('dark');
  });
  await page.waitForTimeout(500);
};

test('capturas de las pantallas', async ({ browser }) => {
  test.setTimeout(240_000);
  mkdirSync(DIR, { recursive: true });
  const usuario = await crearUsuarioPrueba();
  const emailNuevo = `e2e-cap-${usuario.email.slice(4, 12)}@prueba.local`;
  try {
    for (const [tema, nombre] of [
      ['claro', 'claro'],
      ['oscuro', 'oscuro'],
    ] as const) {
      for (const [ancho, alto, disp] of [
        [1280, 800, 'escritorio'],
        [390, 800, 'movil'],
      ] as const) {
        const ctx = await contexto(browser, tema, ancho, alto);
        const p = await ctx.newPage();
        await p.goto('/entrar');
        await expect(p.getByRole('button', { name: 'Entrar' })).toBeVisible();
        await p.waitForTimeout(3200); // fin de la animación de entrada
        await p.screenshot({ path: `${DIR}/login-${nombre}-${disp}.png` });
        await ctx.close();
      }
    }

    const ctx = await contexto(browser, 'claro', 1280, 800);
    const page = await ctx.newPage();
    await page.goto('/entrar');
    await page.getByLabel('Correo electrónico').fill(usuario.email);
    await page.getByLabel('Contraseña', { exact: true }).fill(usuario.contrasena);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByRole('heading', { name: /Activa la verificación/ })).toBeVisible();
    await page.getByRole('button', { name: /Escribe la clave/ }).click();
    const clave = (await page.locator('p.font-mono').innerText()).replaceAll(/\s/g, '');
    await expect(page.getByRole('img', { name: /QR/ })).toBeVisible();
    await ambos(page, '2fa-configurar', true);
    await page.getByLabel('Código', { exact: true }).fill(generateSync({ secret: clave }));
    await page.getByRole('button', { name: 'Activar' }).click();
    await expect(page.getByRole('heading', { name: /códigos de recuperación/ })).toBeVisible();
    await ambos(page, '2fa-recuperacion', true);
    await page.getByLabel('Ya los guardé').check();
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByRole('heading', { name: '¿En qué sede trabajas hoy?' })).toBeVisible();
    await ambos(page, 'sede');
    await page.getByRole('button', { name: /Rosarito/ }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Ana');
    await ambos(page, 'portada');

    // --- administración ---
    await page
      .getByRole('navigation', { name: 'Navegación principal' })
      .getByRole('link', { name: 'Administración' })
      .click();
    await expect(page.getByRole('button', { name: 'Nuevo usuario' })).toBeVisible();
    await page.getByRole('button', { name: 'Nuevo usuario' }).click();
    const dialogo = page.getByRole('dialog');
    await dialogo.getByLabel('Nombre', { exact: true }).fill('Luis');
    await dialogo.getByLabel('Apellidos', { exact: true }).fill('Recepcionista');
    await dialogo.getByLabel('Correo electrónico', { exact: true }).fill(emailNuevo);
    await dialogo.getByLabel('Rol', { exact: true }).selectOption({ label: 'Recepción' });
    await dialogo.getByLabel('Sede', { exact: true }).selectOption({ label: 'Rosarito' });
    await ambos(page, 'usuarios-alta-formulario');
    await dialogo.getByRole('button', { name: 'Crear usuario' }).click();
    await expect(dialogo.getByText('Esta es la única vez que la verás')).toBeVisible();
    const temporal = (await dialogo.locator('code').innerText()).trim();
    await ambos(page, 'usuarios-alta-contrasena-temporal');
    await dialogo.getByRole('button', { name: 'Ya la entregué' }).click();
    await expect(page.getByRole('row', { name: new RegExp(emailNuevo) })).toBeVisible();
    await ambos(page, 'usuarios-lista');
    await page.setViewportSize({ width: 390, height: 800 });
    await ambos(page, 'usuarios-lista-movil');
    await page.setViewportSize({ width: 1280, height: 900 });

    await page.getByRole('link', { name: 'Roles' }).click();
    await page.getByRole('button', { name: 'Nuevo rol' }).click();
    await dialogo.getByLabel('Código', { exact: true }).fill('cajero_senior');
    await dialogo.getByLabel('Nombre', { exact: true }).fill('Cajero sénior');
    await dialogo.getByRole('checkbox', { name: 'Seleccionar todo el módulo' }).nth(5).click();
    await dialogo.getByRole('checkbox', { name: 'caja.pago.registrar' }).click();
    await ambos(page, 'roles-edicion');
    await dialogo.getByRole('button', { name: 'Cancelar' }).click();
    await ambos(page, 'roles-lista');

    await page.setViewportSize({ width: 1280, height: 1500 });
    await page.getByRole('link', { name: 'Sedes', exact: true }).click();
    await page.getByRole('button', { name: 'Rosarito' }).click();
    await expect(page.getByRole('heading', { name: 'Consultorios y recursos' })).toBeVisible();
    await expect(page.getByText('Cargando')).toHaveCount(0);
    await ambos(page, 'sedes-consultorios');
    await page.setViewportSize({ width: 1280, height: 900 });

    await page.getByRole('link', { name: 'Sedes', exact: true }).click();
    await page.getByRole('link', { name: 'Precios' }).click();
    await expect(page.getByRole('row').nth(1)).toBeVisible();
    await ambos(page, 'precios');
    await page.getByRole('button', { name: 'Cambiar precio' }).first().click();
    await ambos(page, 'precios-cambiar');
    await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();

    // el nuevo usuario ve el cambio obligatorio de contraseña
    const ctxNuevo = await contexto(browser, 'claro', 1280, 800);
    const nuevo = await ctxNuevo.newPage();
    await nuevo.goto('/entrar');
    await nuevo.getByLabel('Correo electrónico').fill(emailNuevo);
    await nuevo.getByLabel('Contraseña', { exact: true }).fill(temporal);
    await nuevo.getByRole('button', { name: 'Entrar' }).click();
    await expect(nuevo.getByRole('heading', { name: 'Elige tu contraseña' })).toBeVisible();
    await nuevo.getByLabel('Contraseña temporal').fill(temporal);
    await nuevo.getByLabel('Contraseña nueva', { exact: true }).fill('corta');
    await nuevo.getByLabel('Confirma la contraseña nueva').fill('corta');
    await nuevo.getByRole('button', { name: 'Cambiar contraseña' }).click();
    await expect(nuevo.getByRole('alert')).toBeVisible();
    await ambos(nuevo, 'login-cambio-contrasena');
    await ctxNuevo.close();
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole('link', { name: 'Inicio' }).click();

    await page.getByRole('button', { name: 'Tema' }).click();
    await page.getByRole('menuitemradio', { name: 'Oscuro' }).click();
    await page.waitForTimeout(500); // fin de la transición de colores

    await page.getByRole('button', { name: 'Sede', exact: true }).click();
    await page.waitForTimeout(400); // fin de la animación del menú
    await page.screenshot({ path: `${DIR}/portada-oscuro-selector-sede.png` });
    await page.keyboard.press('Escape');
    await page.getByRole('link', { name: 'Reportes' }).first().click();
    await page.screenshot({ path: `${DIR}/marcador-oscuro.png` });

    await page.setViewportSize({ width: 390, height: 800 });
    await page.getByRole('button', { name: 'Abrir menú' }).click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${DIR}/portada-oscuro-movil-menu.png` });
    await ctx.close();
  } finally {
    await usuario.eliminar({ emails: [emailNuevo] });
  }
});

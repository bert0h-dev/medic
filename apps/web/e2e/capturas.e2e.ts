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
    await usuario.eliminar();
  }
});

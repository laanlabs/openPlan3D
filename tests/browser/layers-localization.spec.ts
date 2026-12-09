import { expect, test, type Locator } from '@playwright/test';
import { readFile } from 'node:fs/promises';

for (const width of [1440, 390]) test(`Portuguese layers preserve visibility, selection and source text at ${width}px`, async ({ page }, testInfo) => {
  await page.addInitScript(() => localStorage.setItem('o3d_locale', 'pt'));
  await page.setViewportSize({ width, height: 900 });
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  plan.floors[0].textAnnotations = [{ id: 'literal-note', x: 0, y: 0, text: 'Original {number} note', fontSize: 20, rotation: 0, color: '#123456' }];
  await page.goto('/editor');
  await page.getByRole('button', { name: 'Arquivo', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'layers.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  // A phone's status bar shows the total only; the kinds follow where there is room.
  for (const text of width < 768 ? ['7 elementos', '1 ambiente'] : ['7 elementos', '4 paredes', '1 porta', '1 janela', '1 ambiente']) await expect(page.getByText(text, { exact: true })).toBeVisible();
  async function exported() {
    await page.getByRole('button', { name: 'Arquivo', exact: true }).click();
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Baixar JSON', exact: true }).click();
    return JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
  }
  const before = await exported();
  if (width < 768) {
    async function clickStatusControl(control: Locator) {
      // WebKit's scrolling layer can retain the previous hit-test position
      // briefly after programmatic horizontal scrolling.
      await expect.poll(() => control.evaluate(element =>
        element.getBoundingClientRect().height >= parseFloat(getComputedStyle(element).lineHeight)
      )).toBe(true);
      await control.scrollIntoViewIfNeeded();
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      await expect.poll(() => control.evaluate(element => {
        const rect = element.getBoundingClientRect();
        return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)?.closest('button') === element;
      })).toBe(true);
      await control.click();
    }
    for (const title of ['Alternar grade (G)', 'Alternar réguas', 'Alternar minimapa']) {
      const toggle = page.getByTitle(title, { exact: true });
      const before = await toggle.getAttribute('aria-pressed');
      await clickStatusControl(toggle);
      await expect(toggle).toHaveAttribute('aria-pressed', before === 'true' ? 'false' : 'true');
      await clickStatusControl(toggle);
      await expect(toggle).toHaveAttribute('aria-pressed', before!);
      if (title === 'Alternar grade (G)') {
        const path = testInfo.outputPath('phone-status-controls.png');
        await page.screenshot({ path });
        await testInfo.attach('phone-status-controls', { path, contentType: 'image/png' });
      }
    }
    // The status bar has no Layers popover any more: show and hide is in the list.
    await expect(page.getByRole('button', { name: '🗂 Camadas', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Mais ações', exact: true }).click();
    await page.getByRole('button', { name: 'Lista de elementos', exact: true }).click();
  } else {
    const layers = page.getByRole('button', { name: 'Alternar lista de elementos', exact: true });
    await expect(layers).toHaveAttribute('aria-expanded', 'false');
    await layers.click();
    await expect(layers).toHaveAttribute('aria-expanded', 'true');
  }
  await expect(page.locator('div').filter({ hasText: /^🗂 Lista de elementos$/ })).toBeVisible();
  const list = page.locator('[data-element-list]');
  // What the popover offered is here: a checkbox per group, named after it, and the other switches.
  const walls = list.getByRole('checkbox', { name: 'Paredes', exact: true });
  await expect(walls).toBeChecked();
  await expect(walls).toHaveAttribute('title', 'Ocultar Paredes');
  await expect(list.getByRole('checkbox', { name: 'Pavimento abaixo', exact: true })).toBeDisabled();
  const labels = list.getByRole('checkbox', { name: 'Nomes dos ambientes', exact: true });
  await labels.click();
  await expect(labels).not.toBeChecked();
  await labels.click();
  await walls.focus();
  await page.keyboard.press('Space');
  await expect(walls).not.toBeChecked();
  await expect(walls).toHaveAttribute('title', 'Mostrar Paredes');
  await expect(list.locator('[data-element-group="walls"]')).toContainText('oculto');
  // Groups start folded. Selecting an element of a hidden group shows the group again.
  await expect(list.locator('[data-element-row]')).toHaveCount(0);
  await list.getByRole('button', { name: /Paredes/ }).click();
  const wall = list.locator('[data-element-group="walls"] [data-element-row]').first();
  await expect(wall).toHaveText(/Parede 1, Kitchen & Dining, 6 m$/);
  await wall.click();
  await expect(walls).toBeChecked();
  await list.getByRole('button', { name: /Notas de texto/ }).click();
  await expect(wall).toHaveClass(/bg-blue-100/);
  const note = page.getByRole('button', { name: 'T Nota 1 (Original {number} note)', exact: true });
  await note.click();
  await expect(note).toHaveClass(/bg-blue-100/);
  const after = await exported();
  expect(after.floors).toEqual(before.floors);
  expect(after.settings).toEqual(before.settings);
  expect(after.floors[0].textAnnotations[0].text).toBe('Original {number} note');
});

import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { DARK_CANVAS, LIGHT_CANVAS } from '../../src/lib/utils/canvasPalette';

// Issue #164: "Fills the screen with blinding white and dark mode doesn't work … the right toolbar
// randomly closed and I can't figure out how to get it back."
// The panels were dark but the plan canvas, its rulers, the mini-map and the elevation view stayed
// light; and the Properties panel, which shows only while something is selected, left nothing
// behind to say where it went.

type Look = { background: number; ruler: number; lightWall: number; darkWall: number };

async function openPlan(page: Page) {
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door'])));
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  plan.floors[0].textAnnotations = [{ id: 'note', x: 300, y: 120, text: 'Pantry', fontSize: 16, rotation: 0, color: '#1e293b' }];
  await page.goto('/editor');
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();
  return plan;
}

/** Mean brightness (0 black … 1 white, as luma of the stored pixel values) of a canvas, or of one rectangle of it given as fractions of its size. */
function brightness(page: Page, label: string, [x, y, w, h] = [0, 0, 1, 1]) {
  return page.evaluate(([label, x, y, w, h]) => {
    const canvas = document.querySelector<HTMLCanvasElement>(`canvas[aria-label="${label}"]`)!;
    const data = canvas.getContext('2d')!.getImageData(Math.floor(canvas.width * x), Math.floor(canvas.height * y), Math.max(1, Math.floor(canvas.width * w)), Math.max(1, Math.floor(canvas.height * h))).data;
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    return sum / (data.length / 4) / 255;
  }, [label, x, y, w, h] as const);
}

/** The plan canvas: its empty right-hand margin, its left ruler, and how many pixels carry each wall colour. */
function planLook(page: Page): Promise<Look> {
  return page.evaluate(([lightWall, darkWall]) => {
    const canvas = document.querySelector<HTMLCanvasElement>('canvas[aria-label="Floor plan editor canvas"]')!, context = canvas.getContext('2d')!;
    const mean = (x: number, y: number, w: number, h: number) => {
      const data = context.getImageData(x, y, w, h).data;
      let sum = 0;
      for (let i = 0; i < data.length; i += 4) sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      return sum / (data.length / 4) / 255;
    };
    const all = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const count = (hex: string) => {
      const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
      let n = 0;
      for (let i = 0; i < all.length; i += 4) if (all[i] === r && all[i + 1] === g && all[i + 2] === b) n++;
      return n;
    };
    return {
      background: mean(canvas.width - 60, Math.floor(canvas.height * 0.3), 40, Math.floor(canvas.height * 0.2)),
      ruler: mean(2, Math.floor(canvas.height * 0.3), 16, Math.floor(canvas.height * 0.3)),
      lightWall: count(lightWall), darkWall: count(darkWall),
    };
  }, [LIGHT_CANVAS.wallFill, DARK_CANVAS.wallFill] as const);
}

async function expectLight(page: Page) {
  await expect.poll(async () => { const look = await planLook(page); return look.background > 0.85 && look.ruler > 0.8 && look.lightWall > 300 && look.darkWall === 0; }).toBe(true);
  await expect.poll(() => brightness(page, 'Floor plan minimap')).toBeGreaterThan(0.6);
}

async function expectDark(page: Page) {
  // Dark background and rulers, and walls drawn light on it instead of dark on dark.
  await expect.poll(async () => { const look = await planLook(page); return look.background < 0.15 && look.ruler < 0.25 && look.darkWall > 300 && look.lightWall === 0; }).toBe(true);
  await expect.poll(() => brightness(page, 'Floor plan minimap')).toBeLessThan(0.35);
}

async function chooseTheme(page: Page, theme: 'Light' | 'Dark' | 'System') {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Settings', exact: true });
  await settings.getByRole('button', { name: 'Appearance', exact: true }).click();
  await settings.getByRole('button', { name: theme }).click();
  await page.keyboard.press('Escape');
  await expect(settings).toBeHidden();
}

/** Selects the wall under the first wall-coloured pixel of the plan and opens its elevation. */
async function openElevation(page: Page, wallColour: string) {
  const canvas = page.locator('canvas[aria-label="Floor plan editor canvas"]');
  const spot = await canvas.evaluate((element: HTMLCanvasElement, hex) => {
    const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    // A row through the room, away from the door and window that sit at the middle of their walls.
    const y = Math.floor(element.height * 0.42), row = element.getContext('2d')!.getImageData(0, y, element.width, 1).data;
    for (let x = 30; x < element.width - 3; x++) if ([0, 1, 2].every(d => row[(x + d) * 4] === r && row[(x + d) * 4 + 1] === g && row[(x + d) * 4 + 2] === b)) return { x: x + 1, y };
    return null;
  }, wallColour);
  expect(spot).not.toBeNull();
  const box = (await canvas.boundingBox())!;
  await page.mouse.click(box.x + spot!.x, box.y + spot!.y);
  await page.locator('[data-plan-properties]').getByRole('button', { name: 'Elevation', exact: true }).click();
  await expect(page.locator('canvas[aria-label="Wall elevation editor canvas"]')).toBeVisible();
}

/** Brightness of the wall face, which fills the middle of the elevation canvas. */
const elevationFace = (page: Page) => brightness(page, 'Wall elevation editor canvas', [0.45, 0.45, 0.1, 0.1]);

async function closeElevation(page: Page) {
  const save = page.getByRole('button', { name: 'Save', exact: true });
  await save.press('Escape');
  await expect(page.locator('canvas[aria-label="Wall elevation editor canvas"]')).toBeHidden();
  await save.press('Escape');
  await expect(page.locator('[data-plan-properties]')).toBeHidden();
}

test('the plan canvas, rulers, mini-map and elevation are dark in dark mode, light in light mode, and redraw when the theme changes', async ({ page, context }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ colorScheme: 'light' });
  await openPlan(page);
  await expectLight(page);
  await openElevation(page, LIGHT_CANVAS.wallFill);
  await expect.poll(() => elevationFace(page)).toBeGreaterThan(0.8);
  await closeElevation(page);

  // Preference is System: the operating system turns dark while the editor is open.
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  await expectDark(page);
  await openElevation(page, DARK_CANVAS.wallFill);
  await expect.poll(() => elevationFace(page)).toBeLessThan(0.3);
  await closeElevation(page);

  // Settings → Appearance.
  await chooseTheme(page, 'Light');
  await expectLight(page);

  // Another tab of the app chooses Dark.
  const other = await context.newPage();
  await other.emulateMedia({ colorScheme: 'light' });
  await other.goto('/editor');
  await chooseTheme(other, 'Dark');
  await expectDark(page);
  await chooseTheme(other, 'System');
  await other.close();
  // Back on System, this tab follows its own (dark) system theme again.
  await expectDark(page);
  expect(errors).toEqual([]);
});

test('exports, the print sheet and the library thumbnail are the same in dark mode as in light mode', async ({ page }) => {
  test.setTimeout(120_000);
  // Record how bright each JPEG copy of a canvas is when it is taken; the library thumbnail is the only one.
  await page.addInitScript(() => {
    const encode = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.toDataURL = function (type?: string, quality?: any) {
      if (type === 'image/jpeg') {
        const data = this.getContext('2d')!.getImageData(0, 0, this.width, this.height).data;
        let sum = 0;
        for (let i = 0; i < data.length; i += 4) sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
        ((window as any).__thumbnails ??= []).push(sum / (data.length / 4) / 255);
      }
      return encode.call(this, type, quality);
    };
  });
  await page.emulateMedia({ colorScheme: 'light' });
  await openPlan(page);
  await expectLight(page);

  async function exported(item: string) {
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: item, exact: true }).click();
    return readFile((await (await pending).path())!);
  }
  async function printSheet() {
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    await page.getByRole('button', { name: 'Print Layout', exact: true }).click();
    const sheet = page.locator('canvas[aria-label="Floor plan print preview"]');
    await expect(page.getByRole('button', { name: 'Download PDF', exact: true })).toBeEnabled();
    const image = await sheet.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL('image/png'));
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(sheet).toBeHidden();
    return image;
  }
  // DXF and PDF carry no screen colours and differ from one export to the next (handles, timestamps), so they are not compared.
  const light = { png: await exported('Export 2D as PNG'), svg: await exported('Export as SVG'), sheet: await printSheet() };
  expect(light.png.subarray(1, 4).toString()).toBe('PNG');

  await page.emulateMedia({ colorScheme: 'dark' });
  await expectDark(page);
  const dark = { png: await exported('Export 2D as PNG'), svg: await exported('Export as SVG'), sheet: await printSheet() };
  expect(dark.png.equals(light.png)).toBe(true);
  expect(dark.svg.toString()).toBe(light.svg.toString());
  expect(dark.sheet).toBe(light.sheet);

  // The library thumbnail is a copy of the plan canvas: it is taken light, and the screen is dark again afterwards.
  await page.evaluate(() => { (window as any).__thumbnails = []; });
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__thumbnails.length)).toBeGreaterThan(0);
  expect(await page.evaluate(() => (window as any).__thumbnails.at(-1))).toBeGreaterThan(0.7);
  await expectDark(page);
  await page.addInitScript(() => localStorage.setItem('hasSeenWelcome', 'true'));
  await page.goto('/');
  await expect(page.locator('img[src^="data:image/jpeg"]').first()).toBeVisible();
});

for (const visit of [
  { name: 'the system is dark', system: 'dark', saved: null, dark: true },
  { name: 'Dark is saved on a light system', system: 'light', saved: 'dark', dark: true },
  { name: 'System is saved on a dark system', system: 'dark', saved: 'system', dark: true },
  { name: 'Light is saved on a dark system', system: 'dark', saved: 'light', dark: false },
] as const) test(`the page is ${visit.dark ? 'dark' : 'light'} before the app has loaded when ${visit.name}`, async ({ page }) => {
  // The white page a dark-mode visitor saw while the app was still downloading: hold the app's scripts back for good.
  await page.route('**/_app/immutable/**', route => route.request().resourceType() === 'script' ? route.abort() : route.continue());
  await page.emulateMedia({ colorScheme: visit.system });
  await page.addInitScript((saved) => { if (saved) localStorage.setItem('o3d_theme', saved); }, visit.saved);
  for (const path of ['/', '/editor']) {
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    const html = page.locator('html');
    if (visit.dark) await expect(html).toHaveClass(/\bdark\b/); else await expect(html).not.toHaveClass(/\bdark\b/);
    // The browser paints the empty page in the colour scheme the stylesheet declares for the theme.
    await expect.poll(() => html.evaluate(element => getComputedStyle(element).colorScheme)).toBe(visit.dark ? 'dark' : 'light');
  }
});

test('in dark mode a switch shows whether it is on, and a search match in the Objects tab stays readable', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door'])));
  await page.goto('/editor');
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  /** Any CSS colour as [r, g, b]: computed colours are oklch() here. */
  const rgb = (css: string) => page.evaluate((css) => {
    const context = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d')!;
    context.fillStyle = css; context.fillRect(0, 0, 1, 1);
    return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
  }, css);
  const luminance = ([r, g, b]: number[]) => [r, g, b].map(v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a: number[], b: number[]) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);

  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Settings', exact: true });
  await settings.getByRole('button', { name: 'Appearance', exact: true }).click();
  const swap = settings.getByRole('checkbox', { name: 'Swap the mouse buttons in 3D' }), keep = settings.getByRole('checkbox', { name: 'Keep the view when changing floors' });
  await swap.check();
  await expect(keep).not.toBeChecked();
  const track = (toggle: typeof swap) => toggle.evaluate(element => getComputedStyle(element).backgroundColor);
  // The tracks were the same grey whether on or off; only the knob moved.
  await expect.poll(async () => contrast(await rgb(await track(swap)), await rgb(await track(keep)))).toBeGreaterThan(1.5);
  await swap.uncheck();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Objects', exact: true }).first().click();
  await page.getByRole('textbox', { name: 'Search furniture...' }).fill('sofa');
  const match = page.locator('mark').first();
  await expect(match).toHaveText(/sofa/i);
  const colours = await match.evaluate(element => { const style = getComputedStyle(element); return [style.color, style.backgroundColor]; });
  expect(contrast(await rgb(colours[0]), await rgb(colours[1]))).toBeGreaterThan(4.5);
});

test('the Properties panel leaves a tab behind when it closes, and stays open once asked to', async ({ page }) => {
  await openPlan(page);
  const canvas = page.locator('canvas[aria-label="Floor plan editor canvas"]');
  const properties = page.locator('[data-plan-properties]');
  const tab = page.getByRole('button', { name: 'Show properties panel', exact: true });
  const empty = page.getByRole('complementary', { name: 'Properties', exact: true });
  const widthBefore = (await canvas.boundingBox())!.width;

  // Nothing selected: the panel is closed, as before, but its tab says where it is. The tab overlays the canvas.
  await expect(properties).toBeHidden();
  await expect(tab).toBeVisible();
  await expect(empty).toBeHidden();
  expect((await canvas.boundingBox())!.width).toBe(widthBefore);

  // What the reporter did: select something (the panel opens), then deselect (it closes).
  const save = page.getByRole('button', { name: 'Save', exact: true });
  await page.mouse.click(...(await noteSpot(page)));
  await expect(properties).toBeVisible();
  await expect(tab).toBeHidden();
  await save.press('Escape');
  await expect(properties).toBeHidden();
  await expect(tab).toBeVisible();

  // The tab brings the panel back, empty, saying what to do.
  await tab.click();
  await expect(empty).toBeVisible();
  await expect(empty).toContainText('Nothing is selected');
  await expect(empty).toContainText('Click a wall, door, window, room or object');
  await expect(tab).toBeHidden();

  // Selecting swaps in the properties; deselecting no longer closes the panel.
  await page.mouse.click(...(await noteSpot(page)));
  await expect(properties).toBeVisible();
  await expect(empty).toBeHidden();
  await save.press('Escape');
  await expect(properties).toBeHidden();
  await expect(empty).toBeVisible();

  // The choice is remembered.
  await page.reload();
  await expect(empty).toBeVisible();

  // Hiding it returns to the tab.
  await empty.getByRole('button', { name: 'Hide properties panel', exact: true }).click();
  await expect(empty).toBeHidden();
  await expect(tab).toBeVisible();
  await page.reload();
  await expect(tab).toBeVisible();
  await expect(empty).toBeHidden();
});

/** Page position of the plan's text note, once the imported plan has been fitted to the canvas. */
async function noteSpot(page: Page): Promise<[number, number]> {
  // The note is 80 cm above the centre of the 600 × 400 cm room, so the fitted view puts it near the middle of the
  // canvas: find its ink there rather than trusting a position read before the fit.
  const canvas = page.locator('canvas[aria-label="Floor plan editor canvas"]');
  let spot: { x: number; y: number } | null = null;
  await expect.poll(async () => {
    spot = await canvas.evaluate((element: HTMLCanvasElement) => {
      const size = 320, left = Math.floor(element.width / 2 - size / 2), top = Math.floor(element.height / 2 - size / 2);
      const data = element.getContext('2d')!.getImageData(left, top, size, size).data;
      let sx = 0, sy = 0, n = 0;
      // The note's default colour, #1e293b, as drawn on the light canvas.
      for (let i = 0; i < data.length; i += 4) if (data[i] === 0x1e && data[i + 1] === 0x29 && data[i + 2] === 0x3b) { sx += (i / 4) % size; sy += Math.floor(i / 4 / size); n++; }
      return n > 20 ? { x: left + sx / n, y: top + sy / n } : null;
    });
    return spot !== null;
  }).toBe(true);
  const box = (await canvas.boundingBox())!;
  return [box.x + spot!.x, box.y + spot!.y];
}

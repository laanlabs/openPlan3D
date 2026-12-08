import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Upstream issue #174, point 5: "Could not draw without a mouse, and a screen reader heard nothing when the plan
// changed." With a drawing or placing tool the arrow keys move a keyboard cursor and Enter does what a click would;
// every change is read out by the editor's live region.

async function openEditor(page: Page, theme?: 'dark') {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(theme => {
    localStorage.setItem('hasSeenWelcome', 'true');
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    if (theme) localStorage.setItem('o3d_theme', theme);
    // Colours the plan canvas strokes with, so the test can see the keyboard cursor being drawn.
    const stroke = CanvasRenderingContext2D.prototype.stroke;
    CanvasRenderingContext2D.prototype.stroke = function (...args: unknown[]) {
      if (this.canvas.getAttribute('aria-describedby') === 'plan-keyboard-help') ((window as any).__strokes ??= new Set<string>()).add(String(this.strokeStyle));
      return (stroke as (...rest: unknown[]) => void).apply(this, args);
    };
  }, theme);
  await page.goto('/editor');
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeVisible();
  const canvas = page.getByLabel('Floor plan editor canvas', { exact: true });
  await expect(canvas).toBeVisible();
  return { canvas, said: page.locator('[data-live-announcer]'), errors };
}

/** The saved floor, fetched with the keyboard only. */
async function exported(page: Page) {
  await page.getByRole('button', { name: 'Export', exact: true }).press('Enter');
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).press('Enter');
  return JSON.parse(await readFile((await (await pending).path())!, 'utf8')).floors[0];
}

/** Colours the plan was stroked with while `action` ran and in the frames it caused. */
async function strokes(page: Page, action: () => Promise<void>): Promise<string[]> {
  await page.evaluate(() => { (window as any).__strokes = new Set<string>(); });
  await action();
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  return page.evaluate(() => [...(window as any).__strokes]);
}

const press = async (page: Page, ...keys: string[]) => { for (const key of keys) await page.keyboard.press(key); };

test('a wall, a door and a sofa are drawn and placed with the keyboard alone, and each change is announced', async ({ page, browserName }) => {
  test.setTimeout(120_000);
  const { canvas, said, errors } = await openEditor(page);

  // The plan is in the tab order, with a name and instructions. Tab pressed on a control moves focus as usual
  // (pressed on the page or the plan itself it is the 2D/3D shortcut), so start from the control before the plan.
  await expect(canvas).toHaveAttribute('tabindex', '0');
  await expect(canvas).toHaveAccessibleDescription(/arrow keys move a cursor, Enter places at the cursor/);
  await page.evaluate(() => {
    const plan = document.querySelector('canvas[aria-describedby="plan-keyboard-help"]')!;
    const before = [...document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [tabindex]')].filter(element =>
      element.tabIndex >= 0 && !(element as HTMLButtonElement).disabled && element.getClientRects().length > 0
      && (element.compareDocumentPosition(plan) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0);
    before[before.length - 1].focus();
  });
  // macOS WebKit uses Option+Tab to include buttons when full keyboard access is off.
  await page.keyboard.press(browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab');
  await expect(canvas).toBeFocused();

  // W: the wall tool. The first arrow shows the cursor at the centre of the view; the next ones move it by the grid step.
  await page.keyboard.press('w');
  await expect(said).toHaveText(/^Tool: Draw Wall/);
  expect(await strokes(page, () => page.keyboard.press('ArrowRight'))).toContain('#be123c');
  await expect(said).toHaveText(/^x 0 cm, y 0 cm/);
  await press(page, 'ArrowDown', 'ArrowRight', 'ArrowRight');
  await expect(said).toHaveText(/^x 50 cm, y 25 cm/);
  await page.keyboard.press('Shift+ArrowRight');
  await expect(said).toHaveText(/^x 1 m, y 25 cm/);
  await page.keyboard.press('Shift+ArrowLeft');
  await press(page, 'ArrowRight', 'ArrowRight');
  await expect(said).toHaveText(/^x 50 cm, y 25 cm/);

  // Enter starts the wall there; a typed length and Enter finish it, along the last arrow pressed.
  await page.keyboard.press('Enter');
  await expect(said).toHaveText(/^First point, x 50 cm, y 25 cm/);
  await page.keyboard.type('320');
  await page.keyboard.press('Enter');
  await expect(said).toHaveText(/^Wall added, 3\.2 m/);
  // The first Escape ends the chain and keeps the tool; the second leaves the tool.
  await page.keyboard.press('Escape');
  await expect(said).toHaveText(/^Drawing ended/);
  await page.keyboard.press('Escape');
  await expect(said).toHaveText(/^Tool: Select/);
  const drawn = await exported(page);
  expect(drawn.walls).toHaveLength(1);
  expect(drawn.walls[0].start).toEqual({ x: 50, y: 25 });
  expect(drawn.walls[0].end).toEqual({ x: 370, y: 25 });

  // D: the door tool, pressed with focus on a toolbar button. The first arrow brings focus to the plan and the
  // cursor back, on the nearest wall; it slides along the wall and Enter places the door.
  await page.getByRole('button', { name: 'Save', exact: true }).press('d');
  await expect(said).toHaveText(/^Tool: Door/);
  await page.keyboard.press('ArrowLeft');
  await expect(said).toHaveText(/^On wall, 2\.88 m of 3\.2 m/);
  await expect(canvas).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(said).toHaveText(/^On wall, 2\.63 m of 3\.2 m/);
  // No wall lies above this one: the cursor stays.
  await page.keyboard.press('ArrowUp');
  await expect(said).toHaveText(/^On wall, 2\.63 m of 3\.2 m/);
  await page.keyboard.press('Enter');
  await expect(said).toHaveText(/^Door added to wall\. Tool: Select\./);
  const withDoor = await exported(page);
  expect(withDoor.doors).toHaveLength(1);
  expect(withDoor.doors[0].wallId).toBe(withDoor.walls[0].id);
  expect(withDoor.doors[0].position).toBeCloseTo(263 / 320, 6);

  // A sofa chosen in the Objects panel with Enter. The list keeps focus (its arrows walk the list), F6 moves it
  // to the plan, where the arrows and Enter place the sofa.
  await page.getByRole('button', { name: 'Objects', exact: true }).press('Enter');
  await page.getByRole('button', { name: /^Sofa(?: Sofa)?(?: 200×90cm)?$/ }).first().press('Enter');
  await expect(said).toHaveText(/^Placing: Sofa/);
  await expect(canvas).not.toBeFocused();
  await page.keyboard.press('F6');
  await expect(canvas).toBeFocused();
  await press(page, 'ArrowRight', 'ArrowRight', 'Shift+ArrowDown', 'Shift+ArrowDown', 'Shift+ArrowDown');
  expect(errors).toEqual([]);
  await expect(said).toHaveText(/^x 3\.25 m, y 3 m/);
  await page.keyboard.press('Enter');
  await expect(said).toHaveText(/^Sofa added/);
  const furnished = await exported(page);
  expect(furnished.furniture).toHaveLength(1);
  expect(furnished.furniture[0]).toMatchObject({ catalogId: 'sofa', position: { x: 325, y: 300 } });

  // Undo is announced with the name of the step, and takes the sofa away again.
  await page.keyboard.press('F6');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(said).toHaveText(/^Undone: Placed furniture/);
  await page.keyboard.press('Escape');
  const undone = await exported(page);
  expect(undone.furniture).toHaveLength(0);
  expect(undone.doors).toHaveLength(1);

  // With no tool the arrow keys still move the selection by an exact step (tests/browser/nudge.spec.ts).
  await page.keyboard.press('F6');
  await page.keyboard.press('ControlOrMeta+a');
  await expect(said).toHaveText(/^2 elements selected/);
  await page.keyboard.press('ArrowRight');
  await expect(said).toHaveText(/^Moved 1 cm right/);
  await page.keyboard.press('Delete');
  await expect(said).toHaveText(/^Wall deleted/);
  expect((await exported(page)).walls).toHaveLength(0);
  expect(errors).toEqual([]);
});

test('the pointer and the keyboard cursor take turns, and keys typed into a field never reach the plan', async ({ page }) => {
  const { canvas, said, errors } = await openEditor(page, 'dark');
  await canvas.focus();
  await press(page, 'w', 'ArrowRight', 'ArrowRight');
  // The crosshair takes its colour from the canvas palette: the dark theme's here.
  expect(await strokes(page, () => page.keyboard.press('ArrowRight'))).toContain('#fda4af');
  await expect(said).toHaveText(/^x 50 cm, y 0 cm/);

  // Moving the mouse hides the cursor; the next arrow brings it back where it stood, without moving it.
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + 300, box.y + 300);
  expect(await strokes(page, () => page.mouse.move(box.x + 320, box.y + 310))).not.toContain('#fda4af');
  expect(await strokes(page, () => page.keyboard.press('ArrowDown'))).toContain('#fda4af');
  await expect(said).toHaveText(/^x 50 cm, y 0 cm/);
  await page.keyboard.press('ArrowDown');
  await expect(said).toHaveText(/^x 50 cm, y 25 cm/);

  // Alt steps by 1 cm and is exact: the wall starts off the grid.
  await page.keyboard.press('Alt+ArrowRight');
  await expect(said).toHaveText(/^x 51 cm, y 25 cm/);
  await page.keyboard.press('Enter');
  await expect(said).toHaveText(/^First point, x 51 cm, y 25 cm/);
  // Without a typed length Enter sets the next point at the cursor; Space does the same.
  await press(page, 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight');
  await expect(said).toHaveText(/^x 1\.75 m, y 25 cm/);
  await page.keyboard.press('Enter');
  await expect(said).toHaveText(/^Wall added, 1\.24 m/);
  await press(page, 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown');
  await page.keyboard.press('Space');
  await expect(said).toHaveText(/^Wall added, 1 m/);

  // Typing in a text field: W, the arrows and Enter stay in the field.
  await page.getByRole('button', { name: 'Objects', exact: true }).click();
  const search = page.getByRole('textbox', { name: 'Search furniture...', exact: true });
  await search.fill('');
  await search.pressSequentially('wd');
  await press(page, 'ArrowLeft', 'ArrowUp', 'Enter');
  await expect(search).toHaveValue('wd');
  await expect(search).toBeFocused();
  await expect(said).not.toHaveText(/Tool: Door|^x /);

  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  const floor = JSON.parse(await readFile((await (await pending).path())!, 'utf8')).floors[0];
  expect(floor.walls.map((wall: { start: unknown; end: unknown }) => [wall.start, wall.end])).toEqual([
    [{ x: 51, y: 25 }, { x: 175, y: 25 }],
    [{ x: 175, y: 25 }, { x: 175, y: 125 }],
  ]);
  expect(floor.doors).toHaveLength(0);
  expect(errors).toEqual([]);
});

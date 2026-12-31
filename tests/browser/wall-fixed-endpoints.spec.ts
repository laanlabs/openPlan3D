import { expect, test, type Page } from '@playwright/test';
import { elementRow, unfoldElementList } from './helpers/element-list';
import { resolve } from 'node:path';

// A selected wall marks its two ends A (start) and B (end), with the fixed end on the green badge
// and the moving end on the blue one. Before, these marks only appeared while a laser meter was
// active and the Keep fixed choice was local to the wall panel, so the wall itself never showed
// which end the user had chosen. The marks are canvas drawings: record them as they are drawn.
type Spot = { x: number; y: number };
type EndLabel = Spot & { text: string };
type Badge = Spot & { color: string };

const drawn = (page: Page) => page.evaluate(() => {
  const w = window as any;
  return { labels: (w.__wallEndLabels ?? []) as EndLabel[], badges: (w.__wallEndBadges ?? []) as Badge[] };
});
const label = async (page: Page, text: string) => (await drawn(page)).labels.find(item => item.text === text);
const hasBadge = async (page: Page, color: string, at: Spot | undefined) => !!at && (await drawn(page)).badges
  .some(badge => badge.color === color && Math.hypot(badge.x - at.x, badge.y - at.y) < 2);

test('a selected wall marks its A and B ends and puts the fixed badge on the Keep fixed end', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    const proto = CanvasRenderingContext2D.prototype;
    const plan = (context: CanvasRenderingContext2D) => context.canvas.getAttribute('aria-label') === 'Floor plan editor canvas';
    const { clearRect, fillText, beginPath, arc, fill } = proto;
    // The centre of the last full circle in the current path: only a badge circle is filled straight after an arc.
    const circles = new WeakMap<CanvasRenderingContext2D, Spot | null>();
    proto.clearRect = function (x, y, width, height) {
      if (plan(this) && x === 0 && y === 0) {
        (window as any).__wallEndLabels = [];
        (window as any).__wallEndBadges = [];
      }
      return clearRect.call(this, x, y, width, height);
    };
    proto.beginPath = function () {
      if (plan(this)) circles.set(this, null);
      return beginPath.call(this);
    };
    proto.arc = function (x, y, radius, start, end, counterclockwise) {
      if (plan(this)) circles.set(this, { x, y });
      return arc.call(this, x, y, radius, start, end, counterclockwise);
    };
    proto.fill = function (...args: unknown[]) {
      const centre = circles.get(this);
      if (plan(this) && centre && (this.fillStyle === '#10b981' || this.fillStyle === '#2563eb')) {
        const p = new DOMPoint(centre.x, centre.y).matrixTransform(this.getTransform());
        ((window as any).__wallEndBadges ??= []).push({ color: String(this.fillStyle), x: p.x, y: p.y });
      }
      return (fill as (...a: unknown[]) => void).apply(this, args);
    };
    proto.fillText = function (text, x, y, maxWidth) {
      if (plan(this) && (text === 'A' || text === 'B') && this.fillStyle === '#ffffff' && this.font === 'bold 10px sans-serif') {
        const p = new DOMPoint(x, y).matrixTransform(this.getTransform());
        ((window as any).__wallEndLabels ??= []).push({ text: String(text), x: p.x, y: p.y });
      }
      return maxWidth === undefined ? fillText.call(this, text, x, y) : fillText.call(this, text, x, y, maxWidth);
    };
  });

  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles(resolve('tests/fixtures/connected-dimensions.openplan.json'));
  await expect(page.getByRole('application')).toContainText('1 room');
  await page.getByRole('button', { name: 'Save', exact: true }).press('l');
  await unfoldElementList(page);
  await elementRow(page, 'walls', 0).click();
  await expect(page.getByLabel('Length (cm)', { exact: true })).toHaveValue('600.5');
  // Fit the room so both ends of the 6 m top wall are on the canvas: the labels sit on the ends.
  await page.getByTitle('Show whole plan (F)', { exact: true }).first().press('Enter');
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));

  await expect.poll(async () => (await drawn(page)).labels.map(item => item.text).sort().join('')).toBe('AB');
  const start = await label(page, 'A'), end = await label(page, 'B');
  expect(start!.x).toBeLessThan(end!.x);
  expect(start!.y).toBeCloseTo(end!.y, 1);
  // Start (A) is fixed: its badge is green, the end (B) carries the blue moving badge.
  await expect.poll(() => hasBadge(page, '#10b981', start)).toBe(true);
  await expect.poll(() => hasBadge(page, '#2563eb', end)).toBe(true);

  await page.getByRole('combobox', { name: 'Keep fixed', exact: true }).selectOption('end');
  // Same labels on the same ends, but now the end (B) is fixed: the green badge moves there and A moves.
  await expect.poll(() => hasBadge(page, '#10b981', end)).toBe(true);
  await expect.poll(() => hasBadge(page, '#2563eb', start)).toBe(true);
  const startAfter = await label(page, 'A'), endAfter = await label(page, 'B');
  expect(startAfter!.x).toBeCloseTo(start!.x, 1);
  expect(endAfter!.x).toBeCloseTo(end!.x, 1);
  expect(errors).toEqual([]);
});

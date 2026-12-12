import { expect, test, type Page } from '@playwright/test';
import { elementRow, unfoldElementList } from './helpers/element-list';
import { readFile } from 'node:fs/promises';

// Issue #184: in Edge to edge mode the two distance lines of a selected door or window were drawn on
// the wall's centre line. At a corner the centre line carries on into the next wall, so a line
// looked as if it measured to the middle of that wall. They now lie on the face that looks into the
// room when the wall has a room on one side only, with a mark across the wall where each ends.

const wall = (id: string, x1: number, y1: number, x2: number, y2: number, thickness: number) =>
  ({ id, start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness, height: 250, color: '#eeeeee' });
type Spot = { x: number; y: number };
type Segment = [Spot, Spot];
type Drawn = { lines: Segment[]; marks: Segment[]; pills: (Spot & { text: string })[] };

async function measureWalls(page: Page, mode: 'Centerline' | 'Edge to edge') {
  await page.getByTitle('Settings', { exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Dimensions', exact: true }).click();
  await dialog.getByRole('button', { name: mode, exact: true }).click();
  await page.getByRole('button', { name: 'Close settings', exact: true }).click();
}

/** What the last drawing of the plan canvas held, in canvas pixels: the dashed blue distance lines,
 * the solid blue straight marks and the white-on-blue labels. */
const drawn = (page: Page) => page.evaluate(() => (window as any).__drawn as Drawn);

test('distance lines of a door or window lie on the room-side face in Edge to edge mode', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    const proto = CanvasRenderingContext2D.prototype;
    const plan = (context: CanvasRenderingContext2D) => context.canvas.getAttribute('aria-label') === 'Floor plan editor canvas';
    const paths = new WeakMap<CanvasRenderingContext2D, { at: { x: number; y: number } | null; segments: unknown[] }>();
    const path = (context: CanvasRenderingContext2D) => paths.get(context) ?? paths.set(context, { at: null, segments: [] }).get(context)!;
    const spot = (context: CanvasRenderingContext2D, x: number, y: number) => { const p = new DOMPoint(x, y).matrixTransform(context.getTransform()); return { x: p.x, y: p.y }; };
    const fresh = () => ({ lines: [], marks: [], pills: [] });
    const { clearRect, beginPath, moveTo, lineTo, stroke, fillText } = proto;
    proto.clearRect = function (x, y, w, h) {
      if (plan(this) && x === 0 && y === 0) (window as any).__drawn = fresh();
      return clearRect.call(this, x, y, w, h);
    };
    proto.beginPath = function () { if (plan(this)) paths.set(this, { at: null, segments: [] }); return beginPath.call(this); };
    proto.moveTo = function (x, y) { if (plan(this)) path(this).at = spot(this, x, y); return moveTo.call(this, x, y); };
    proto.lineTo = function (x, y) {
      if (plan(this)) { const p = path(this), to = spot(this, x, y); if (p.at) p.segments.push([p.at, to]); p.at = to; }
      return lineTo.call(this, x, y);
    };
    proto.stroke = function (...args: unknown[]) {
      if (plan(this) && this.strokeStyle === '#3b82f6' && path(this).segments.length === 1) {
        const dash = this.getLineDash(), record = ((window as any).__drawn ??= fresh());
        if (dash.length === 2 && dash[0] === 3 && dash[1] === 3) record.lines.push(path(this).segments[0]);
        else if (dash.length === 0) record.marks.push(path(this).segments[0]);
      }
      return (stroke as (...a: unknown[]) => void).apply(this, args);
    };
    proto.fillText = function (text, x, y, maxWidth) {
      if (plan(this) && this.fillStyle === '#ffffff' && /^[\d.]+px sans-serif$/.test(this.font)) ((window as any).__drawn ??= fresh()).pills.push({ text: String(text), ...spot(this, x, y) });
      return maxWidth === undefined ? fillText.call(this, text, x, y) : fillText.call(this, text, x, y, maxWidth);
    };
  });

  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8')), floor = plan.floors[0];
  for (const key of ['rooms', 'furniture', 'stairs', 'columns', 'guides', 'textAnnotations', 'measurements', 'annotations']) floor[key] = [];
  // Two rooms side by side, 6 m x 4 m outside: 20 cm outer walls (30 cm on the left), a 10 cm
  // partition at x = 3 m, and a wall that stands on its own to the right of the house.
  floor.walls = [wall('top', 0, 0, 600, 0, 20), wall('right', 600, 0, 600, 400, 20), wall('bottom', 600, 400, 0, 400, 20),
    wall('left', 0, 400, 0, 0, 30), wall('partition', 300, 0, 300, 400, 10), wall('alone', 700, 100, 700, 300, 20)];
  floor.doors = [
    // Near the top-left corner: 25 cm from the left wall's face, 1.75 m from the partition's face.
    { id: 'corner-door', wallId: 'top', position: 80 / 600, width: 80, height: 210, type: 'single', swingDirection: 'left', opensInward: true },
    { id: 'partition-door', wallId: 'partition', position: 0.5, width: 80, height: 210, type: 'single', swingDirection: 'left', opensInward: true },
  ];
  floor.windows = [
    // The bottom wall runs right to left, so its room is on the other side of its direction.
    { id: 'bottom-window', wallId: 'bottom', position: 100 / 600, width: 100, height: 120, sillHeight: 90, type: 'standard' },
    { id: 'alone-window', wallId: 'alone', position: 0.5, width: 60, height: 120, sillHeight: 90, type: 'standard' },
  ];

  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'corner-door.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).press('l'); await unfoldElementList(page);

  // The view, read from the Centerline drawing: there the two lines run from the corner door's
  // centre (80, 0) to the wall's end points (0, 0) and (600, 0).
  await elementRow(page, 'doors', 0).click();
  await expect(page.getByRole('spinbutton', { name: 'Distance from A (cm)', exact: true })).toHaveValue('80');
  let view = { scale: 1, x: 0, y: 0 };
  await expect.poll(async () => {
    const { lines } = await drawn(page);
    if (lines.length !== 2) return 'lines: ' + lines.length;
    const [[centre, a], [, b]] = lines, scale = (b.x - a.x) / 600;
    const next = { scale, x: a.x, y: a.y }, same = Math.abs(next.scale - view.scale) < 1e-6 && Math.abs(next.x - view.x) < 1e-6 && Math.abs(next.y - view.y) < 1e-6;
    view = next;
    // Read twice the same, so the plan has been fitted to the canvas and is at rest.
    return same && scale > 0.2 && Math.abs(centre.x - (a.x + 80 * scale)) < 0.01 && Math.abs(a.y - b.y) < 0.01 ? 'at rest' : 'moving';
  }).toBe('at rest');
  const world = (p: Spot): Spot => ({ x: (p.x - view.x) / view.scale, y: (p.y - view.y) / view.scale });
  const round = (p: Spot) => ({ x: Math.round(p.x * 10) / 10 + 0, y: Math.round(p.y * 10) / 10 + 0 });
  /** Segments in plan centimetres, each from its smaller end, sorted: the order of drawing does not matter. */
  const inPlan = (segments: Segment[]) => segments.map(s => s.map(p => round(world(p))).sort((p, q) => p.x - q.x || p.y - q.y)).sort((s, t) => s[0].x - t[0].x || s[0].y - t[0].y);
  const picture = async () => { const d = await drawn(page); return { lines: inPlan(d.lines), marks: inPlan(d.marks), labels: d.pills.map(p => p.text).sort() }; };
  const labelAt = async (text: string) => { const pill = (await drawn(page)).pills.find(p => p.text === text)!; return { plan: world(pill), pixels: pill }; };
  const centreline = { lines: [[{ x: 0, y: 0 }, { x: 80, y: 0 }], [{ x: 80, y: 0 }, { x: 600, y: 0 }]], marks: [], labels: ['5.2 m', '80 cm'] };
  expect(await picture()).toEqual(centreline);

  // Edge to edge, outer wall: both lines on the face that looks into the room (y = +10, the wall is
  // 20 cm thick and the room is below it), a mark across the wall at the left wall's face (x = 15)
  // and at the partition's (x = 295).
  await measureWalls(page, 'Edge to edge');
  const fromA = page.getByRole('spinbutton', { name: 'Distance from A, edge to edge (cm)', exact: true });
  await expect(fromA).toHaveValue('25');
  await expect.poll(picture).toEqual({
    lines: [[{ x: 15, y: 10 }, { x: 40, y: 10 }], [{ x: 120, y: 10 }, { x: 295, y: 10 }]],
    marks: [[{ x: 15, y: -10 }, { x: 15, y: 10 }], [{ x: 295, y: -10 }, { x: 295, y: 10 }]],
    labels: ['1.75 m', '25 cm'],
  });
  // The labels sit just inside the room: past the face, by less than their own height and a little.
  for (const [text, x] of [['25 cm', 27.5], ['1.75 m', 207.5]] as const) {
    const label = await labelAt(text), inside = (label.plan.y - 10) * view.scale;
    expect(label.plan.x).toBeCloseTo(x, 1);
    expect(inside).toBeGreaterThan(8);
    expect(inside).toBeLessThan(24);
  }

  // The distance is still typed in Properties, and the lines and labels follow; one undo step.
  await fromA.fill('60');
  await fromA.press('Tab');
  await expect.poll(picture).toEqual({
    lines: [[{ x: 15, y: 10 }, { x: 75, y: 10 }], [{ x: 155, y: 10 }, { x: 295, y: 10 }]],
    marks: [[{ x: 15, y: -10 }, { x: 15, y: 10 }], [{ x: 295, y: -10 }, { x: 295, y: 10 }]],
    labels: ['1.4 m', '60 cm'],
  });
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(fromA).toHaveValue('25');
  await expect.poll(async () => (await picture()).labels).toEqual(['1.75 m', '25 cm']);

  // A window in the bottom wall, which is drawn right to left: its room is above it, at y = 390.
  await elementRow(page, 'windows', 0).click();
  await expect(fromA).toHaveValue('40');
  await expect.poll(picture).toEqual({
    lines: [[{ x: 305, y: 390 }, { x: 450, y: 390 }], [{ x: 550, y: 390 }, { x: 590, y: 390 }]],
    marks: [[{ x: 305, y: 390 }, { x: 305, y: 410 }], [{ x: 590, y: 390 }, { x: 590, y: 410 }]],
    labels: ['1.45 m', '40 cm'],
  });
  expect((await labelAt('40 cm')).plan.y).toBeLessThan(390);

  // A door in the partition, a room on each side: the lines stay on the centre line, with marks.
  await elementRow(page, 'doors', 1).click();
  await expect(fromA).toHaveValue('150');
  await expect.poll(picture).toEqual({
    lines: [[{ x: 300, y: 10 }, { x: 300, y: 160 }], [{ x: 300, y: 240 }, { x: 300, y: 390 }]],
    marks: [[{ x: 295, y: 10 }, { x: 305, y: 10 }], [{ x: 295, y: 390 }, { x: 305, y: 390 }]],
    labels: ['1.5 m', '1.5 m'],
  });
  expect((await labelAt('1.5 m')).plan.x).toBeCloseTo(300, 1);

  // A wall with no room on either side: centre line, with marks at the wall's two ends.
  await elementRow(page, 'windows', 1).click();
  await expect(fromA).toHaveValue('70');
  await expect.poll(picture).toEqual({
    lines: [[{ x: 700, y: 100 }, { x: 700, y: 170 }], [{ x: 700, y: 230 }, { x: 700, y: 300 }]],
    marks: [[{ x: 690, y: 100 }, { x: 710, y: 100 }], [{ x: 690, y: 300 }, { x: 710, y: 300 }]],
    labels: ['70 cm', '70 cm'],
  });

  // Centerline again: exactly the drawing from before, no marks.
  await elementRow(page, 'doors', 0).click();
  await measureWalls(page, 'Centerline');
  await expect(page.getByRole('spinbutton', { name: 'Distance from A (cm)', exact: true })).toHaveValue('80');
  await expect.poll(picture).toEqual(centreline);
  const label = await labelAt('80 cm');
  expect(label.plan.x).toBeCloseTo(40, 1);
  expect(label.plan.y).toBeCloseTo(0, 1);
  expect(errors).toEqual([]);
});

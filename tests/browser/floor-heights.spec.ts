import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { elementRow, unfoldElementList } from './helpers/element-list';

// Refs #174, point 3: "heights were spread over several places, and Elevation read like a height while it is
// the level of the floor". Settings → Project → Heights is the one place: per floor the floor level, the wall
// height and the slab thickness, each with a line saying what it means.

const wall = (id: string, x1: number, y1: number, x2: number, y2: number, over: object = {}) =>
  ({ id, start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 15, height: 250, startHeight: 250, endHeight: 250, color: '#444444', ...over });
/** A ground floor whose walls are 250 cm, one of them sloping from 240 to 280 cm, and an attic without walls. */
const plan = {
  id: 'floor-heights-plan', name: 'Heights plan', activeFloorId: 'ground',
  floors: [
    { id: 'ground', name: 'Ground Floor', level: 0, rooms: [],
      walls: [wall('a', 0, 0, 400, 0), wall('b', 400, 0, 400, 300), wall('c', 400, 300, 0, 300, { height: 280, startHeight: 240, endHeight: 280 }), wall('d', 0, 300, 0, 0)] },
    { id: 'attic', name: 'Attic', level: 1, rooms: [], walls: [] },
  ],
};
type SavedWall = { id: string; height: number; startHeight: number; endHeight: number };

async function exportedWalls(page: Page): Promise<SavedWall[]> {
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  return JSON.parse(await readFile((await (await pending).path())!, 'utf8')).floors[0].walls;
}
const heightsOf = (walls: SavedWall[]) => walls.map(w => [w.height, w.startHeight, w.endHeight]);

test('Heights in Settings is the one place for a floor\'s level, wall height and slab thickness', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door'])));
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();
  const original = heightsOf(await exportedWalls(page));
  expect(original).toEqual([[250, 250, 250], [250, 250, 250], [280, 240, 280], [250, 250, 250]]);

  const settings = page.getByRole('button', { name: 'Settings', exact: true }), close = page.getByRole('button', { name: 'Close settings', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Settings', exact: true });
  await settings.click();
  const heights = dialog.getByRole('region', { name: 'Heights', exact: true });
  await expect(heights.getByRole('heading', { name: 'Heights', exact: true })).toBeVisible();
  await expect(heights).toContainText('The heights of each floor are set here. A single wall can still be changed in its properties.');
  // The word for the floor's level is no longer the name of the wall view.
  await expect(dialog.getByText(/elevation/i)).toHaveCount(0);

  // Three fields per floor, each with its own line of help.
  const ground = heights.getByRole('group', { name: 'Ground Floor', exact: true }), attic = heights.getByRole('group', { name: 'Attic', exact: true });
  const field = (floor: typeof ground, name: string) => floor.getByRole('spinbutton', { name, exact: true });
  await expect(ground.getByRole('spinbutton')).toHaveCount(3);
  await expect(field(ground, 'Floor level (cm)')).toHaveValue('0');
  await expect(field(ground, 'Floor level (cm)')).toHaveAccessibleDescription('How high this floor\'s surface is above the ground: 0 for the ground floor, negative for a basement.');
  await expect(field(attic, 'Floor level (cm)')).toHaveValue('300');
  await expect(field(ground, 'Slab thickness (cm)')).toHaveValue('5');
  await expect(field(ground, 'Slab thickness (cm)')).toHaveAccessibleDescription('How thick the floor under each room is. It reaches down from the floor surface.');

  // Wall height: the walls differ, and the field says how. A floor without walls has nothing to set.
  const wallHeight = field(ground, 'Wall height (cm)');
  await expect(wallHeight).toHaveValue('');
  await expect(wallHeight).toHaveAccessibleDescription('How high the walls of this floor are. A value entered here applies to all of them. The walls of this floor differ: 240–280 cm.');
  await expect(ground.getByText('The walls of this floor differ: 240–280 cm.', { exact: true })).toBeVisible();
  await expect(field(attic, 'Wall height (cm)')).toBeDisabled();
  await expect(attic.getByText('This floor has no walls yet.', { exact: true })).toBeVisible();

  // An entry that is no height changes nothing.
  await wallHeight.fill('0'); await wallHeight.press('Enter');
  await expect(wallHeight).toHaveValue('');
  // A height sets both ends of every wall of that floor.
  await wallHeight.fill('265'); await wallHeight.press('Enter');
  await expect(wallHeight).toHaveValue('265');
  await expect(ground.getByText(/The walls of this floor differ/)).toHaveCount(0);
  await close.click();
  expect(heightsOf(await exportedWalls(page))).toEqual(Array(4).fill([265, 265, 265]));
  // One Undo step takes all of it back, and Redo sets it again.
  const undo = page.getByRole('button', { name: 'Undo', exact: true }), redo = page.getByRole('button', { name: 'Redo', exact: true });
  await undo.click();
  expect(heightsOf(await exportedWalls(page))).toEqual(original);
  await redo.click();
  expect(heightsOf(await exportedWalls(page))).toEqual(Array(4).fill([265, 265, 265]));

  // A wall drawn now is as high as the walls of its floor.
  const canvas = (await page.getByLabel('Floor plan editor canvas').boundingBox())!;
  await page.getByRole('button', { name: 'Save', exact: true }).press('w');
  await page.mouse.click(canvas.x + 90, canvas.y + 90);
  await page.mouse.dblclick(canvas.x + 260, canvas.y + 90);
  await page.keyboard.press('Escape');
  const walls = await exportedWalls(page);
  expect(walls).toHaveLength(5);
  expect(heightsOf(walls.slice(4))).toEqual([[265, 265, 265]]);

  // A single wall can still be changed in its properties, which say where all heights are set.
  await page.getByRole('button', { name: 'Save', exact: true }).press('l');
  await unfoldElementList(page);
  await elementRow(page, 'walls', 0).click();
  const start = page.getByRole('spinbutton', { name: 'Start Height (cm)', exact: true });
  await expect(start).toHaveValue('265');
  await expect(start).toHaveAccessibleDescription('For this wall alone. Settings → Project → Heights sets the height of all walls of a floor.');
  await expect(page.getByText('For this wall alone. Settings → Project → Heights sets the height of all walls of a floor.', { exact: true })).toBeVisible();
  await start.fill('200'); await start.press('Tab');
  await settings.click();
  await expect(wallHeight).toHaveValue('');
  await expect(ground.getByText('The walls of this floor differ: 200–265 cm.', { exact: true })).toBeVisible();

  // The other two fields work as before, and everything survives a reload.
  await field(ground, 'Floor level (cm)').fill('-40'); await field(ground, 'Floor level (cm)').press('Tab');
  await field(ground, 'Slab thickness (cm)').fill('20'); await field(ground, 'Slab thickness (cm)').press('Tab');
  await expect(heights.getByRole('button', { name: 'Use default floor level for Attic', exact: true })).toBeDisabled();
  await expect(heights.getByRole('button', { name: 'Use default floor level for Ground Floor', exact: true })).toBeEnabled();
  await close.click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByTestId('save-state')).toHaveText(/Saved ✓/);
  await page.reload();
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();
  await settings.click();
  await expect(field(ground, 'Floor level (cm)')).toHaveValue('-40');
  await expect(field(ground, 'Slab thickness (cm)')).toHaveValue('20');
  await expect(ground.getByText('The walls of this floor differ: 200–265 cm.', { exact: true })).toBeVisible();
  await wallHeight.fill('250'); await wallHeight.press('Tab');
  await expect(wallHeight).toHaveValue('250');
  await close.click();
  expect(heightsOf(await exportedWalls(page))).toEqual(Array(5).fill([250, 250, 250]));
  expect(errors).toEqual([]);
});

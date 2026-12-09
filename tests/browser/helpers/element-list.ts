import type { Page } from '@playwright/test';

/**
 * The Element List (L) opens with its groups folded. Specs that pick an element from it call this
 * after opening the list: it unfolds every group with the list's own "Expand all" button. It does
 * nothing when the list is closed or already unfolded, so it is safe after any press of L.
 */
export async function unfoldElementList(page: Page): Promise<void> {
  const unfold = page.locator('[data-element-list] [data-unfold-all]');
  // By keyboard: on a phone the alignment toolbar of a multi-selection can lie over the list's header.
  if (await unfold.count()) await unfold.press('Enter');
}

const list = (page: Page) => page.locator('[data-element-list]');

/** Press L with nothing focused, so the key reaches the editor from any state. */
async function pressL(page: Page): Promise<void> {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press('l');
}

/** Open the Element List (L) if it is closed. Returns whether it was open already. */
export async function openElementList(page: Page): Promise<boolean> {
  if (await list(page).count()) return true;
  await pressL(page);
  await list(page).waitFor();
  return false;
}

export async function closeElementList(page: Page): Promise<void> {
  if (!(await list(page).count())) return;
  await pressL(page);
  await list(page).waitFor({ state: 'detached' });
}

/**
 * Show or hide a group ("Walls", "Text notes") or one of the "Also show" switches ("Room Labels",
 * "Automatic dimensions") by its checkbox in the Element List. The list is left as it was found,
 * so the canvas has its full width again afterwards.
 */
export async function setShown(page: Page, name: string, shown: boolean): Promise<void> {
  const wasOpen = await openElementList(page);
  await list(page).getByRole('checkbox', { name, exact: true }).setChecked(shown);
  if (!wasOpen) await closeElementList(page);
}

export type ElementGroup = 'walls' | 'doors' | 'windows' | 'furniture' | 'entourage' | 'stairs' | 'columns' | 'guides' | 'measurements' | 'annotations' | 'textAnnotations';

/**
 * A row of an unfolded group of the Element List. Rows are named by what and where the element is
 * ("Wall, Kitchen – Hall"), which depends on the rooms of the plan, so specs that only need "the
 * first wall" pick it by position: `elementRow(page, 'walls', 0)` is what used to read "Wall 1".
 * A string picks the rows whose name contains it: `elementRow(page, 'furniture', 'Armchair')`.
 */
export function elementRow(page: Page, group: ElementGroup, match: number | string) {
  const rows = page.locator(`[data-element-list] [data-element-group="${group}"] [data-element-row]`);
  return typeof match === 'number' ? rows.nth(match) : rows.filter({ hasText: match });
}

/** The row of a room in the unfolded Rooms group. Element rows carry room names too ("Door, Kitchen – Hall"), so a room is picked here. */
export function roomRow(page: Page, name: string | RegExp) {
  return page.locator('[data-element-list] #element-group-rooms').getByRole('button', { name });
}

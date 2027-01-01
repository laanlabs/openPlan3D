import { expect, test } from '@playwright/test';

for (const viewport of [{ width: 1440, height: 900 }, { width: 904, height: 883 }]) {
  test(`Settings is wide and holds AI and MCP without leaving the long scroll at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.addInitScript(() => {
      localStorage.setItem('hasSeenWelcome', 'true');
      localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    });
    await page.goto('/editor');
    if (viewport.width < 1280) await page.getByRole('button', { name: 'More actions', exact: true }).click();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Settings', exact: true });
    const panel = dialog.locator('[data-settings-dialog]');
    await expect(panel).toBeVisible();
    const box = (await panel.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(850);
    expect(box.height).toBeLessThanOrEqual(viewport.height - 16);

    // MCP moved into Settings, so the top bar no longer offers its own MCP Server panel.
    await expect(page.getByRole('button', { name: 'MCP Server', exact: true })).toHaveCount(0);
    const content = dialog.locator('[data-settings-content]');
    const fits = () => content.evaluate(element => element.scrollHeight <= element.clientHeight + 1);

    await dialog.getByRole('button', { name: 'AI', exact: true }).click();
    await expect(dialog.getByText('Gemini API Key', { exact: true })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Save OpenAI settings', exact: true })).toBeVisible();
    expect(await fits()).toBe(true);
    await page.screenshot({ path: `test-results/settings-ai-wide-${viewport.width}.png` });

    await dialog.getByRole('button', { name: 'MCP', exact: true }).click();
    await expect(dialog.getByRole('heading', { name: 'MCP Server', exact: true })).toBeVisible();
    await expect(dialog.getByRole('heading', { name: /^Available tools \(\d+\)$/ })).toBeVisible();
    await expect(dialog.getByText('Recent activity', { exact: true })).toBeVisible();
    expect(await fits()).toBe(true);
    await page.screenshot({ path: `test-results/settings-mcp-${viewport.width}.png` });
  });
}

// The dev-server reload guard (src/lib/utils/devReloadGuard.ts) cannot be covered by the browser suite, which
// serves the production build. This starts `vite dev` and, without a phone, does what a phone does when a file
// chooser puts the browser in the background: it closes the page's hot-reload socket while the server stays up.
//
//   node tooling/check-dev-reload-guard.mjs [port]        (default 5199; run after a Vite upgrade)
//
// Expected: on a host that is not this machine the page is kept and Import JSON completes; on 127.0.0.1 Vite
// reloads the page as it always has.
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const port = process.argv[2] ?? '5199';
// Chromium resolves this made-up name to this machine; Vite has to be told to answer to it.
const server = spawn('npx', ['vite', 'dev', '--port', port, '--strictPort', '--host', '127.0.0.1'],
  { env: { ...process.env, __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS: 'phone.test' }, stdio: ['ignore', 'pipe', 'inherit'] });
try {
  await new Promise((resolve, reject) => {
    server.stdout.on('data', chunk => { if (String(chunk).includes('Local:')) resolve(); });
    server.on('exit', code => reject(new Error(`vite dev exited with ${code}`)));
  });
  const plan = await readFile('tests/fixtures/connected-dimensions.openplan.json');
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP phone.test 127.0.0.1', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    for (const host of ['phone.test', '127.0.0.1']) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      const messages = []; page.on('console', message => messages.push(message.text()));
      let loads = 0; page.on('load', () => loads++);
      await page.addInitScript(() => {
        localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
        const Native = window.WebSocket; window.__sockets = [];
        window.WebSocket = class extends Native { constructor(...args) { super(...args); window.__sockets.push(this); } };
      });
      await page.goto(`http://${host}:${port}/editor`);
      await page.getByRole('button', { name: 'Export', exact: true }).waitFor({ timeout: 120_000 });
      await page.waitForFunction(() => window.__sockets.some(socket => socket.protocol === 'vite-hmr' && socket.readyState === 1), null, { timeout: 60_000 });
      await page.waitForTimeout(2000); // let the first load's own requests settle
      await page.getByRole('button', { name: 'Export', exact: true }).click();
      const chooser = page.waitForEvent('filechooser');
      await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
      const picker = await chooser;
      await page.evaluate(() => {
        Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
        for (const socket of window.__sockets) if (socket.protocol === 'vite-hmr') socket.close();
      });
      await page.waitForTimeout(3000);
      const chosen = await picker.setFiles({ name: 'plan.json', mimeType: 'application/json', buffer: plan }).then(() => true, () => false);
      const imported = chosen && await page.getByRole('button', { name: JSON.parse(String(plan)).name, exact: true }).waitFor({ timeout: 15_000 }).then(() => true, () => false);
      const lost = messages.some(text => text.includes('[vite] server connection lost')), kept = messages.some(text => text.startsWith('[dev] The hot-reload connection closed'));
      console.log(JSON.stringify({ host, pageLoads: loads, imported, viteReloaded: lost, guardHeld: kept }));
      if (host === 'phone.test') assert.deepEqual({ loads, imported, lost, kept }, { loads: 1, imported: true, lost: false, kept: true });
      else assert.deepEqual({ loads, imported, lost, kept }, { loads: 2, imported: false, lost: true, kept: false });
      await page.close();
    }
  } finally { await browser.close(); }
  console.log('The reload guard holds on a LAN-style host and leaves localhost alone.');
} finally { server.kill(); }

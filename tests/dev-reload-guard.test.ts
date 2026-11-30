import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { isLoopbackHost, keepPageWhenHotReloadDrops } from '$lib/utils/devReloadGuard';

it('tells this machine from a LAN address or name', () => {
  for (const host of ['localhost', '127.0.0.1', '127.1.2.3', '[::1]', 'editor.localhost']) expect(isLoopbackHost(host), host).toBe(true);
  for (const host of ['192.168.1.20', '10.0.0.5', 'my-laptop.local', 'localhost.example.com', '[fe80::1]', '1127.0.0.1', '127.0.0.1.nip.io', '']) expect(isLoopbackHost(host), host).toBe(false);
});

it('leaves hot reload alone on localhost and holds the reload on any other host', async () => {
  const hot = { on: vi.fn() }, console = { info: vi.fn() };
  keepPageWhenHotReloadDrops(hot, { location: { hostname: 'localhost' }, console });
  keepPageWhenHotReloadDrops(hot, { location: { hostname: '127.0.0.1' }, console });
  expect(hot.on).not.toHaveBeenCalled();
  keepPageWhenHotReloadDrops(hot, { location: { hostname: '192.168.1.20' }, console });
  expect(hot.on).toHaveBeenCalledExactlyOnceWith('vite:ws:disconnect', expect.any(Function));
  // Vite awaits what the listener returns before it pings the server and reloads; this never settles.
  const settled = vi.fn(), pending = hot.on.mock.calls[0][1]() as Promise<never>;
  void pending.then(settled, settled);
  await new Promise(resolve => setTimeout(resolve, 20));
  expect(settled).not.toHaveBeenCalled();
  expect(console.info).toHaveBeenCalledOnce();
});

it('still matches how the installed Vite client handles a lost socket', () => {
  // The guard works because the client awaits its vite:ws:disconnect listeners before pinging and reloading.
  // If this fails after a Vite upgrade, read handleMessage again and run node tooling/check-dev-reload-guard.mjs.
  const client = readFileSync('node_modules/vite/dist/client/client.mjs', 'utf8');
  const notify = client.indexOf('await activeHmrClient.notifyListeners(payload.event, payload.data);');
  const reload = client.indexOf('await waitForSuccessfulPing(url.href);');
  expect(notify).toBeGreaterThan(0); expect(reload).toBeGreaterThan(notify);
  expect(client).toMatch(/async notifyListeners\(event, data\) \{\s*const cbs = this\.customListenersMap\.get\(event\);\s*if \(cbs\) await Promise\.allSettled\(cbs\.map\(\(cb\) => cb\(data\)\)\);/);
});

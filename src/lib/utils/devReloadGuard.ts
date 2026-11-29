/** Host names that mean this machine, where a page's socket to the dev server stays open while the server runs. */
export function isLoopbackHost(hostname: string) {
  return hostname === 'localhost' || hostname.endsWith('.localhost') || hostname === '[::1]' || /^127(\.\d{1,3}){3}$/.test(hostname);
}

type Hot = { on(event: 'vite:ws:disconnect', listener: () => unknown): void };

/**
 * Development server only (src/hooks.client.ts); production builds have no hot-reload client.
 *
 * With `npm run dev -- --host` opened from a phone, choosing a file (Import project, Restore library backup, a
 * model, a photo) puts the browser in the background and the phone closes the page's hot-reload socket. Vite's
 * client treats every lost socket as a restarted server: it pings until the server answers, which is at once
 * because the server never went away, and then reloads the page while the chosen file is still being read.
 *
 * Vite waits for the listeners of `vite:ws:disconnect` before it starts pinging (handleMessage in
 * vite/dist/client/client.mjs). On a host that is not this machine this listener never finishes, so the page
 * and the work in it are kept; hot updates stop until the developer reloads. Nothing changes on localhost.
 * Should a later Vite stop waiting for its listeners, the page reloads as it did before; a unit test pins the
 * client code this relies on and tooling/check-dev-reload-guard.mjs replays the whole thing against `vite dev`.
 */
export function keepPageWhenHotReloadDrops(hot: Hot, page: { location: { hostname: string }; console: Pick<Console, 'info'> }) {
  if (isLoopbackHost(page.location.hostname)) return;
  hot.on('vite:ws:disconnect', () => {
    page.console.info('[dev] The hot-reload connection closed (a backgrounded tab, or a restarted dev server). The page was not reloaded, so work in progress is kept; reload it yourself to get hot updates again.');
    return new Promise<never>(() => {});
  });
}

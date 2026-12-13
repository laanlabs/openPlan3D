import { expect, it } from 'vitest';
import { proxyTarget } from './browser/deployment-server';

// The browser test proxy (tests/browser/deployment-server.ts) must only ever talk to its upstream.
const upstream = 'http://127.0.0.1:4188';
const fixed = { protocol: 'http:', hostname: '127.0.0.1', port: '4188', host: '127.0.0.1:4188' };

it('takes only path and query from the request', () => {
  expect(proxyTarget('/editor?id=a%20b', upstream)).toEqual({ ...fixed, path: '/editor?id=a%20b' });
  expect(proxyTarget(undefined, upstream)).toEqual({ ...fixed, path: '/' });
  expect(proxyTarget('', upstream)).toEqual({ ...fixed, path: '/' });
});

it('never lets the request choose the host', () => {
  expect(proxyTarget('http://other-host.test:81/secret?x=1', upstream)).toEqual({ ...fixed, path: '/secret?x=1' });
  expect(proxyTarget('https://user:pw@other-host.test/secret', upstream)).toEqual({ ...fixed, path: '/secret' });
  // Kept as a path on the upstream; `new URL('//other-host.test/x', upstream)` would have switched hosts.
  expect(proxyTarget('//other-host.test/secret', upstream)).toEqual({ ...fixed, path: '//other-host.test/secret' });
  expect(proxyTarget('/\\other-host.test/secret', upstream)).toEqual({ ...fixed, path: '/\\other-host.test/secret' });
  expect(proxyTarget('other-host.test:80', upstream)).toEqual({ ...fixed, path: '/' });
  expect(proxyTarget('not a url', upstream)).toEqual({ ...fixed, path: '/' });
});

it('reads an IPv6 upstream without brackets, as node:http expects', () => {
  expect(proxyTarget('/x', 'http://[::1]:4188')).toMatchObject({ hostname: '::1', port: '4188', host: '[::1]:4188', path: '/x' });
});

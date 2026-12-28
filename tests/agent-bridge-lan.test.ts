import { describe, expect, it, vi } from 'vitest';
import { bridgeLanAccess, checkBridgeRequest } from '$lib/server/agentBridgeGuard';
import { isPrivateNetworkAddress, lanBridgeOn, originHost, tabConnectsToBridge } from '$lib/utils/agentBridgeAccess';

vi.mock('$app/env', () => ({ dev: false, browser: false, building: false, version: 'test' }));

const NAS = 'http://nas.home:3000';
const initialize = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
const json = { 'content-type': 'application/json' };

function post(url: string, address: string, headers: Record<string, string> = {}) {
  return {
    request: new Request(url, { method: 'POST', headers: { host: new URL(url).host, ...json, ...headers }, body: initialize }),
    getClientAddress: () => address,
  };
}
const lan = { host: 'nas.home:3000' };
const status = (res: Response | null) => res?.status ?? 200;

describe('agent bridge LAN mode: the switch', () => {
  it('is off unless PUBLIC_AGENT_BRIDGE_LAN is exactly "1"', () => {
    for (const value of [undefined, '', '0', 'true', 'yes', ' 1']) expect(lanBridgeOn(value)).toBe(false);
    expect(lanBridgeOn('1')).toBe(true);
    expect(bridgeLanAccess({})).toBeNull();
    expect(bridgeLanAccess({ ORIGIN: NAS })).toBeNull();
    expect(bridgeLanAccess({ PUBLIC_AGENT_BRIDGE_LAN: '1', ORIGIN: NAS })).toEqual(lan);
    expect(bridgeLanAccess({ PUBLIC_AGENT_BRIDGE_LAN: '1' })).toEqual({ host: null });
  });

  it('makes the tab connect in a production build only when on', () => {
    expect(tabConnectsToBridge(true, undefined)).toBe(true);
    expect(tabConnectsToBridge(false, undefined)).toBe(false);
    expect(tabConnectsToBridge(false, '0')).toBe(false);
    expect(tabConnectsToBridge(false, '1')).toBe(true);
  });

  it('reads the Host a browser would send from ORIGIN', () => {
    expect(originHost('http://nas.home:3000')).toBe('nas.home:3000');
    expect(originHost('https://Plans.Example/')).toBe('plans.example');
    expect(originHost('http://192.168.1.5:80')).toBe('192.168.1.5');
    for (const bad of [undefined, '', 'nas.home:3000', 'ftp://nas.home', 'not a url']) expect(originHost(bad)).toBeNull();
  });

  it('knows private network addresses from public ones', () => {
    for (const a of ['10.0.0.7', '172.16.0.1', '172.31.255.254', '192.168.1.20', '169.254.3.4', '::ffff:192.168.1.20', 'fd12:3456::1', 'fe80::1c2b'])
      expect(isPrivateNetworkAddress(a), a).toBe(true);
    for (const a of ['8.8.8.8', '172.15.0.1', '172.32.0.1', '192.169.1.1', '11.0.0.1', '::ffff:8.8.8.8', '2001:db8::1', '', 'nas.home', '999.168.1.1', '192.168.1.999'])
      expect(isPrivateNetworkAddress(a), a).toBe(false);
  });
});

describe('agent bridge LAN mode: off, nothing changes', () => {
  it('still answers 404 to a machine on the network', () => {
    expect(status(checkBridgeRequest(post(`${NAS}/agent-bridge/mcp`, '192.168.1.20'), true))).toBe(404);
    expect(status(checkBridgeRequest(post(`${NAS}/agent-bridge/mcp`, '192.168.1.20'), true, null))).toBe(404);
  });

  it('still refuses the ORIGIN host from this machine', () => {
    expect(status(checkBridgeRequest(post(`${NAS}/agent-bridge/mcp`, '127.0.0.1'), true))).toBe(403);
  });
});

describe('agent bridge LAN mode: on', () => {
  const mcp = `${NAS}/agent-bridge/mcp`;

  it('lets an MCP client on the network in under the ORIGIN host', () => {
    expect(checkBridgeRequest(post(mcp, '192.168.1.20'), true, lan)).toBeNull();
    expect(checkBridgeRequest(post(mcp, '::ffff:10.0.0.9'), true, lan)).toBeNull();
  });

  it('lets the editor tab on another machine in: same-origin requests', () => {
    const tab = post(`${NAS}/agent-bridge/reply`, '192.168.1.20', { origin: NAS, 'sec-fetch-site': 'same-origin' });
    expect(checkBridgeRequest(tab, true, lan)).toBeNull();
  });

  it('keeps this machine working by loopback name and by the ORIGIN host', () => {
    expect(checkBridgeRequest(post('http://localhost:3000/agent-bridge/mcp', '127.0.0.1'), true, lan)).toBeNull();
    expect(checkBridgeRequest(post(mcp, '127.0.0.1'), true, lan)).toBeNull();
  });

  it('answers 404 to a public address', () => {
    expect(status(checkBridgeRequest(post(mcp, '8.8.8.8'), true, lan))).toBe(404);
    expect(status(checkBridgeRequest(post(mcp, '2001:db8::1'), true, lan))).toBe(404);
  });

  it('answers 404 when the bridge itself is off', () => {
    expect(status(checkBridgeRequest(post(mcp, '192.168.1.20'), false, lan))).toBe(404);
  });

  it('refuses a network client that uses another Host: the bare address, a rebound name, a loopback name', () => {
    expect(status(checkBridgeRequest(post('http://192.168.1.5:3000/agent-bridge/mcp', '192.168.1.20'), true, lan))).toBe(403);
    const rebound = post('http://evil.example:3000/agent-bridge/mcp', '192.168.1.20', { origin: 'http://evil.example:3000', 'sec-fetch-site': 'same-origin' });
    expect(status(checkBridgeRequest(rebound, true, lan))).toBe(403);
    expect(status(checkBridgeRequest(post('http://localhost:3000/agent-bridge/mcp', '192.168.1.20'), true, lan))).toBe(403);
    expect(status(checkBridgeRequest(post('http://nas.home:3001/agent-bridge/mcp', '192.168.1.20'), true, lan))).toBe(403);
  });

  it('refuses every network client while ORIGIN is unset, and says why', async () => {
    const res = checkBridgeRequest(post(mcp, '192.168.1.20'), true, { host: null });
    expect(status(res)).toBe(403);
    expect(await res!.text()).toContain('ORIGIN');
    expect(checkBridgeRequest(post('http://localhost:3000/agent-bridge/mcp', '127.0.0.1'), true, { host: null })).toBeNull();
  });

  it('keeps the Origin, Sec-Fetch-Site and JSON checks for network clients', () => {
    expect(status(checkBridgeRequest(post(mcp, '192.168.1.20', { origin: 'https://evil.example' }), true, lan))).toBe(403);
    expect(status(checkBridgeRequest(post(mcp, '192.168.1.20', { origin: 'http://nas.home:8080' }), true, lan))).toBe(403);
    expect(status(checkBridgeRequest(post(mcp, '192.168.1.20', { origin: 'null' }), true, lan))).toBe(403);
    expect(status(checkBridgeRequest(post(mcp, '192.168.1.20', { 'sec-fetch-site': 'cross-site' }), true, lan))).toBe(403);
    expect(status(checkBridgeRequest(post(mcp, '192.168.1.20', { 'sec-fetch-site': 'same-site' }), true, lan))).toBe(403);
    expect(status(checkBridgeRequest(post(mcp, '192.168.1.20', { 'content-type': 'text/plain' }), true, lan))).toBe(415);
  });
});

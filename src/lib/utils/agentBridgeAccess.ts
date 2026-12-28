/**
 * The opt-in LAN mode of the agent bridge (docs/agent-bridge.md, "Other machines on your network"): the rules both
 * the server guard and the editor tab read. Off unless PUBLIC_AGENT_BRIDGE_LAN is exactly "1".
 */

/** PUBLIC_AGENT_BRIDGE_LAN=1. Any other value, or none, is off. */
export function lanBridgeOn(value: string | undefined): boolean {
  return value === '1';
}

/** The editor tab connects to the bridge under `npm run dev`, or in a built server whose owner turned LAN mode on. */
export function tabConnectsToBridge(dev: boolean, lanValue: string | undefined): boolean {
  return dev || lanBridgeOn(lanValue);
}

/**
 * A client address on a private network: 10/8, 172.16/12, 192.168/16, link-local 169.254/16, and the IPv6 unique-local
 * (fc00::/7) and link-local (fe80::/10) ranges; IPv4-mapped IPv6 included. Public addresses are never LAN clients.
 */
export function isPrivateNetworkAddress(address: string): boolean {
  let a = address.trim().toLowerCase();
  if (a.startsWith('::ffff:')) a = a.slice(7);
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(a);
  if (v4) {
    const [p, q] = [Number(v4[1]), Number(v4[2])];
    if (v4.slice(1).some(part => Number(part) > 255)) return false;
    return p === 10 || (p === 172 && q >= 16 && q <= 31) || (p === 192 && q === 168) || (p === 169 && q === 254);
  }
  if (!a.includes(':')) return false;
  const first = parseInt(a.split(':')[0] || '0', 16);
  return (first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80;
}

/** `host[:port]` of the server's configured ORIGIN as a browser sends it in `Host` (default ports dropped), or null. */
export function originHost(origin: string | undefined): string | null {
  if (!origin) return null;
  try {
    const url = new URL(origin);
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.host ? url.host.toLowerCase() : null;
  } catch { return null; }
}

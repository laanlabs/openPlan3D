/**
 * Who may embed the editor (docs/embedding-v1.md): PUBLIC_EMBED_ALLOWED_ORIGINS, a comma-separated list of exact
 * origins. `self` stands for the editor's own origin. Pure: the server (framing header) and the page (message
 * checks) both read the variable through this file, so they can never disagree about an entry.
 */
export interface AllowedOrigins {
  /** The variable is set to something. Unset or blank means embed mode is off everywhere. */
  configured: boolean;
  /** Exact origins as the browser reports them (`https://home.example`, `http://nas.local:8443`). */
  origins: string[];
  /** The list has `self`. */
  self: boolean;
  /** Entries that were refused, each with the reason, for the server log. */
  rejected: { entry: string; reason: string }[];
}

const MAX_ENTRIES = 32;

export function parseAllowedOrigins(raw: string | undefined | null): AllowedOrigins {
  const result: AllowedOrigins = { configured: false, origins: [], self: false, rejected: [] };
  if (typeof raw !== 'string' || !raw.trim()) return result;
  result.configured = true;
  const refuse = (entry: string, reason: string) => { result.rejected.push({ entry: entry.slice(0, 200), reason }); };
  for (const part of raw.split(',')) {
    const entry = part.trim();
    if (!entry) continue;
    if (entry === 'self') { result.self = true; continue; }
    if (result.origins.length >= MAX_ENTRIES) { refuse(entry, `more than ${MAX_ENTRIES} origins`); continue; }
    if (entry.includes('*')) { refuse(entry, 'wildcards are not supported; list each origin'); continue; }
    if (/[\s'";]/.test(entry)) { refuse(entry, 'not an origin'); continue; }
    let url: URL;
    try { url = new URL(entry); } catch { refuse(entry, 'not an origin (expected scheme://host[:port])'); continue; }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') { refuse(entry, 'only http and https origins can embed'); continue; }
    // An origin has no path, query, fragment or user. A trailing slash is a path.
    if (url.username || url.password || url.search || url.hash || url.pathname !== '/' || /[/?#]$/.test(entry) ||
        entry.slice(url.protocol.length + 2).includes('/')) {
      refuse(entry, 'an origin is scheme, host and port only: no path, no trailing slash'); continue;
    }
    if (url.origin === 'null' || !url.hostname) { refuse(entry, 'not an origin'); continue; }
    // url.origin is the browser's spelling: lower case, default port dropped.
    if (!result.origins.includes(url.origin)) result.origins.push(url.origin);
  }
  return result;
}

/** The origins a message may come from and go to, with `self` replaced by the editor's own origin. */
export function messageOrigins(allowed: AllowedOrigins, ownOrigin: string): string[] {
  const list = [...allowed.origins];
  if (allowed.self && /^https?:\/\//.test(ownOrigin) && !list.includes(ownOrigin)) list.push(ownOrigin);
  return list;
}

/**
 * What the public site, which never sets the variable, sends as its framing rule. The spec's answer is
 * `'self'` ("other sites can no longer frame it"); that changes the public site and waits for the owner.
 * To switch it on, set this to `"'self'"`. `null` sends no header, as before embed mode existed.
 */
export const FRAME_ANCESTORS_WHEN_UNSET: string | null = null;

/** The Content-Security-Policy value for this configuration, or null for "send no header". */
export function frameAncestorsPolicy(allowed: AllowedOrigins, whenUnset: string | null = FRAME_ANCESTORS_WHEN_UNSET): string | null {
  if (!allowed.configured) return whenUnset === null ? null : `frame-ancestors ${whenUnset}`;
  const sources = [...allowed.origins, ...(allowed.self ? ["'self'"] : [])];
  // Set but with no usable entry: the operator meant to restrict framing, so nobody may frame.
  return `frame-ancestors ${sources.length ? sources.join(' ') : "'none'"}`;
}

/**
 * A store link on an item (`details.link`): where the thing can be bought. It is shown as a clickable link, so only
 * plain web addresses are accepted: http or https, a host, and no user name or password in front of it (an address
 * like https://shop.example@other.example opens other.example). The editor never fetches the address.
 */
export const ITEM_LINK_MAX_LENGTH = 2048;
export const ITEM_LINK_ERROR = 'Enter a web address that starts with http:// or https://, or clear the field.';

/** The address as the browser will open it, or null when it is not an acceptable link. */
export function itemLinkHref(value: unknown): string | null {
  if (typeof value !== 'string' || !value || value.length > ITEM_LINK_MAX_LENGTH || !/^https?:\/\//i.test(value)) return null;
  // browsers drop tabs and line breaks inside an address and trim other control characters; refuse them instead
  if (/[\u0000-\u0020\u007f]/.test(value)) return null;
  let url: URL;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.username || url.password || !url.hostname) return null;
  return url.href.length <= ITEM_LINK_MAX_LENGTH ? url.href : null;
}

/**
 * What a typed or pasted address is stored as: trimmed, with https:// put in front of a bare "shop.example/chair",
 * in the browser's own spelling (so a look-alike international host shows in its xn-- form). Null when refused.
 */
export function normalizeItemLink(text: string): string | null {
  let value = text.trim();
  if (!value) return null;
  if (!/^https?:\/\//i.test(value)) {
    // another scheme ("javascript:", "mailto:", "ftp://") or "user:password@host" is refused; "shop.example:8080/x" is a port
    if (/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(value) || value.includes('@') || !/^[^\s/?#]+\.[^\s/?#]+/.test(value)) return null;
    value = `https://${value}`;
  }
  return itemLinkHref(value);
}

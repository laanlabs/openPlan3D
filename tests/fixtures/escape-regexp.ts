/** Text to match literally inside a `new RegExp(...)`: every regex metacharacter is escaped. */
export const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

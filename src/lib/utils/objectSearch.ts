import { normalizeCatalogSearch } from '$lib/i18n/catalogCategories';

/** What one placeable object can be found by: its names (localized and English) and the headings it sits under. */
export interface SearchFields {
  names: readonly string[];
  labels?: readonly string[];
}

/** Shorter fragments inside a word match too much ("ch" is in bench, couch and chair). */
const INFIX_MIN = 3;

function words(value: string): string[] {
  return normalizeCatalogSearch(value).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

/** The words of a query, without case, accents or punctuation. An empty list matches nothing. */
export function searchTerms(query: string): string[] {
  return words(query);
}

/**
 * How well `fields` answers the query, lower is better, or null when a term is not found:
 * 0 a name begins with the whole query, 1 every term begins a word of a name,
 * 2 a term is only found inside a word of a name, 3 a term is only found in a heading.
 */
export function searchRank(query: string, fields: SearchFields): number | null {
  const terms = words(query);
  if (!terms.length) return null;
  const names = fields.names.map(words), labels = (fields.labels ?? []).flatMap(words);
  let rank = 1;
  for (const term of terms) {
    if (names.some(name => name.some(word => word.startsWith(term)))) continue;
    if (term.length >= INFIX_MIN && names.some(name => name.some(word => word.includes(term)))) rank = Math.max(rank, 2);
    else if (labels.some(word => word.startsWith(term))) rank = 3;
    else return null;
  }
  const whole = terms.join(' ');
  return rank === 1 && names.some(name => name.join(' ').startsWith(whole)) ? 0 : rank;
}

/** The items that match, best first; equally good matches keep their catalog order. */
export function searchObjects<T>(query: string, items: readonly T[], fields: (item: T) => SearchFields): T[] {
  return items
    .map((item, index) => ({ item, index, rank: searchRank(query, fields(item)) }))
    .filter((entry): entry is { item: T; index: number; rank: number } => entry.rank !== null)
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(entry => entry.item);
}

/** `name` cut into matched and unmatched runs for the query, comparing as the search does while keeping the original letters. */
export function highlightParts(name: string, query: string): { text: string; match: boolean }[] {
  // Accents can change a letter's length once normalized, so remember which original character each normalized one came from.
  let plain = '';
  const origin: number[] = [];
  for (let index = 0; index < name.length; index++) {
    for (const character of normalizeCatalogSearch(name[index])) { plain += character; origin.push(index); }
  }
  const hit = new Array<boolean>(name.length).fill(false);
  const mark = (start: number, length: number) => {
    for (let index = origin[start]; index <= origin[start + length - 1]; index++) hit[index] = true;
  };
  for (const term of words(query)) {
    let found = false;
    for (const word of plain.matchAll(/[\p{L}\p{N}]+/gu)) {
      if (word[0].startsWith(term)) { mark(word.index, term.length); found = true; }
    }
    const inside = found || term.length < INFIX_MIN ? -1 : plain.indexOf(term);
    if (inside >= 0) mark(inside, term.length);
  }
  const parts: { text: string; match: boolean }[] = [];
  for (let index = 0; index < name.length; index++) {
    // A combining mark stays with the letter it belongs to.
    const match = hit[index] || (index > 0 && hit[index - 1] && /\p{M}/u.test(name[index]));
    hit[index] = match;
    const last = parts.at(-1);
    if (last && last.match === match) last.text += name[index];
    else parts.push({ text: name[index], match });
  }
  return parts;
}

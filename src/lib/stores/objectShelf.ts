import { isEmbedded } from '$lib/embed/session';
import { get, writable } from 'svelte/store';

// The keys and their JSON arrays of furniture catalog ids predate this module; lists saved by earlier builds load as they are.
export const FAVORITE_FURNITURE_KEY = 'o3d_favorite_furniture';
export const RECENT_FURNITURE_KEY = 'o3d_recent_furniture';
export const MAX_RECENT_FURNITURE = 10;

/** A saved list as an array of ids. Anything else in storage (hand-edited, truncated, another shape) reads as an empty list. */
export function parseIdList(raw: string | null | undefined): string[] {
  try {
    const value: unknown = JSON.parse(raw || '[]');
    return Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === 'string'))] : [];
  } catch {
    return [];
  }
}

/** Most recent first, once each, at most MAX_RECENT_FURNITURE. */
export function withRecent(ids: readonly string[], id: string): string[] {
  return [id, ...ids.filter(other => other !== id)].slice(0, MAX_RECENT_FURNITURE);
}

/** Favorites keep the order they were added in. */
export function withFavoriteToggled(ids: readonly string[], id: string): string[] {
  return ids.includes(id) ? ids.filter(other => other !== id) : [...ids, id];
}

function load(key: string): string[] {
  try { return parseIdList(localStorage.getItem(key)); } catch { return []; }
}

function save(key: string, ids: string[]) {
  if (isEmbedded()) return; // an embedded editor's lists last for the visit (docs/embedding-v1.md)
  try { localStorage.setItem(key, JSON.stringify(ids)); } catch { /* Blocked or full storage: the list lasts for this session. */ }
}

// Ids the catalog no longer has stay in the lists; the panel shows the ones it knows.
export const favoriteFurnitureIds = writable<string[]>(load(FAVORITE_FURNITURE_KEY));
export const recentFurnitureIds = writable<string[]>(load(RECENT_FURNITURE_KEY));

export function toggleFavoriteFurniture(id: string) {
  const next = withFavoriteToggled(get(favoriteFurnitureIds), id);
  favoriteFurnitureIds.set(next);
  save(FAVORITE_FURNITURE_KEY, next);
}

export function noteRecentFurniture(id: string) {
  const next = withRecent(get(recentFurnitureIds), id);
  recentFurnitureIds.set(next);
  save(RECENT_FURNITURE_KEY, next);
}

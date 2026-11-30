import { beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';

function storage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return { data, getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
}
const shelf = () => import('../src/lib/stores/objectShelf');

beforeEach(() => vi.resetModules());

describe('favorite and recent furniture', () => {
  it('loads the lists earlier builds saved under the same keys', async () => {
    vi.stubGlobal('localStorage', storage({ o3d_favorite_furniture: '["bed_queen","sofa"]', o3d_recent_furniture: '["stove","sofa"]' }));
    const { favoriteFurnitureIds, recentFurnitureIds, FAVORITE_FURNITURE_KEY, RECENT_FURNITURE_KEY } = await shelf();
    expect([FAVORITE_FURNITURE_KEY, RECENT_FURNITURE_KEY]).toEqual(['o3d_favorite_furniture', 'o3d_recent_furniture']);
    expect(get(favoriteFurnitureIds)).toEqual(['bed_queen', 'sofa']);
    expect(get(recentFurnitureIds)).toEqual(['stove', 'sofa']);
  });

  it('saves a toggled favorite and a placed item in the same shape', async () => {
    const store = storage({ o3d_favorite_furniture: '["bed_queen"]', o3d_recent_furniture: '["stove","sofa"]' });
    vi.stubGlobal('localStorage', store);
    const { favoriteFurnitureIds, recentFurnitureIds, toggleFavoriteFurniture, noteRecentFurniture } = await shelf();
    toggleFavoriteFurniture('sofa');
    expect(JSON.parse(store.data.get('o3d_favorite_furniture')!)).toEqual(['bed_queen', 'sofa']);
    toggleFavoriteFurniture('bed_queen');
    expect(get(favoriteFurnitureIds)).toEqual(['sofa']);
    expect(JSON.parse(store.data.get('o3d_favorite_furniture')!)).toEqual(['sofa']);
    noteRecentFurniture('sofa');
    expect(get(recentFurnitureIds)).toEqual(['sofa', 'stove']);
    expect(JSON.parse(store.data.get('o3d_recent_furniture')!)).toEqual(['sofa', 'stove']);
  });

  it('keeps the ten most recent, newest first, and ids this build does not know', async () => {
    const saved = Array.from({ length: 10 }, (_, index) => `item_${index}`);
    const store = storage({ o3d_recent_furniture: JSON.stringify(saved), o3d_favorite_furniture: '["from_a_newer_build","sofa"]' });
    vi.stubGlobal('localStorage', store);
    const { recentFurnitureIds, favoriteFurnitureIds, noteRecentFurniture, toggleFavoriteFurniture, MAX_RECENT_FURNITURE } = await shelf();
    noteRecentFurniture('sofa');
    expect(get(recentFurnitureIds)).toEqual(['sofa', ...saved.slice(0, 9)]);
    expect(get(recentFurnitureIds)).toHaveLength(MAX_RECENT_FURNITURE);
    toggleFavoriteFurniture('chair');
    expect(get(favoriteFurnitureIds)).toEqual(['from_a_newer_build', 'sofa', 'chair']);
  });

  it('reads damaged or foreign values as an empty list instead of failing', async () => {
    const { parseIdList } = await shelf();
    for (const raw of [null, undefined, '', 'not json', '{"sofa":true}', '"sofa"', '42', 'null']) expect(parseIdList(raw), String(raw)).toEqual([]);
    expect(parseIdList('["sofa", 7, null, "sofa", {"id":"x"}, "stove"]')).toEqual(['sofa', 'stove']);
  });

  it('keeps the lists for the session when storage is blocked', async () => {
    vi.stubGlobal('localStorage', {
      getItem() { throw new DOMException('blocked', 'SecurityError'); },
      setItem() { throw new DOMException('blocked', 'SecurityError'); },
    });
    const { favoriteFurnitureIds, recentFurnitureIds, toggleFavoriteFurniture, noteRecentFurniture } = await shelf();
    expect(get(favoriteFurnitureIds)).toEqual([]);
    toggleFavoriteFurniture('sofa'); noteRecentFurniture('sofa');
    expect(get(favoriteFurnitureIds)).toEqual(['sofa']);
    expect(get(recentFurnitureIds)).toEqual(['sofa']);
  });
});

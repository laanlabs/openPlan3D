export type MapLayerMode = 'osm' | 'satellite';

export interface MapTile {
  key: string;
  x: number;
  y: number;
  z: number;
  left: number;
  top: number;
  url: string;
}

export interface GeocodingResult {
  displayName: string;
  latitude: number;
  longitude: number;
}

export const TILE_SIZE = 256;
export const MIN_MAP_ZOOM = 2;
export const MAX_MAP_ZOOM = 18;

const MAX_MERCATOR_LAT = 85.05112878;

export function clampLat(lat: number): number {
  if (!Number.isFinite(lat)) return 0;
  return Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, lat));
}

export function wrapLon(lon: number): number {
  if (!Number.isFinite(lon)) return 0;
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

export function latLonToWorldPx(lat: number, lon: number, zoom: number): { x: number; y: number } {
  const scale = TILE_SIZE * 2 ** zoom;
  const safeLat = clampLat(lat);
  const safeLon = wrapLon(lon);
  const x = ((safeLon + 180) / 360) * scale;
  const latRad = (safeLat * Math.PI) / 180;
  const mercN = Math.log(Math.tan(Math.PI / 4 + latRad / 2));
  const y = (0.5 - mercN / (2 * Math.PI)) * scale;
  return { x, y };
}

export function worldPxToLatLon(x: number, y: number, zoom: number): { latitude: number; longitude: number } {
  const scale = TILE_SIZE * 2 ** zoom;
  const lon = wrapLon((x / scale) * 360 - 180);
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return {
    latitude: clampLat(lat),
    longitude: lon,
  };
}

export function tileUrl(mode: MapLayerMode, z: number, x: number, y: number): string {
  const count = 2 ** z;
  const wrappedX = ((x % count) + count) % count;
  if (mode === 'satellite') {
    return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${wrappedX}`;
  }
  return `https://tile.openstreetmap.org/${z}/${wrappedX}/${y}.png`;
}

export function visibleMapTiles(
  centerLat: number,
  centerLon: number,
  zoom: number,
  width: number,
  height: number,
  mode: MapLayerMode,
): MapTile[] {
  const safeZoom = Math.max(MIN_MAP_ZOOM, Math.min(MAX_MAP_ZOOM, Math.round(zoom)));
  const count = 2 ** safeZoom;
  const center = latLonToWorldPx(centerLat, centerLon, safeZoom);
  const minX = center.x - width / 2;
  const maxX = center.x + width / 2;
  const minY = center.y - height / 2;
  const maxY = center.y + height / 2;

  const startTileX = Math.floor(minX / TILE_SIZE);
  const endTileX = Math.floor(maxX / TILE_SIZE);
  const startTileY = Math.floor(minY / TILE_SIZE);
  const endTileY = Math.floor(maxY / TILE_SIZE);

  const tiles: MapTile[] = [];
  for (let ty = startTileY; ty <= endTileY; ty++) {
    if (ty < 0 || ty >= count) continue;
    for (let tx = startTileX; tx <= endTileX; tx++) {
      const wrappedX = ((tx % count) + count) % count;
      tiles.push({
        key: `${mode}-${safeZoom}-${tx}-${ty}`,
        x: wrappedX,
        y: ty,
        z: safeZoom,
        left: tx * TILE_SIZE - minX,
        top: ty * TILE_SIZE - minY,
        url: tileUrl(mode, safeZoom, wrappedX, ty),
      });
    }
  }
  return tiles;
}

function validLatLon(latStr: string, lonStr: string): { latitude: number; longitude: number } | null {
  const latitude = Number(latStr);
  const longitude = Number(lonStr);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}

export function parseGoogleMapsOrCoords(input: string): { latitude: number; longitude: number } | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // 1. Exact Google Maps place pin (!3dlat!4dlon) takes precedence over viewport @lat,lon
  const pinMatch = trimmed.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (pinMatch) return validLatLon(pinMatch[1], pinMatch[2]);

  // 2. Google Maps viewport (@lat,lon)
  const atMatch = trimmed.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (atMatch) return validLatLon(atMatch[1], atMatch[2]);

  // 3. Query parameters (?q=lat,lon, ?ll=lat,lon, ?query=lat,lon)
  const queryMatch = trimmed.match(/[?&](?:q|ll|query)=(-?\d+(?:\.\d+)?)(?:,|%2C)\s*(-?\d+(?:\.\d+)?)/i);
  if (queryMatch) return validLatLon(queryMatch[1], queryMatch[2]);

  // 4. Plain coordinates (e.g. "43.351014, -8.337786" or "43.351014 -8.337786")
  const plainMatch = trimmed.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (plainMatch) return validLatLon(plainMatch[1], plainMatch[2]);

  return null;
}

export function googleMapsUrl(lat: number, lon: number, zoom = 18): string {
  return `https://www.google.com/maps/@${lat.toFixed(6)},${lon.toFixed(6)},${zoom}z`;
}

export async function searchAddressNominatim(
  query: string,
  fetchFn: typeof fetch = fetch,
): Promise<GeocodingResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(trimmed)}`;
  try {
    const res = await fetchFn(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) return [];
    const data: unknown = await res.json();
    if (!Array.isArray(data)) return [];
    const out: GeocodingResult[] = [];
    for (const item of data) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const latitude = Number(rec.lat);
      const longitude = Number(rec.lon);
      const displayName = typeof rec.display_name === 'string' ? rec.display_name : '';
      if (!displayName || !Number.isFinite(latitude) || !Number.isFinite(longitude)) continue;
      if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) continue;
      out.push({ displayName, latitude, longitude });
    }
    return out;
  } catch {
    return [];
  }
}

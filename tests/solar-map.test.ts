import { describe, expect, it, vi } from 'vitest';
import {
  googleMapsUrl,
  latLonToWorldPx,
  parseGoogleMapsOrCoords,
  searchAddressNominatim,
  visibleMapTiles,
  worldPxToLatLon,
} from '../src/lib/utils/solarMapUtils';
import {
  buildTerrainMosaicSpec,
  computePlanCenter,
  metersPerPixel,
} from '../src/lib/utils/viewer3d/sceneTerrain';
import type { Project } from '../src/lib/models/types';

describe('solarMapUtils', () => {
  it('round-trips Web Mercator projection accurately', () => {
    const samples = [
      { lat: 43.351, lon: -8.3378 },
      { lat: 0, lon: 0 },
      { lat: -34.6037, lon: -58.3816 },
    ];
    for (const s of samples) {
      const px = latLonToWorldPx(s.lat, s.lon, 15);
      const back = worldPxToLatLon(px.x, px.y, 15);
      expect(back.latitude).toBeCloseTo(s.lat, 5);
      expect(back.longitude).toBeCloseTo(s.lon, 5);
    }
  });

  it('computes OSM and Esri satellite tiles within valid bounds and wraps antimeridian X', () => {
    const osm = visibleMapTiles(43.351, -8.3378, 14, 680, 240, 'osm');
    expect(osm.length).toBeGreaterThan(0);
    expect(osm[0].url).toMatch(/^https:\/\/tile\.openstreetmap\.org\/14\/\d+\/\d+\.png$/);

    const sat = visibleMapTiles(43.351, -8.3378, 14, 680, 240, 'satellite');
    expect(sat.length).toBe(osm.length);
    expect(sat[0].url).toMatch(
      /^https:\/\/server\.arcgisonline\.com\/ArcGIS\/rest\/services\/World_Imagery\/MapServer\/tile\/14\/\d+\/\d+$/,
    );

    const wrapped = visibleMapTiles(0, 179.9, 2, 800, 400, 'osm');
    const xs = new Set(wrapped.map((t) => t.x));
    expect(xs.has(0)).toBe(true);
    expect(xs.has(3)).toBe(true);
    expect(wrapped.every((t) => t.y >= 0 && t.y < 4)).toBe(true);
  });

  it('parses Google Maps URLs and plain coordinates', () => {
    expect(parseGoogleMapsOrCoords('https://www.google.com/maps/@43.351014,-8.337786,18z')).toEqual({
      latitude: 43.351014,
      longitude: -8.337786,
    });

    // Exact !3d/!4d pin takes precedence over viewport @lat,lon
    expect(
      parseGoogleMapsOrCoords(
        'https://www.google.com/maps/place/Test/@43.35,-8.33,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d43.351014!4d-8.337786',
      ),
    ).toEqual({
      latitude: 43.351014,
      longitude: -8.337786,
    });

    expect(parseGoogleMapsOrCoords('https://maps.google.com/?q=40.4168,-3.7038')).toEqual({
      latitude: 40.4168,
      longitude: -3.7038,
    });

    expect(parseGoogleMapsOrCoords('https://maps.google.com/?ll=41.3874,2.1686')).toEqual({
      latitude: 41.3874,
      longitude: 2.1686,
    });

    expect(parseGoogleMapsOrCoords('43.351014, -8.337786')).toEqual({
      latitude: 43.351014,
      longitude: -8.337786,
    });

    expect(parseGoogleMapsOrCoords('43.351014 -8.337786')).toEqual({
      latitude: 43.351014,
      longitude: -8.337786,
    });

    expect(parseGoogleMapsOrCoords('95, 10')).toBeNull();
    expect(parseGoogleMapsOrCoords('not a location')).toBeNull();
    expect(googleMapsUrl(43.351014, -8.337786, 18)).toBe('https://www.google.com/maps/@43.351014,-8.337786,18z');
  });

  it('handles Nominatim search success and failures gracefully', async () => {
    const okFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [
        { display_name: 'A Coruña, Galicia, Spain', lat: '43.3713', lon: '-8.396' },
        { display_name: 'Invalid', lat: '999', lon: '0' },
      ],
    }) as unknown as typeof fetch;

    const results = await searchAddressNominatim('A Coruña', okFetch);
    expect(results).toEqual([
      { displayName: 'A Coruña, Galicia, Spain', latitude: 43.3713, longitude: -8.396 },
    ]);

    const failFetch = vi.fn().mockResolvedValue({ ok: false }) as unknown as typeof fetch;
    expect(await searchAddressNominatim('Madrid', failFetch)).toEqual([]);

    const throwFetch = vi.fn().mockRejectedValue(new Error('offline')) as unknown as typeof fetch;
    expect(await searchAddressNominatim('Madrid', throwFetch)).toEqual([]);
  });

  it('computes real-world 3D satellite terrain scale and centered tile mosaic', () => {
    const eq = metersPerPixel(0, 19);
    const coruna = metersPerPixel(43.35, 19);
    expect(eq).toBeCloseTo(0.2986, 3);
    expect(coruna).toBeCloseTo(0.2171, 3);

    const spec = buildTerrainMosaicSpec(43.351014, -8.337786, 19, 'satellite', 5);
    expect(spec.tiles).toHaveLength(25);
    expect(spec.canvasPx).toBe(1280);
    expect(spec.groundSizeCm).toBeGreaterThan(27000);
    expect(spec.groundSizeCm).toBeLessThan(28500);
    expect(spec.tiles[0].url).toMatch(
      /^https:\/\/server\.arcgisonline\.com\/ArcGIS\/rest\/services\/World_Imagery\/MapServer\/tile\/19\/\d+\/\d+$/,
    );

    const osmSpec = buildTerrainMosaicSpec(43.351014, -8.337786, 18, 'osm', 5);
    expect(osmSpec.tiles[0].url).toMatch(/^https:\/\/tile\.openstreetmap\.org\/18\/\d+\/\d+\.png$/);

    // Center tile covers canvas center (640, 640)
    const coversCenter = spec.tiles.some(
      (t) => t.drawX <= 640 && t.drawX + 256 >= 640 && t.drawY <= 640 && t.drawY + 256 >= 640,
    );
    expect(coversCenter).toBe(true);
  });

  it('computes plan wall midpoint for 3D terrain placement', () => {
    expect(computePlanCenter(null)).toEqual({ x: 0, z: 0 });
    const mockProject = {
      activeFloorId: 'f1',
      floors: [
        {
          id: 'f1',
          walls: [
            { start: { x: 100, y: 200 }, end: { x: 500, y: 200 } },
            { start: { x: 500, y: 200 }, end: { x: 500, y: 600 } },
          ],
        },
      ],
    } as unknown as Project;
    expect(computePlanCenter(mockProject)).toEqual({ x: 300, z: 400 });
  });
});

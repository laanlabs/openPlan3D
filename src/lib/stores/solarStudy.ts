import { writable } from 'svelte/store';

export interface SolarStudyState {
  enabled: boolean;
  latitude: number;
  longitude: number;
  month: number;
  day: number;
  hourLocal: number;
  show2dShadows: boolean;
  terrain3dEnabled: boolean;
  terrain3dMode: 'satellite' | 'osm';
  terrain3dZoom: number;
  terrain3dOffsetXM: number;
  terrain3dOffsetZM: number;
  terrain3dRotationDeg: number;
}

export const solarState = writable<SolarStudyState>({
  enabled: false,
  latitude: 43.35,
  longitude: -8.34,
  month: 6,
  day: 21,
  hourLocal: 12,
  show2dShadows: true,
  terrain3dEnabled: false,
  terrain3dMode: 'satellite',
  terrain3dZoom: 19,
  terrain3dOffsetXM: 0,
  terrain3dOffsetZM: 0,
  terrain3dRotationDeg: 0,
});

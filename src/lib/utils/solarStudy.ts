/** Astronomical solar position calculator synced with 2D cast shadows and 3D viewer lighting. */

export interface SolarInput {
  latitude: number;
  longitude: number;
  month: number; // 1..12
  day: number; // 1..31
  hourLocal: number; // 0..24
  northAngleDeg?: number;
}

export interface SolarPosition {
  altitudeDeg: number;
  azimuthDeg: number; // clockwise from true North (0 = N, 90 = E, 180 = S, 270 = W)
  planAzimuthDeg: number; // rotated by project north angle
  isDaylight: boolean;
  shadowLengthFactor: number;
  shadowVector2D: { dx: number; dy: number }; // normalized direction shadows fall on 2D plan (x right, y down)
  sunVector3D: { x: number; y: number; z: number };
  sunColorHex: number;
  sunIntensity: number;
  ambientIntensity: number;
}

export const SOLAR_CITY_PRESETS: ReadonlyArray<{ name: string; latitude: number; longitude: number }> = [
  { name: 'A Coruña', latitude: 43.35, longitude: -8.34 },
  { name: 'Madrid', latitude: 40.42, longitude: -3.70 },
  { name: 'Barcelona', latitude: 41.39, longitude: 2.17 },
  { name: 'London', latitude: 51.51, longitude: -0.13 },
  { name: 'New York', latitude: 40.71, longitude: -74.01 },
  { name: 'Buenos Aires', latitude: -34.60, longitude: -58.38 },
];

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function dayOfYear(month: number, day: number): number {
  const m = Math.min(12, Math.max(1, Math.floor(month)));
  const d = Math.min(DAYS_IN_MONTH[m - 1], Math.max(1, Math.floor(day)));
  let total = d;
  for (let i = 0; i < m - 1; i++) total += DAYS_IN_MONTH[i];
  return total;
}

function normDeg(deg: number): number {
  let out = deg % 360;
  if (out < 0) out += 360;
  return out;
}

/** Compute solar altitude, azimuth, 2D shadow cast direction, and 3D directional light vector. */
export function computeSolarPosition(input: SolarInput): SolarPosition {
  const lat = Math.min(89.5, Math.max(-89.5, Number.isFinite(input.latitude) ? input.latitude : 40));
  const latRad = (lat * Math.PI) / 180;
  const n = dayOfYear(input.month, input.day);
  const declRad = ((23.44 * Math.PI) / 180) * Math.sin(((2 * Math.PI) / 365) * (n - 81));
  const hourAngleRad = ((input.hourLocal - 12) * 15 * Math.PI) / 180;

  const sinAlt = Math.sin(latRad) * Math.sin(declRad) + Math.cos(latRad) * Math.cos(declRad) * Math.cos(hourAngleRad);
  const altRad = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
  const altitudeDeg = Math.round(((altRad * 180) / Math.PI) * 10) / 10;

  const yAz = -Math.sin(hourAngleRad) * Math.cos(declRad);
  const xAz = Math.sin(declRad) * Math.cos(latRad) - Math.cos(declRad) * Math.sin(latRad) * Math.cos(hourAngleRad);
  const azimuthDeg = Math.round(normDeg((Math.atan2(yAz, xAz) * 180) / Math.PI) * 10) / 10;
  const planAzimuthDeg = Math.round(normDeg(azimuthDeg + (input.northAngleDeg ?? 0)) * 10) / 10;
  const planAzRad = (planAzimuthDeg * Math.PI) / 180;

  const isDaylight = altitudeDeg > 0;
  const shadowLengthFactor = isDaylight
    ? Math.round(Math.min(3.5, 1 / Math.tan(Math.max(altRad, 0.12))) * 100) / 100
    : 0;

  // Sun comes from (sin(planAz), -cos(planAz)) in plan coords (0° = North/up = -y), so shadow falls opposite.
  const shadowVector2D = {
    dx: Math.round(-Math.sin(planAzRad) * 1000) / 1000,
    dy: Math.round(Math.cos(planAzRad) * 1000) / 1000,
  };

  // ThreeViewer coordinate system: Y up, X right, Z down (south at 0° north angle).
  const dist = 1500;
  const clampedAltRad = Math.max(altRad, 0.08);
  const sunVector3D = {
    x: Math.round(dist * Math.cos(clampedAltRad) * Math.sin(planAzRad)),
    y: Math.round(dist * Math.sin(clampedAltRad)),
    z: Math.round(-dist * Math.cos(clampedAltRad) * Math.cos(planAzRad)),
  };

  let sunColorHex = 0x8899cc;
  let sunIntensity = 0.15;
  let ambientIntensity = 0.1;
  if (isDaylight) {
    if (altitudeDeg < 15) {
      sunColorHex = 0xffa66b;
      sunIntensity = 0.72;
      ambientIntensity = 0.25;
    } else if (altitudeDeg < 35) {
      sunColorHex = 0xffe4b8;
      sunIntensity = 0.95;
      ambientIntensity = 0.35;
    } else {
      sunColorHex = 0xfffaf0;
      sunIntensity = 1.2;
      ambientIntensity = 0.45;
    }
  }

  return {
    altitudeDeg,
    azimuthDeg,
    planAzimuthDeg,
    isDaylight,
    shadowLengthFactor,
    shadowVector2D,
    sunVector3D,
    sunColorHex,
    sunIntensity,
    ambientIntensity,
  };
}

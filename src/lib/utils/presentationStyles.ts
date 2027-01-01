/** Themes, room color resolvers, graphic scale bar math, and AI prompts for architectural presentation sheets. */

import type { Room } from '$lib/models/types';

export type PresentationThemeId = 'watercolor' | 'modern-color' | 'blueprint' | 'nordic-pastel';
export type AiPlanStyleId = 'watercolor-site' | 'photoreal-topdown' | 'marker-sketch' | 'scale-model';
export type PresentationScale = 'auto' | 50 | 100 | 200 | 250;

export interface PresentationOptions {
  theme: PresentationThemeId;
  paperSize: 'a4' | 'a3' | 'a2' | 'a1' | 'a0';
  orientation: 'landscape' | 'portrait';
  scale: PresentationScale;
  floorSelection?: 'active' | 'all' | string;
  title: string;
  subtitle: string;
  coordinates: string;
  sheetTitle: string;
  showShadows: boolean;
  showDimensions: boolean;
  showFurniture: boolean;
  showCompass: boolean;
  showTitleBlock: boolean;
}

export interface PresentationTheme {
  id: PresentationThemeId;
  paperBg: string;
  viewportBg: string;
  borderInk: string;
  titleBlockBg: string;
  titleBlockInk: string;
  mutedInk: string;
  wallFill: string;
  wallOutline: string;
  shadowColor: string;
  roomDefaultIndoor: string;
  roomOutdoor: string;
  roomGarage: string;
  roomUtility: string;
  roomWater: string;
  roomWood: string;
  roomTile: string;
  roomCarpet: string;
  accentStroke: string;
  gridColor: string | null;
  isDark: boolean;
}

export const PRESENTATION_THEMES: Record<PresentationThemeId, PresentationTheme> = {
  watercolor: {
    id: 'watercolor',
    paperBg: '#faf8f3',
    viewportBg: '#f4f2ec',
    borderInk: '#2c2a29',
    titleBlockBg: '#fcfaf5',
    titleBlockInk: '#23201e',
    mutedInk: '#645e56',
    wallFill: '#8d6752',
    wallOutline: '#2c2623',
    shadowColor: 'rgba(44, 52, 64, 0.18)',
    roomDefaultIndoor: '#f4ead8',
    roomOutdoor: '#d6e6c7',
    roomGarage: '#e2e4e8',
    roomUtility: '#e6e0d4',
    roomWater: '#c4e2f4',
    roomWood: '#eedec2',
    roomTile: '#e8edf0',
    roomCarpet: '#efe4d6',
    accentStroke: '#8b2c2c',
    gridColor: null,
    isDark: false,
  },
  'modern-color': {
    id: 'modern-color',
    paperBg: '#ffffff',
    viewportBg: '#f8fafc',
    borderInk: '#0f172a',
    titleBlockBg: '#ffffff',
    titleBlockInk: '#0f172a',
    mutedInk: '#475569',
    wallFill: '#1e293b',
    wallOutline: '#0f172a',
    shadowColor: 'rgba(15, 23, 42, 0.14)',
    roomDefaultIndoor: '#f1f5f9',
    roomOutdoor: '#dcfce7',
    roomGarage: '#e2e8f0',
    roomUtility: '#ede9fe',
    roomWater: '#bae6fd',
    roomWood: '#fef3c7',
    roomTile: '#e0f2fe',
    roomCarpet: '#f5f5f4',
    accentStroke: '#2563eb',
    gridColor: null,
    isDark: false,
  },
  blueprint: {
    id: 'blueprint',
    paperBg: '#102c54',
    viewportBg: '#133566',
    borderInk: '#dbeafe',
    titleBlockBg: '#0c2344',
    titleBlockInk: '#eff6ff',
    mutedInk: '#93c5fd',
    wallFill: '#e0f2fe',
    wallOutline: '#ffffff',
    shadowColor: 'rgba(0, 0, 0, 0.25)',
    roomDefaultIndoor: 'rgba(147, 197, 253, 0.08)',
    roomOutdoor: 'rgba(110, 231, 183, 0.10)',
    roomGarage: 'rgba(203, 213, 225, 0.09)',
    roomUtility: 'rgba(196, 181, 253, 0.09)',
    roomWater: 'rgba(56, 189, 248, 0.18)',
    roomWood: 'rgba(253, 230, 138, 0.08)',
    roomTile: 'rgba(186, 230, 253, 0.10)',
    roomCarpet: 'rgba(219, 234, 254, 0.07)',
    accentStroke: '#93c5fd',
    gridColor: 'rgba(147, 197, 253, 0.14)',
    isDark: true,
  },
  'nordic-pastel': {
    id: 'nordic-pastel',
    paperBg: '#f6f4ef',
    viewportBg: '#f2efe8',
    borderInk: '#3d3c3a',
    titleBlockBg: '#faf9f6',
    titleBlockInk: '#2f2e2c',
    mutedInk: '#73706a',
    wallFill: '#5c5852',
    wallOutline: '#2f2e2c',
    shadowColor: 'rgba(47, 46, 44, 0.12)',
    roomDefaultIndoor: '#efeae1',
    roomOutdoor: '#d7e2d0',
    roomGarage: '#dfe1df',
    roomUtility: '#e6e2da',
    roomWater: '#cbdfe6',
    roomWood: '#e9dfd0',
    roomTile: '#e3e6e5',
    roomCarpet: '#ebe5dc',
    accentStroke: '#a06a52',
    gridColor: null,
    isDark: false,
  },
};

const WATER_NAME_RE = /piscin|pool|agua|water|pond|spa|estanque|jacuzzi/i;

/** Pick a harmonious architectural fill colour for a room based on the presentation theme. */
export function resolvePresentationRoomFill(
  room: Pick<Room, 'name' | 'roomType' | 'color' | 'floorTexture'>,
  theme: PresentationTheme,
): string {
  if (theme.isDark) {
    if (WATER_NAME_RE.test(room.name || '')) return theme.roomWater;
    if (room.roomType === 'outdoor') return theme.roomOutdoor;
    if (room.roomType === 'garage') return theme.roomGarage;
    if (room.roomType === 'utility') return theme.roomUtility;
    return theme.roomDefaultIndoor;
  }

  if (WATER_NAME_RE.test(room.name || '')) return theme.roomWater;
  if (room.roomType === 'outdoor') return theme.roomOutdoor;
  if (room.roomType === 'garage') return theme.roomGarage;
  if (room.roomType === 'utility') return theme.roomUtility;

  const customHex = room.color?.trim();
  if (customHex && /^#[0-9a-f]{6}$/i.test(customHex) && customHex.toLowerCase() !== '#ffffff') {
    return customHex;
  }

  const tex = (room.floorTexture || '').toLowerCase();
  if (/oak|walnut|bamboo|laminate|wood|parquet|herringbone|cork/.test(tex)) return theme.roomWood;
  if (/ceramic|porcelain|marble|slate|tile|stone|concrete|travertine|terrazzo|limestone|granite|onyx/.test(tex)) return theme.roomTile;
  if (/carpet/.test(tex)) return theme.roomCarpet;
  return theme.roomDefaultIndoor;
}

export interface GraphicScaleBar {
  totalValue: number;
  unitLabel: 'm' | 'ft';
  totalPx: number;
  divisions: number;
  ticks: Array<{ ratio: number; label: string }>;
}

const SCALE_STEPS = [1, 2, 5, 10, 20, 25, 50, 100];

/** Compute a clean architectural graphic scale bar fitting within `maxBarPx`. */
export function computeGraphicScaleBar(
  cmPerPx: number,
  maxBarPx: number,
  units: 'metric' | 'imperial',
): GraphicScaleBar {
  const safeCmPerPx = Number.isFinite(cmPerPx) && cmPerPx > 0 ? cmPerPx : 1;
  const safeMaxPx = Math.max(40, maxBarPx);
  const unitToCm = units === 'imperial' ? 30.48 : 100;
  const unitLabel: 'm' | 'ft' = units === 'imperial' ? 'ft' : 'm';

  let chosen = SCALE_STEPS[0];
  for (const step of SCALE_STEPS) {
    const px = (step * unitToCm) / safeCmPerPx;
    if (px <= safeMaxPx) chosen = step;
    else break;
  }
  const totalPx = Math.min(safeMaxPx, (chosen * unitToCm) / safeCmPerPx);
  const divisions = 4;
  const ticks = [0, 0.25, 0.5, 1].map((ratio) => ({
    ratio,
    label: ratio === 0 ? '0' : `${Math.round(chosen * ratio * 10) / 10}`,
  }));

  return { totalValue: chosen, unitLabel, totalPx, divisions, ticks };
}

/** Build a precision prompt for transforming the clean 2D artwork into an illustrated architectural render. */
export function buildPresentationAiPrompt(styleId: AiPlanStyleId, extraNotes = ''): string {
  const styleText: Record<AiPlanStyleId, string> = {
    'watercolor-site':
      'Transform this architectural floor/site plan into a refined hand-painted watercolor and fine technical ink illustration, ' +
      'with soft sage green lawns, pale warm stone paving, gentle terracotta roof/wall tones, subtle pale blue water if present, ' +
      'delicate southeast cast shadows, crisp black ink outlines, and warm ivory drafting paper.',
    'photoreal-topdown':
      'Transform this floor plan into a crisp photorealistic bird-eye top-down 3D architectural visualization with soft natural daylight, ' +
      'realistic wood/tile/stone floors, clean furniture materials, landscaped outdoor greenery, and soft ambient occlusion shadows.',
    'marker-sketch':
      'Transform this floor plan into an expressive architectural presentation rendered with warm Copic alcohol markers and fine pigment liner pens on drafting vellum, ' +
      'subtle hatching shadows, pastel material washes, and clean technical linework.',
    'scale-model':
      'Transform this floor plan into an overhead studio photograph of a finely crafted physical architectural scale model made of balsa wood, ' +
      'matte white foam board walls, pale green moss landscaping, and gentle angled studio lighting.',
  };

  const parts = [
    styleText[styleId],
    'STRICTLY preserve the exact wall geometry, room proportions, door/window positions, furniture placement, and orientation.',
    'Do NOT add text labels, watermarks, compass roses, title blocks, or outer sheet borders — leave clean margins.',
  ];
  if (extraNotes.trim()) parts.push(`Additional style instructions: ${extraNotes.trim()}.`);
  return parts.join(' ');
}

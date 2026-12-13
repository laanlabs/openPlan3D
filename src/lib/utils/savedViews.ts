// Saved 3D views (issue #182): the list kept on the project as `savedViews`, and the conversion between a
// view's plan coordinates and the 3D scene. No three.js here, so the store and the validator can use it;
// the camera itself is handled in utils/viewer3d/savedViewCamera.ts.
import type { Project, SavedView } from '$lib/models/types';

export const MAX_SAVED_VIEWS = 100;
export const MAX_VIEW_NAME_LENGTH = 60;
export const MIN_VIEW_FOV = 10;
export const MAX_VIEW_FOV = 120;
/** No coordinate of a view may be further than this from the plan's origin, in cm (10 km). */
export const MAX_VIEW_COORDINATE = 1_000_000;
/** The Eye Height slider of the walkthrough, in cm. A walking view is shown at a height within it. */
export const MIN_EYE_HEIGHT = 80;
export const MAX_EYE_HEIGHT = 220;
/** How far in front of the camera a walking view's `target` is put, in cm. */
export const WALK_TARGET_DISTANCE = 100;

/** Everything a view records about the camera and the 3D view's settings: a SavedView without id, name and floor. */
export type ViewPose = Omit<SavedView, 'id' | 'name' | 'floorId'>;
type Point3 = { x: number; y: number; z: number };

/** Names are one line, trimmed and capped; an empty result means "no name given". */
export function cleanViewName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, MAX_VIEW_NAME_LENGTH).trim();
}

/** The first of `label(1)`, `label(2)`, … that no view carries yet ("View 3"). */
export function defaultViewName(views: readonly Pick<SavedView, 'name'>[], label: (n: number) => string): string {
  const taken = new Set(views.map(view => view.name));
  for (let n = views.length + 1; ; n++) if (!taken.has(label(n))) return label(n);
}

const round = (value: number) => Math.round(value * 1e4) / 1e4 || 0;
const roundPoint = (p: Point3): Point3 => ({ x: round(p.x), y: round(p.y), z: round(p.z) });
const validPoint = (p: unknown): p is Point3 => !!p && typeof p === 'object'
  && (['x', 'y', 'z'] as const).every(axis => { const v = (p as Point3)[axis]; return typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= MAX_VIEW_COORDINATE; });

/** Whether a pose can be saved: finite coordinates in range, a direction to look in and a usable field of view. */
export function validViewPose(pose: ViewPose): boolean {
  return (pose.mode === 'walk' || pose.mode === 'orbit') && validPoint(pose.position) && validPoint(pose.target)
    && (pose.position.x !== pose.target.x || pose.position.y !== pose.target.y || pose.position.z !== pose.target.z)
    && typeof pose.fov === 'number' && pose.fov >= MIN_VIEW_FOV && pose.fov <= MAX_VIEW_FOV
    && (pose.otherFloors === undefined || pose.otherFloors === 'translucent' || pose.otherFloors === 'solid');
}

/** The pose as it is written to the file: a tenth of a micrometre is precision enough, and settings that are
 *  off (or that do nothing, like the other floors' style while they are hidden) are left out. */
export function normalizedPose(pose: ViewPose): ViewPose {
  return {
    mode: pose.mode, position: roundPoint(pose.position), target: roundPoint(pose.target), fov: round(pose.fov),
    ...(pose.allFloors ? { allFloors: true as const, ...(pose.otherFloors === 'solid' ? { otherFloors: 'solid' as const } : {}) } : {}),
    ...(pose.seeThroughWalls ? { seeThroughWalls: true as const } : {}),
  };
}

/** An id no other view has. It is given once and kept for the life of the view. */
export function newViewId(views: readonly Pick<SavedView, 'id'>[], random: () => number = Math.random): string {
  const taken = new Set(views.map(view => view.id));
  for (;;) {
    const id = `view-${random().toString(36).slice(2, 10).padEnd(8, '0')}`;
    if (!taken.has(id)) return id;
  }
}

/** The list with a new view at the end, or null when the pose or the list cannot take it. */
export function withAddedView(views: readonly SavedView[], floorId: string, name: string, pose: ViewPose, random?: () => number): { views: SavedView[]; id: string } | null {
  const clean = cleanViewName(name);
  if (!clean || !floorId || views.length >= MAX_SAVED_VIEWS || !validViewPose(pose)) return null;
  const id = newViewId(views, random);
  return { views: [...views, { id, name: clean, floorId, ...normalizedPose(pose) }], id };
}

/** The list with one view renamed, or null when nothing would change. */
export function withRenamedView(views: readonly SavedView[], id: string, name: string): SavedView[] | null {
  const clean = cleanViewName(name), view = views.find(view => view.id === id);
  if (!view || !clean || view.name === clean) return null;
  return views.map(view => view.id === id ? { ...view, name: clean } : view);
}

/** The list with one view's camera, settings and floor replaced; its id, name and place in the list stay. Null when nothing would change. */
export function withUpdatedView(views: readonly SavedView[], id: string, floorId: string, pose: ViewPose): SavedView[] | null {
  const view = views.find(view => view.id === id);
  if (!view || !floorId || !validViewPose(pose)) return null;
  // Fields this version does not know stay on the view; the settings it does know are rewritten whole.
  const kept: Record<string, unknown> = { ...view };
  for (const key of ['mode', 'position', 'target', 'fov', 'allFloors', 'otherFloors', 'seeThroughWalls']) delete kept[key];
  const next = { ...kept, floorId, ...normalizedPose(pose) } as SavedView;
  if (JSON.stringify(next) === JSON.stringify(view)) return null;
  return views.map(view => view.id === id ? next : view);
}

/** The list without one view, or null when it is not there. */
export function withoutView(views: readonly SavedView[], id: string): SavedView[] | null {
  return views.some(view => view.id === id) ? views.filter(view => view.id !== id) : null;
}

/** Drop the views whose floor is gone, and the list itself once empty. Changes `project` in place; true when it did. */
export function pruneSavedViews(project: Pick<Project, 'floors' | 'savedViews'>): boolean {
  if (!project.savedViews) return false;
  const floors = new Set(project.floors.map(floor => floor.id));
  const kept = project.savedViews.filter(view => floors.has(view.floorId));
  if (kept.length === project.savedViews.length && kept.length > 0) return false;
  if (kept.length) project.savedViews = kept; else delete project.savedViews;
  return true;
}

/** Plan point (x, y, height above the floor) to the 3D scene's (x, up, z), for a floor standing at `floorY`. */
export function viewPointToScene(point: Point3, floorY: number): Point3 {
  return { x: point.x, y: point.z + floorY, z: point.y };
}

/** The 3D scene's (x, up, z) to a plan point (x, y, height above the floor standing at `floorY`). */
export function scenePointToView(point: Point3, floorY: number): Point3 {
  return { x: point.x, y: point.z, z: point.y - floorY };
}

/** A walking view's `target`: WALK_TARGET_DISTANCE along the (scene) direction the camera faces. */
export function walkTarget(position: Point3, direction: Point3): Point3 {
  const length = Math.hypot(direction.x, direction.y, direction.z) || 1;
  return { x: position.x + direction.x / length * WALK_TARGET_DISTANCE, y: position.y + direction.y / length * WALK_TARGET_DISTANCE,
    z: position.z + direction.z / length * WALK_TARGET_DISTANCE };
}

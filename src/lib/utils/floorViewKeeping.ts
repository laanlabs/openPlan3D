import type { FramingContext } from './sceneFraming';

// Settings > "Keep the view when changing floors" (issue #161). Off, another floor shows its own
// view: the plan fits a floor on its first visit and restores its pan and zoom afterwards, and the
// 3D view fits the scene again. On, the view stays where it is.

/** 2D: whether the plan keeps its pan and zoom for this change of view key, the canvas's
 * JSON [project id, floor id]. Only another floor of the same project counts. */
export function keepsPlanView(enabled: boolean | undefined, previousKey: string | null, nextKey: string | null): boolean {
  if (!enabled || !previousKey || !nextKey || previousKey === nextKey) return false;
  return JSON.parse(previousKey)[0] === JSON.parse(nextKey)[0];
}

/** 3D: whether a scene rebuild keeps the orbit viewpoint instead of fitting the scene again. Only
 * another active floor does; a new project and the all-floors toggle are still fitted. */
export function keepsViewpoint(enabled: boolean | undefined, previous: FramingContext | null, next: FramingContext): boolean {
  return !!enabled && previous !== null && previous.projectId === next.projectId
    && previous.stacked === next.stacked && previous.floorId !== next.floorId;
}

/** 3D: carry the viewpoint to the new floor. The camera and the point it orbits rise by the
 * difference in floor height in the scene, so the horizontal position and the direction stay: the
 * user looks at the same spot one storey up or down. (Showing one floor, every floor is built at
 * height 0 and the rise is 0; stacked, it is the difference in floor elevation.) */
export function raiseViewpoint(position: { y: number }, target: { y: number }, rise: number) {
  if (!Number.isFinite(rise)) return;
  position.y += rise;
  target.y += rise;
}

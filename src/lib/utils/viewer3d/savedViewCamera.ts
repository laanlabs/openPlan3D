// Saved 3D views (issue #182): reading the 3D viewer's camera into a view and putting it back. The viewer
// hands over the few things it owns through SavedViewHost; the plan-coordinate maths is in utils/savedViews.ts.
import * as THREE from 'three';
import type { SavedView } from '$lib/models/types';
import { MAX_EYE_HEIGHT, MIN_EYE_HEIGHT, scenePointToView, viewPointToScene, walkTarget, type ViewPose } from '$lib/utils/savedViews';

/** The viewer settings a view records besides the camera. */
export interface ViewerLook {
  /** Walkthrough Mode is on. */
  walk: boolean;
  allFloors: boolean;
  otherFloors: 'translucent' | 'solid';
  seeThroughWalls: boolean;
}

/** What ThreeViewer.svelte lends to this module. */
export interface SavedViewHost {
  camera(): THREE.PerspectiveCamera;
  /** The orbit controls: only their target and update() are used. */
  controls(): { target: THREE.Vector3; enableDamping: boolean; update(): unknown };
  /** Height of the active floor's surface in the scene, in cm. */
  floorY(): number;
  look(): ViewerLook;
  /** Switch the viewer to these settings (rebuilding the scene if it must) and to walking at `eyeHeight` cm, or to orbiting.
   *  The host gives the user's own eye height and field of view back when the view is left. */
  setLook(look: ViewerLook, eyeHeight: number): void;
  /** Ask for a new frame. */
  render(): void;
  /** Give the mouse back while walking, without leaving the walkthrough, so the list can be used. */
  freePointer(): void;
}

/** The camera and settings as they are now, for the active floor. */
export function captureViewPose(host: SavedViewHost): ViewPose {
  const camera = host.camera(), look = host.look(), floorY = host.floorY();
  const target = look.walk ? walkTarget(camera.position, camera.getWorldDirection(new THREE.Vector3())) : host.controls().target;
  return {
    mode: look.walk ? 'walk' : 'orbit',
    position: scenePointToView(camera.position, floorY), target: scenePointToView(target, floorY), fov: camera.fov,
    allFloors: look.allFloors, otherFloors: look.otherFloors, seeThroughWalls: look.seeThroughWalls,
  };
}

/**
 * Show a saved view whose floor is already the active one. The change is immediate: no flight through
 * walls, and nothing for "reduce motion" to switch off.
 */
export function showSavedView(host: SavedViewHost, view: ViewPose | SavedView) {
  const now = host.look();
  // A walker stands at a height the Eye Height slider can show. A file that puts one higher or lower is shown
  // at the nearest height it allows, looking in the same direction.
  const eye = Math.min(MAX_EYE_HEIGHT, Math.max(MIN_EYE_HEIGHT, view.position.z));
  const lift = view.mode === 'walk' ? eye - view.position.z : 0;
  // The other floors' style is only part of a view that shows them; otherwise the viewer keeps its own.
  host.setLook({ walk: view.mode === 'walk', allFloors: !!view.allFloors,
    otherFloors: view.allFloors ? view.otherFloors ?? 'translucent' : now.otherFloors, seeThroughWalls: !!view.seeThroughWalls },
    eye);
  // Only now: showing all floors moves the active floor to its height in the stack.
  const floorY = host.floorY(), camera = host.camera(), controls = host.controls();
  const position = viewPointToScene(view.position, floorY + lift), target = viewPointToScene(view.target, floorY + lift);
  if (camera.fov !== view.fov) { camera.fov = view.fov; camera.updateProjectionMatrix(); }
  if (view.mode === 'orbit') {
    // Let the controls use up any turn still in flight, so it is not added to the saved pose.
    const damping = controls.enableDamping;
    controls.enableDamping = false;
    controls.update();
    controls.enableDamping = damping;
    camera.position.set(position.x, position.y, position.z);
    controls.target.set(target.x, target.y, target.z);
    controls.update();
  } else {
    camera.position.set(position.x, position.y, position.z);
    camera.lookAt(target.x, target.y, target.z);
    // Leaving Walkthrough afterwards, the orbit view turns around the spot ahead instead of swinging back to an old one.
    controls.target.set(target.x, target.y, target.z);
  }
  host.render();
}

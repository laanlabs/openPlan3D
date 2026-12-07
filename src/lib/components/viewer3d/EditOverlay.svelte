<script module lang="ts">
  import PlanNotice from '$lib/components/editor/PlanNotice.svelte';
  import type * as THREE_NS from 'three';
  import type { OrbitControls as Orbit } from 'three/examples/jsm/controls/OrbitControls.js';
  import type { PickTag as Tag } from '$lib/utils/viewerPicking';

  /** What the overlay needs from the viewer that owns the scene. Accessors, because the viewer creates these after mounting. */
  export interface EditViewer {
    camera(): THREE_NS.PerspectiveCamera;
    canvas(): HTMLCanvasElement;
    /** The group holding the active floor's tagged objects. */
    root(): THREE_NS.Group;
    /** World height of the active floor (non-zero while floors are stacked). */
    floorY(): number;
    controls(): Orbit;
    /** The selectable element under a client position, with the point hit. */
    pick(clientX: number, clientY: number): { tag: Tag; point: THREE_NS.Vector3 } | null;
    render(): void;
  }
  /** view: outline only. edit: handles and dragging. busy: another edit-mode tool owns the pointer. walk: nothing. */
  export type EditOverlayMode = 'view' | 'edit' | 'busy' | 'walk';
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import { get } from 'svelte/store';
  import * as THREE from 'three';
  import { t } from '$lib/i18n';
  import type { Floor, FurnitureItem, Point } from '$lib/models/types';
  import {
    activeFloor, selectedElementId, selectedElementIds, selectedRoomId, detectedRoomsStore, snapEnabled,
    beginUndoGroup, endUndoGroup, removeElement, undo, redo,
  } from '$lib/stores/project';
  import { projectSettings, formatLength } from '$lib/stores/settings';
  import { SNAP } from '$lib/utils/canvasInteraction';
  import { defaultFurnitureElevation, placedFurnitureY } from '$lib/utils/furnitureElevation';
  import { restingElevation } from '$lib/utils/furnitureStacking';
  import { hasOpenModal } from '$lib/utils/modalDialog';
  import { resolveRoomGeometry } from '$lib/utils/roomDetection';
  import { isControlKey, isEditingField } from '$lib/utils/shortcuts';
  import {
    gizmoHandles, gizmoStart, movableElement, previewFurniture, writeGizmoDrag,
    type GizmoHandle as Handle, type GizmoResult, type Movable,
  } from '$lib/utils/viewerEditing';
  import {
    arrowPlanAxis, draggedElevation, draggedRotation, furnitureDragTarget, planAngle, rayHeightAt, rayOnFloor, snapPlanPoint, unitsPerPixel,
    type PlanSnap,
  } from '$lib/utils/viewerGizmo';
  import { BOX_EDGES, orientedCorners, outlinePath, screenPoint } from '$lib/utils/viewerOverlay';
  import { pickKindOf, roomPickId, type PickKind, type PickTag } from '$lib/utils/viewerPicking';

  let { viewer, mode }: { viewer: EditViewer; mode: EditOverlayMode } = $props();

  let halo: SVGPathElement, line: SVGPathElement;
  let buttons = $state<Record<Handle, HTMLButtonElement | undefined>>({ move: undefined, rotate: undefined, raise: undefined });
  let readout: HTMLDivElement;
  let readoutText = $state('');

  /** The selection as the 3D view can show it: an element with a 3D shape, else a room. */
  function selection(floor = get(activeFloor)): (PickTag & { floor: Floor }) | null {
    if (!floor) return null;
    const id = get(selectedElementId), room = get(selectedRoomId);
    const kind = id ? pickKindOf(floor, id) : null;
    if (id && kind) return { kind, id, floor };
    return room ? { kind: 'room', id: room, floor } : null;
  }

  function movable(): Movable | null {
    const selected = selection();
    return selected && movableElement(selected.floor, selected);
  }

  /** The active floor's scene objects of one kind, by element id (the viewer tags them as it builds). */
  function taggedObjects(kind: PickKind): Map<string, THREE.Object3D[]> {
    const found = new Map<string, THREE.Object3D[]>();
    for (const child of viewer.root().children) {
      const pick = child.userData.pick as PickTag | undefined;
      if (pick?.kind !== kind || child.userData.stackedFloor) continue;
      const list = found.get(pick.id);
      if (list) list.push(child); else found.set(pick.id, [child]);
    }
    return found;
  }

  // ── Selection ──

  /** Select what a click reached (null clears). One element at a time in 3D; a room goes through the room selection, as on the plan. */
  export function select(tag: PickTag | null) {
    finish(false);
    if (tag?.kind === 'room') {
      const floor = get(activeFloor);
      const rooms = floor ? resolveRoomGeometry(floor, get(detectedRoomsStore)).map(face => face.room) : [];
      // Properties and updateRoom look a detected room up in this store; the plan canvas that fills it is not mounted in 3D.
      detectedRoomsStore.set(rooms);
      selectedElementId.set(null);
      selectedElementIds.set(new Set());
      selectedRoomId.set(rooms.find(room => roomPickId(room.walls) === tag.id)?.id ?? null);
      return;
    }
    selectedRoomId.set(null);
    selectedElementIds.set(new Set());
    selectedElementId.set(tag?.id ?? null);
  }

  /** Escape: stop a drag, else clear the selection. False when there was nothing to do. */
  export function escape(): boolean {
    if (drag) { finish(false); return true; }
    if (get(selectedElementId) === null && get(selectedRoomId) === null) return false;
    select(null);
    return true;
  }

  /** Pointer cursor over a selectable element: the selected one can be dragged with the mouse. */
  export function cursor(tag: PickTag): string {
    const target = mode === 'edit' ? movable() : null;
    return target && target.kind === tag.kind && target.item.id === tag.id ? 'move' : 'pointer';
  }

  // ── Outline and handle placement ──

  let stale = true;
  let outlined: THREE.Object3D[] = [];
  let roomEdges: [THREE.Vector3, THREE.Vector3][] = [];
  /** The outlined box as last drawn: where the handles sit and where drags measure from. */
  let frame: { center: THREE.Vector3; top: THREE.Vector3; base: THREE.Vector3; radius: number } | null = null;

  /** The viewer rebuilt its scene: the objects found before are gone. */
  export function sceneRebuilt() {
    stale = true;
    if (drag) preview();
  }

  function gather(selected: NonNullable<ReturnType<typeof selection>>) {
    outlined = []; roomEdges = [];
    if (selected.kind === 'room') {
      const face = resolveRoomGeometry(selected.floor, get(detectedRoomsStore)).find(entry => entry.room.id === selected.id);
      const y = viewer.floorY() + 2;
      const points = (face?.polygon ?? []).map(point => new THREE.Vector3(point.x, y, point.y));
      roomEdges = points.map((point, index) => [point, points[(index + 1) % points.length]]);
    } else if (selected.kind !== 'wall') {
      // A selected wall keeps the tint the viewer has always given it.
      outlined = taggedObjects(selected.kind).get(selected.id) ?? [];
    }
    stale = false;
  }

  /** Plan rotation the outline box follows. */
  function outlineRotation(selected: NonNullable<ReturnType<typeof selection>>): number {
    const { floor, id } = selected;
    if (drag && drag.target.item.id === id) return drag.result.rotation;
    if (selected.kind === 'furniture') return floor.furniture.find(item => item.id === id)?.rotation ?? 0;
    if (selected.kind === 'stair') return floor.stairs?.find(item => item.id === id)?.rotation ?? 0;
    if (selected.kind === 'door' || selected.kind === 'window') {
      const opening = [...floor.doors, ...floor.windows].find(item => item.id === id);
      const wall = floor.walls.find(item => item.id === opening?.wallId);
      return wall ? planAngle(wall.start, wall.end) : 0;
    }
    return 0;
  }

  /** Where each handle was last drawn, in canvas pixels; absent while hidden. */
  let placed: Partial<Record<Handle, { x: number; y: number }>> = {};

  function place(handle: Handle, point: { x: number; y: number } | null, width: number, height: number) {
    const button = buttons[handle];
    if (!button) return;
    const shown = !!point && point.x >= 0 && point.x <= width && point.y >= 0 && point.y <= height;
    button.style.display = shown ? 'flex' : 'none';
    if (shown) {
      placed[handle] = point!;
      button.style.transform = `translate(${point!.x.toFixed(1)}px, ${point!.y.toFixed(1)}px) translate(-50%, -50%)`;
    } else delete placed[handle];
  }

  /** Redraw over the frame the viewer just rendered. The viewer calls this after every render. */
  export function refresh() {
    if (!halo) return;
    const camera = viewer.camera(), canvas = viewer.canvas();
    const width = canvas.clientWidth, height = canvas.clientHeight;
    const selected = mode === 'walk' ? null : selection();
    let d = '';
    frame = null;
    if (selected) {
      if (stale) gather(selected);
      if (selected.kind === 'room') d = outlinePath(roomEdges, camera, width, height);
      else {
        const corners = orientedCorners(outlined, outlineRotation(selected));
        if (corners) {
          d = outlinePath(BOX_EDGES.map(([from, to]) => [corners[from], corners[to]] as const), camera, width, height);
          const mean = (points: THREE.Vector3[]) => points.reduce((sum, point) => sum.add(point), new THREE.Vector3()).divideScalar(points.length);
          const base = mean(corners.slice(0, 4));
          frame = { center: mean(corners), top: mean(corners.slice(4)), base, radius: base.distanceTo(corners[0]) };
        }
      }
    }
    halo.setAttribute('d', d);
    line.setAttribute('d', d);

    const target = mode === 'edit' && frame ? movable() : null;
    const handles = gizmoHandles(target);
    const at = (handle: Handle, point: () => { x: number; y: number } | null) => place(handle, handles.includes(handle) ? point() : null, width, height);
    // Around the item, never on it: raise above its top, move below its base, turn beside its footprint.
    const beside = (point: { x: number; y: number } | null, dx: number, dy: number) => point && { x: point.x + dx, y: point.y + dy };
    at('raise', () => beside(screenPoint(frame!.top, camera, width, height), 0, -44));
    at('move', () => beside(screenPoint(frame!.base, camera, width, height), 0, 40));
    at('rotate', () => {
      if (drag?.handle === 'rotate') return drag.pointer;
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).setY(0).normalize();
      return beside(screenPoint(right.multiplyScalar(frame!.radius).add(frame!.base), camera, width, height), 40, 0);
    });

    const label = drag?.moved && drag.handle !== 'move' ? placed[drag.handle] : undefined;
    readout.style.display = label ? 'block' : 'none';
    if (label) {
      // Beside the handle; a long readout ("Hauteur par rapport au sol : 91 cm") moves to its other side at the right edge.
      const room = (readout.parentElement?.clientWidth ?? Infinity) - (label.x + 26) - 4;
      const x = readout.offsetWidth > room ? Math.max(4, label.x - 26 - readout.offsetWidth) : label.x + 26;
      readout.style.transform = `translate(${x.toFixed(1)}px, ${label.y.toFixed(1)}px) translate(0, -50%)`;
    }
  }

  // ── Dragging ──

  interface Drag {
    handle: Handle;
    target: Movable;
    pointerId: number;
    element: HTMLElement;
    startX: number; startY: number;
    moved: boolean;
    /** Orbit controls were switched off for this press (a drag that began on the item itself). */
    suspended: boolean;
    pointer: { x: number; y: number };
    /** move: level of the plane dragged across, the grab point's offset from the item's position, and how far a ray may reach. */
    planeY: number; offset: Point; reach: number;
    /** rotate: plan angle of the pointer when the drag began. */
    fromAngle: number;
    /** raise: world height under the pointer at the start (null: measure in pixels), and cm per pixel there. */
    fromHeight: number | null; perPixel: number; magnets: number[];
    /** What the drag has reached so far. */
    result: GizmoResult;
  }
  let drag: Drag | null = null;
  const raycaster = new THREE.Raycaster();

  function rayAt(clientX: number, clientY: number): THREE.Ray {
    const rect = viewer.canvas().getBoundingClientRect();
    raycaster.setFromCamera(new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1), viewer.camera());
    return raycaster.ray;
  }

  function snapRules(): PlanSnap {
    const settings = get(projectSettings);
    return { enabled: get(snapEnabled), snapToGrid: settings.snapToGrid, gridSize: settings.gridSize, snapToWalls: settings.snapToWalls };
  }

  function begin(handle: Handle, event: PointerEvent, element: HTMLElement, grab: THREE.Vector3 | null, suspended = false): boolean {
    const target = movable();
    if (!target || !frame || !gizmoHandles(target).includes(handle)) return false;
    const camera = viewer.camera(), ray = rayAt(event.clientX, event.clientY);
    const result = gizmoStart(target), { position } = result;
    const distance = camera.position.distanceTo(frame.center);
    const rect = viewer.canvas().getBoundingClientRect();
    const next: Drag = {
      handle, target, pointerId: event.pointerId, element, startX: event.clientX, startY: event.clientY, moved: false, suspended,
      pointer: { x: event.clientX - rect.left, y: event.clientY - rect.top },
      planeY: 0, offset: { x: 0, y: 0 }, reach: Math.max(3000, distance * 4), fromAngle: 0, fromHeight: null, perPixel: 0, magnets: [],
      result,
    };
    if (handle === 'move') {
      next.planeY = grab?.y ?? frame.center.y;
      const point = rayOnFloor(ray, next.planeY, next.reach);
      if (!point) return false;
      next.offset = { x: position.x - point.x, y: position.y - point.y };
    } else if (handle === 'rotate') {
      next.planeY = frame.base.y;
      const point = rayOnFloor(ray, next.planeY, next.reach);
      if (!point) return false;
      next.fromAngle = planAngle(position, point);
    } else if (target.kind === 'furniture') {
      next.fromHeight = rayHeightAt(ray, { x: position.x, z: position.y });
      next.perPixel = unitsPerPixel(distance, camera.getEffectiveFOV(), rect.height);
      const floor = get(activeFloor);
      const surface = floor ? restingElevation(target.item, floor.furniture) : null;
      next.magnets = [defaultFurnitureElevation(target.item), ...(surface === null ? [] : [surface])];
    }
    drag = next;
    try { element.setPointerCapture(event.pointerId); } catch { /* The pointer is already gone; the release ends the drag. */ }
    return true;
  }

  function move(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (!drag.moved) {
      // A press that barely moves is a click, never a snapped move. On the item itself the viewer reads up to 5 px as a click.
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) <= (drag.suspended ? 5 : 3)) return;
      drag.moved = true;
      // Nothing is written until release, but the open group makes edits from outside the editor wait for the gesture.
      beginUndoGroup();
    }
    const floor = get(activeFloor);
    if (!floor) return;
    const rect = viewer.canvas().getBoundingClientRect();
    drag.pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    const ray = rayAt(event.clientX, event.clientY);
    const { target, result } = drag, start = gizmoStart(target);
    if (drag.handle === 'move') {
      const point = rayOnFloor(ray, drag.planeY, drag.reach);
      if (!point) return;
      const base = { x: point.x + drag.offset.x, y: point.y + drag.offset.y };
      if (target.kind === 'furniture') {
        const landed = furnitureDragTarget(base, target.item, floor.walls, snapRules(), start.rotation);
        result.position = landed.position; result.rotation = landed.rotation;
      } else result.position = snapPlanPoint(base, snapRules());
    } else if (drag.handle === 'rotate') {
      const point = rayOnFloor(ray, drag.planeY, drag.reach);
      if (!point || Math.hypot(point.x - start.position.x, point.y - start.position.y) < 1) return;
      result.rotation = draggedRotation(start.rotation, drag.fromAngle, planAngle(start.position, point), event.shiftKey);
      readoutText = `${result.rotation}°`;
    } else {
      let delta: number;
      if (drag.fromHeight === null) delta = (drag.startY - event.clientY) * drag.perPixel;
      else {
        const height = rayHeightAt(ray, { x: start.position.x, z: start.position.y });
        if (height === null) return;
        delta = height - drag.fromHeight;
      }
      // From the effective height: an item with none saved starts at its catalog default, not at the floor.
      result.elevation = draggedElevation(start.elevation, delta, drag.magnets, Math.max(1.5, drag.perPixel * 5));
      readoutText = $t('viewerEdit.height', { value: formatLength(result.elevation, get(projectSettings).units) });
    }
    preview();
  }

  /**
   * Show the drag on the scene's own objects, without writing the project: a write rebuilds the whole
   * scene, and models would flicker back to their placeholders on every frame. Furniture is shown as
   * previewFurniture stacks it, the rule the store applies on release.
   */
  function preview() {
    const floor = get(activeFloor);
    if (!drag || !floor) return;
    const { target, result } = drag;
    if (target.kind === 'furniture') showFurniture(previewFurniture(floor, target.item, drag.handle, result));
    else for (const object of taggedObjects(target.kind).get(target.item.id) ?? []) {
      object.position.x = result.position.x; object.position.z = result.position.y;
      if (target.kind === 'stair') object.rotation.y = -result.rotation * Math.PI / 180;
    }
    viewer.render();
  }

  /** Stand each furniture model where `furniture` has it, as the viewer's own build does. */
  function showFurniture(furniture: readonly FurnitureItem[]) {
    const objects = taggedObjects('furniture'), floorY = viewer.floorY();
    for (const item of furniture) for (const object of objects.get(item.id) ?? []) {
      object.position.set(item.position.x, floorY + placedFurnitureY(item), item.position.y);
      object.rotation.y = -item.rotation * Math.PI / 180;
    }
  }

  /** Put every previewed object back where the project has it. */
  function restore(state: Drag) {
    const floor = get(activeFloor);
    if (!floor) return;
    if (state.target.kind === 'furniture') { showFurniture(floor.furniture); return; }
    const { kind, item } = state.target;
    for (const object of taggedObjects(kind).get(item.id) ?? []) {
      object.position.x = item.position.x; object.position.z = item.position.y;
      if (kind === 'stair') object.rotation.y = -item.rotation * Math.PI / 180;
    }
  }

  /** End the drag in progress: write it, or put the scene back as it was. One drag is one Undo step. */
  function finish(write: boolean) {
    const state = drag;
    if (!state) return;
    drag = null;
    readoutText = '';
    try { state.element.releasePointerCapture(state.pointerId); } catch { /* Already released. */ }
    if (state.suspended) viewer.controls().enabled = true;
    if (state.moved) {
      // A drag that ends where it began writes nothing, so the rebuild that would drop the preview never comes.
      restore(state);
      const floor = get(activeFloor);
      endUndoGroup(write && floor ? writeGizmoDrag(floor, state.target, state.handle, state.result) : undefined);
    }
    viewer.render();
  }

  /** Only a release writes; a cancelled pointer or a lost capture puts the item back. */
  function release(event: PointerEvent) {
    if (drag && event.pointerId === drag.pointerId) finish(event.type === 'pointerup');
  }

  function grabHandle(handle: Handle, event: PointerEvent) {
    if (event.button !== 0 || drag || mode !== 'edit') return;
    begin(handle, event, event.currentTarget as HTMLElement, null);
  }

  /**
   * A mouse or pen press on the selected item drags it across the floor. Touch keeps every drag on
   * the canvas for orbiting and uses the handles; a modifier key leaves the press to the orbit
   * controls as well. Whichever action the controls give the primary button, it is suspended for
   * this press only, through `enabled`, so no button mapping is assumed here.
   */
  function grabItem(event: PointerEvent) {
    const canvas = viewer.canvas(), controls = viewer.controls();
    if (mode !== 'edit' || drag || event.target !== canvas || event.button !== 0 || event.pointerType === 'touch'
      || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || !controls.enabled) return;
    const target = movable();
    const picked = target && viewer.pick(event.clientX, event.clientY);
    if (!target || !picked || picked.tag.kind !== target.kind || picked.tag.id !== target.item.id) return;
    if (begin('move', event, canvas, picked.point, true)) controls.enabled = false;
  }

  // ── Keyboard ──

  /** Arrow keys on a focused handle do what dragging it does, one Undo step per press. Shift: 10 cm for height, 1° for turning. */
  function nudge(handle: Handle, event: KeyboardEvent) {
    const target = mode === 'edit' && !drag ? movable() : null;
    const floor = get(activeFloor);
    if (!target || !floor || !gizmoHandles(target).includes(handle) || !event.key.startsWith('Arrow') || event.ctrlKey || event.metaKey || event.altKey) return;
    const result = gizmoStart(target);
    const forward = event.key === 'ArrowUp' || event.key === 'ArrowRight' ? 1 : -1;
    if (handle === 'raise') {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      result.elevation = draggedElevation(result.elevation, forward * (event.shiftKey ? 10 : 1));
    } else if (handle === 'rotate') {
      result.rotation = draggedRotation(result.rotation, 0, forward * (event.shiftKey ? 1 : 15));
    } else {
      const matrix = viewer.camera().matrixWorld;
      const flat = (vector: THREE.Vector3): Point => ({ x: vector.x, y: vector.z });
      // Screen-up on the floor: the camera's up and its line of sight both lean that way, whichever is flatter.
      const ahead = new THREE.Vector3().setFromMatrixColumn(matrix, 1).sub(new THREE.Vector3().setFromMatrixColumn(matrix, 2));
      const axis = arrowPlanAxis(event.key, flat(new THREE.Vector3().setFromMatrixColumn(matrix, 0)), flat(ahead));
      if (!axis) return;
      const rules = snapRules();
      const step = rules.enabled ? (rules.snapToGrid ? rules.gridSize : SNAP) : 1;
      result.position = { x: result.position.x + axis.x * step, y: result.position.y + axis.y * step };
    }
    event.preventDefault();
    beginUndoGroup();
    endUndoGroup(writeGizmoDrag(floor, target, handle, result));
  }

  /** Undo, Redo and Delete in the 3D view; the plan canvas, which handles them in 2D, is not mounted here. */
  function onKeyDown(event: KeyboardEvent) {
    if (mode === 'walk' || event.defaultPrevented || hasOpenModal() || isEditingField(event.target)) return;
    const key = event.key.toLowerCase();
    if (event.ctrlKey || event.metaKey) {
      if (event.altKey || (key !== 'z' && key !== 'y')) return;
      event.preventDefault();
      finish(false);
      if (key === 'y' || event.shiftKey) redo(); else undo();
      return;
    }
    if (mode !== 'edit' || event.altKey || isControlKey(event) || (event.key !== 'Delete' && event.key !== 'Backspace')) return;
    const selected = selection();
    if (!selected || selected.kind === 'room') return;
    event.preventDefault();
    finish(false);
    removeElement(selected.id);
    selectedElementId.set(null);
  }

  $effect(() => {
    if (mode !== 'edit') finish(false);
    // Leaving edit mode clears the element selection in the viewer; the room selection goes with it.
    if (mode === 'view' || mode === 'walk') selectedRoomId.set(null);
    // Walkthrough frames do not pass through here, so hide or show for the new mode now.
    refresh();
  });

  onMount(() => {
    const canvas = viewer.canvas(), parent = canvas.parentElement!;
    // On the parent in the capture phase: the press must be claimed before the orbit controls, which listen on the canvas, see it.
    parent.addEventListener('pointerdown', grabItem, true);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('lostpointercapture', release);
    // A plan or element-selection change that shows makes the viewer draw a frame itself; asking for one on every
    // project write (autosave stamps included) would wake an idle view. Only the room selection is ours to redraw.
    const forget = () => { stale = true; };
    const stops = [activeFloor.subscribe(forget), selectedElementId.subscribe(forget), selectedRoomId.subscribe(() => { stale = true; viewer.render(); })];
    return () => {
      finish(false);
      for (const stop of stops) stop();
      parent.removeEventListener('pointerdown', grabItem, true);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', release);
      canvas.removeEventListener('pointercancel', release);
      canvas.removeEventListener('lostpointercapture', release);
    };
  });

  const HANDLES: { handle: Handle; label: 'viewerEdit.move' | 'viewerEdit.rotate' | 'viewerEdit.raise'; icon: string }[] = [
    { handle: 'move', label: 'viewerEdit.move', icon: 'M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3' },
    { handle: 'rotate', label: 'viewerEdit.rotate', icon: 'M20 12a8 8 0 1 1-2.6-5.9M20 4v5h-5' },
    { handle: 'raise', label: 'viewerEdit.raise', icon: 'M12 3v18M12 3l-4 4M12 3l4 4M12 21l-4-4M12 21l4-4' },
  ];
</script>

<svelte:window onkeydown={onKeyDown} />

<!-- Drawn over the canvas, not in it: the outline and handles stay out of screenshots and exports. White under blue reads on a light or a dark backdrop. -->
<div class="pointer-events-none absolute inset-0 overflow-hidden" data-edit-overlay>
  <svg class="absolute inset-0 h-full w-full" aria-hidden="true">
    <path bind:this={halo} fill="none" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" />
    <path bind:this={line} fill="none" stroke="#2563eb" stroke-width="2" stroke-linecap="round" stroke-dasharray="7 5" />
  </svg>
  {#each HANDLES as { handle, label, icon } (handle)}
    <button
      type="button" bind:this={buttons[handle]} style="display: none"
      class="pointer-events-auto absolute left-0 top-0 h-9 w-9 touch-none items-center justify-center rounded-full border-2 border-blue-600 bg-white text-blue-700 shadow-md ring-1 ring-black/40 hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 {handle === 'move' ? 'cursor-move' : handle === 'raise' ? 'cursor-ns-resize' : 'cursor-grab'}"
      aria-label={$t(label)} title={$t(label)} data-edit-handle={handle}
      onpointerdown={event => grabHandle(handle, event)} onpointermove={move} onpointerup={release} onpointercancel={release} onlostpointercapture={release}
      onkeydown={event => nudge(handle, event)}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={icon} /></svg>
    </button>
  {/each}
  <div bind:this={readout} role="status" style="display: none"
    class="absolute left-0 top-0 whitespace-nowrap rounded bg-black/80 px-2 py-1 text-xs font-medium text-white">{readoutText}</div>
  <!-- Why an edit of a locked wall did nothing; the 2D canvas, which also shows it, is not mounted in 3D. -->
  <div class="pointer-events-auto"><PlanNotice /></div>
</div>

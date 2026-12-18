// Touch input on the plan (phones and tablets). One finger drives the mouse handlers through
// synthetic MouseEvents, so every tool works unchanged; two fingers pinch-zoom and pan. The
// component adds these listeners itself in onMount with { passive: false }: they must call
// preventDefault to stop scrolling and the browser's compatibility mouse events, which would run
// the handlers twice. Moved out of FloorPlanCanvas.svelte unchanged.
import type { Editor2D } from './context';

export function dispatchMouse(ed: Editor2D, type: 'mousedown' | 'mousemove' | 'mouseup' | 'click' | 'dblclick', clientX: number, clientY: number) {
  ed.canvas.dispatchEvent(new MouseEvent(type, {
    clientX,
    clientY,
    button: 0,
    buttons: type === 'mousedown' || type === 'mousemove' ? 1 : 0,
    bubbles: true,
    cancelable: true,
  }));
}

export function onTouchStart(ed: Editor2D, e: TouchEvent) {
  e.preventDefault();
  if (e.touches.length === 1) {
    ed.singleTouchActive = true;
    ed.singleTouchOrigin = { clientX: e.touches[0].clientX, clientY: e.touches[0].clientY };
    ed.singleTouchMoved = false;
    dispatchMouse(ed, 'mousedown', e.touches[0].clientX, e.touches[0].clientY);
  } else if (e.touches.length === 2) {
    ed.lastTapTime = 0;
    ed.singleTouchOrigin = null;
    // Second finger landed: abandon any single-finger drag and start pinching
    if (ed.singleTouchActive) {
      dispatchMouse(ed, 'mouseup', e.touches[0].clientX, e.touches[0].clientY);
      ed.singleTouchActive = false;
    }
    const a = e.touches[0], b = e.touches[1];
    ed.pinchState = {
      dist: Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY),
      cx: (a.clientX + b.clientX) / 2,
      cy: (a.clientY + b.clientY) / 2,
    };
  }
}

export function onTouchMove(ed: Editor2D, e: TouchEvent) {
  e.preventDefault();
  if (ed.pinchState && e.touches.length >= 2) {
    const a = e.touches[0], b = e.touches[1];
    const dist = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
    const cx = (a.clientX + b.clientX) / 2;
    const cy = (a.clientY + b.clientY) / 2;
    const rect = ed.canvas.getBoundingClientRect();
    const sx = cx - rect.left, sy = cy - rect.top;
    // Zoom about the pinch midpoint (same math as onWheel)
    const newZoom = Math.max(ed.minimumZoom, Math.min(10, ed.zoom * (dist / (ed.pinchState.dist || dist))));
    const worldX = (sx - ed.width / 2) / ed.zoom + ed.camX;
    const worldY = (sy - ed.height / 2) / ed.zoom + ed.camY;
    ed.camX = worldX - (sx - ed.width / 2) / newZoom;
    ed.camY = worldY - (sy - ed.height / 2) / newZoom;
    ed.zoom = newZoom;
    // Two-finger pan: camera follows the midpoint
    ed.camX -= (cx - ed.pinchState.cx) / newZoom;
    ed.camY -= (cy - ed.pinchState.cy) / newZoom;
    ed.pinchState = { dist, cx, cy };
    ed.markDirty();
  } else if (ed.singleTouchActive && e.touches.length === 1) {
    if (ed.singleTouchOrigin && Math.hypot(e.touches[0].clientX - ed.singleTouchOrigin.clientX,
        e.touches[0].clientY - ed.singleTouchOrigin.clientY) > 10) ed.singleTouchMoved = true;
    dispatchMouse(ed, 'mousemove', e.touches[0].clientX, e.touches[0].clientY);
  }
}

export function onTouchEnd(ed: Editor2D, e: TouchEvent) {
  e.preventDefault();
  if (e.type === 'touchcancel') {
    ed.pinchState = null;
    ed.lastTapTime = 0;
    if (ed.singleTouchActive) {
      ed.singleTouchActive = false;
      const touch = e.changedTouches[0] ?? ed.singleTouchOrigin;
      if (touch) dispatchMouse(ed, 'mouseup', touch.clientX, touch.clientY);
    }
    ed.singleTouchOrigin = null;
    return;
  }
  if (ed.pinchState) {
    // Leaving pinch: ignore the remaining finger until it lifts too
    if (e.touches.length < 2) ed.pinchState = null;
    return;
  }
  if (ed.singleTouchActive && e.touches.length === 0) {
    const t = e.changedTouches[0] ?? ed.singleTouchOrigin;
    ed.singleTouchActive = false;
    if (t && ed.singleTouchOrigin && Math.hypot(t.clientX - ed.singleTouchOrigin.clientX,
        t.clientY - ed.singleTouchOrigin.clientY) > 10) ed.singleTouchMoved = true;
    ed.singleTouchOrigin = null;
    if (!t) return;
    dispatchMouse(ed, 'mouseup', t.clientX, t.clientY);
    if (ed.singleTouchMoved) { ed.lastTapTime = 0; return; }
    // Synthesize click so document-level click-outside handlers (menus) fire
    dispatchMouse(ed, 'click', t.clientX, t.clientY);
    // Double-tap → dblclick (finish wall chains, rename rooms, …)
    const now = Date.now();
    if (now - ed.lastTapTime < 350 && Math.hypot(t.clientX - ed.lastTapX, t.clientY - ed.lastTapY) < 30) {
      dispatchMouse(ed, 'dblclick', t.clientX, t.clientY);
      ed.lastTapTime = 0;
    } else {
      ed.lastTapTime = now;
      ed.lastTapX = t.clientX;
      ed.lastTapY = t.clientY;
    }
  }
}

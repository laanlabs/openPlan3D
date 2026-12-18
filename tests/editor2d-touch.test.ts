import { beforeEach, expect, it, vi } from 'vitest';
import { onTouchEnd, onTouchMove, onTouchStart } from '$lib/utils/editor2d/touch';
import { fakeEditor, type FakeEditor } from './fixtures/editor2d';

// One finger drives the mouse handlers through synthetic mouse events on the canvas; this records them.
let sent: string[];
const canvas = {
  getBoundingClientRect: () => ({ left: 0, top: 0 }),
  dispatchEvent: (event: { type: string; clientX: number; clientY: number }) => { sent.push(`${event.type} ${event.clientX},${event.clientY}`); return true; },
} as unknown as HTMLCanvasElement;

const finger = (clientX: number, clientY: number) => ({ clientX, clientY });
function touch(type: string, touches: { clientX: number; clientY: number }[], changed = touches) {
  return { type, touches, changedTouches: changed, preventDefault() {} } as unknown as TouchEvent;
}
const editor = (): FakeEditor => fakeEditor({
  canvas, minimumZoom: 0.1, pinchState: null, singleTouchActive: false, singleTouchOrigin: null, singleTouchMoved: false, lastTapTime: 0, lastTapX: 0, lastTapY: 0,
});
const tap = (ed: FakeEditor, x: number, y: number) => { onTouchStart(ed, touch('touchstart', [finger(x, y)])); onTouchEnd(ed, touch('touchend', [], [finger(x, y)])); };

beforeEach(() => {
  sent = [];
  vi.stubGlobal('MouseEvent', class { type: string; clientX: number; clientY: number; constructor(type: string, init: { clientX: number; clientY: number }) { this.type = type; this.clientX = init.clientX; this.clientY = init.clientY; } });
});

it('turns a tap into a press, a release and a click, and a second tap nearby into a double-click', () => {
  const ed = editor();
  tap(ed, 100, 100);
  expect(sent).toEqual(['mousedown 100,100', 'mouseup 100,100', 'click 100,100']);
  sent = [];
  tap(ed, 110, 105);
  expect(sent).toEqual(['mousedown 110,105', 'mouseup 110,105', 'click 110,105', 'dblclick 110,105']);
  // The pair is used up: a third tap starts over.
  sent = [];
  tap(ed, 110, 105);
  expect(sent).toEqual(['mousedown 110,105', 'mouseup 110,105', 'click 110,105']);
});

it('does not click after a drag, and a tap far from the last one is not a double-tap', () => {
  const ed = editor();
  onTouchStart(ed, touch('touchstart', [finger(100, 100)]));
  onTouchMove(ed, touch('touchmove', [finger(130, 100)]));
  onTouchEnd(ed, touch('touchend', [], [finger(130, 100)]));
  expect(sent).toEqual(['mousedown 100,100', 'mousemove 130,100', 'mouseup 130,100']);
  sent = [];
  tap(ed, 100, 100);
  tap(ed, 200, 100);
  expect(sent.filter(event => event.startsWith('dblclick'))).toEqual([]);
});

it('ends the one-finger drag when a second finger lands, then zooms about the pinch midpoint and pans with it', () => {
  const ed = editor();
  onTouchStart(ed, touch('touchstart', [finger(300, 300)]));
  onTouchStart(ed, touch('touchstart', [finger(300, 300), finger(500, 300)]));
  expect(sent).toEqual(['mousedown 300,300', 'mouseup 300,300']);
  expect(ed.pinchState).toEqual({ dist: 200, cx: 400, cy: 300 });

  // Fingers twice as far apart around the same midpoint (the canvas centre): zoom doubles, the view stays put.
  onTouchMove(ed, touch('touchmove', [finger(200, 300), finger(600, 300)]));
  expect([ed.zoom, ed.camX, ed.camY]).toEqual([2, 0, 0]);
  // Both fingers 40 px to the right: the plan follows, 20 cm at this zoom.
  onTouchMove(ed, touch('touchmove', [finger(240, 300), finger(640, 300)]));
  expect([ed.zoom, ed.camX, ed.camY]).toEqual([2, -20, 0]);

  // Lifting one finger ends the pinch; the other does nothing until it lifts too.
  sent = [];
  onTouchEnd(ed, touch('touchend', [finger(240, 300)], [finger(640, 300)]));
  expect(ed.pinchState).toBeNull();
  onTouchMove(ed, touch('touchmove', [finger(250, 300)]));
  onTouchEnd(ed, touch('touchend', [], [finger(250, 300)]));
  expect(sent).toEqual([]);
});

it('releases the press when the browser cancels the touch', () => {
  const ed = editor();
  onTouchStart(ed, touch('touchstart', [finger(100, 100)]));
  onTouchEnd(ed, touch('touchcancel', [], []));
  expect(sent).toEqual(['mousedown 100,100', 'mouseup 100,100']);
  expect([ed.singleTouchActive, ed.singleTouchOrigin, ed.pinchState]).toEqual([false, null, null]);
});

import { describe, expect, it } from 'vitest';
import type { Stair } from '$lib/models/types';
import { MIN_STAIR_SIZE, drawStairHandles, stairGripAt, stairGripDrag, stairHandlePoints, stairResizes } from '$lib/utils/stairHandles';

// Issue #183: a selected stair has the rotation handle furniture has; a straight stair also resizes.
const stair = (extra: Partial<Stair> = {}): Stair =>
  ({ id: 's', position: { x: 200, y: 300 }, rotation: 0, width: 100, depth: 300, riserCount: 15, direction: 'up', stairType: 'straight', ...extra });
/** A point of the stair's own frame on the plan. */
function world(s: Stair, x: number, y: number) {
  const a = s.rotation * Math.PI / 180;
  return { x: s.position.x + x * Math.cos(a) - y * Math.sin(a), y: s.position.y + x * Math.sin(a) + y * Math.cos(a) };
}
const grip = (s: Stair, handle: string, zoom = 1) => {
  const at = stairHandlePoints(s, zoom).find(h => h.handle === handle)!;
  return { at: world(s, at.x, at.y), grip: stairGripAt(world(s, at.x, at.y), [s], s.id, zoom)! };
};

describe('stair handles', () => {
  it('gives a straight stair a rotation handle and eight resize handles, other types the rotation handle only', () => {
    expect(stairHandlePoints(stair(), 1).map(h => h.handle)).toEqual(['rotate', 'resize-tl', 'resize-tr', 'resize-bl', 'resize-br', 'resize-t', 'resize-b', 'resize-l', 'resize-r']);
    for (const stairType of ['l-shaped', 'u-shaped', 'spiral', 'winder'] as const) {
      expect(stairResizes({ stairType })).toBe(false);
      expect(stairHandlePoints(stair({ stairType }), 1).map(h => h.handle)).toEqual(['rotate']);
    }
  });

  it('puts the rotation handle 18 screen pixels beyond the top edge, over the middle of the outline', () => {
    expect(stairHandlePoints(stair(), 1)[0]).toEqual({ handle: 'rotate', x: 0, y: -168 });
    expect(stairHandlePoints(stair(), 2)[0]).toEqual({ handle: 'rotate', x: 0, y: -159 });
    // An L stair's outline is not centred on its position.
    expect(stairHandlePoints(stair({ stairType: 'l-shaped' }), 1)[0]).toEqual({ handle: 'rotate', x: 75, y: -68 });
  });

  it('finds a handle of the selected stair only, within 8 screen pixels, on a turned stair too', () => {
    const turned = stair({ rotation: 30 });
    for (const handle of ['rotate', 'resize-br', 'resize-l']) expect(grip(turned, handle).grip.handle).toBe(handle);
    const corner = world(turned, 50, 150);
    expect(stairGripAt({ x: corner.x + 5, y: corner.y }, [turned], 's', 1)?.handle).toBe('resize-br');
    expect(stairGripAt({ x: corner.x + 5, y: corner.y }, [turned], 's', 4)).toBeNull(); // 20 px away at this zoom
    expect(stairGripAt(corner, [turned], null, 1)).toBeNull();
    expect(stairGripAt(corner, [turned], 'other', 1)).toBeNull();
    expect(stairGripAt(world(turned, 0, 0), [turned], 's', 1)).toBeNull();
  });
});

describe('turning a stair by its handle', () => {
  it('follows the pointer round the stair, and snaps to 15° with Shift', () => {
    const { grip: g } = grip(stair(), 'rotate');
    expect(stairGripDrag(g, { x: 400, y: 300 }, false, 1)).toEqual({ rotation: 90 });
    expect(stairGripDrag(g, { x: 200, y: 500 }, false, 1)).toEqual({ rotation: 180 });
    expect(stairGripDrag(g, { x: 0, y: 300 }, false, 1)).toEqual({ rotation: 270 });
    expect(stairGripDrag(g, { x: 300, y: 190 }, true, 1)).toEqual({ rotation: 45 });
    expect(stairGripDrag(g, { x: 300, y: 190 }, false, 1).rotation).toBeCloseTo(42.3, 1);
  });

  it('does not jump when the handle of an off-centre outline is pressed', () => {
    for (const s of [stair({ stairType: 'winder', rotation: 20 }), stair({ stairType: 'l-shaped', rotation: 200, flipped: true })]) {
      const { at, grip: g } = grip(s, 'rotate');
      expect(stairGripDrag(g, at, false, 1).rotation).toBeCloseTo(s.rotation, 1);
    }
  });
});

describe('resizing a straight stair by a handle', () => {
  const edges = (s: Stair) => ({ top: world(s, 0, -s.depth / 2), bottom: world(s, 0, s.depth / 2), left: world(s, -s.width / 2, 0), right: world(s, s.width / 2, 0) });
  const apply = (s: Stair, change: ReturnType<typeof stairGripDrag>) => ({ ...s, ...change });

  it('keeps the opposite edge where it is', () => {
    for (const rotation of [0, 90, 37]) {
      const s = stair({ rotation }), before = edges(s);
      const longer = apply(s, stairGripDrag(grip(s, 'resize-b').grip, world(s, 0, 250), false, 1));
      expect(longer.depth).toBeCloseTo(400, 1);
      expect(longer.width).toBe(100);
      expect(edges(longer).top.x).toBeCloseTo(before.top.x, 6);
      expect(edges(longer).top.y).toBeCloseTo(before.top.y, 6);
      const narrower = apply(s, stairGripDrag(grip(s, 'resize-l').grip, world(s, -20, 40), false, 1));
      expect(narrower.width).toBeCloseTo(70, 1);
      expect(narrower.depth).toBe(300);
      expect(edges(narrower).right.x).toBeCloseTo(before.right.x, 6);
      expect(edges(narrower).right.y).toBeCloseTo(before.right.y, 6);
    }
  });

  it('keeps the opposite corner on a corner handle, and the proportions with Shift', () => {
    const s = stair(), opposite = world(s, -50, -150);
    const dragged = apply(s, stairGripDrag(grip(s, 'resize-br').grip, { x: 300, y: 500 }, false, 1));
    expect([dragged.width, dragged.depth]).toEqual([150, 350]);
    expect(world(dragged, -75, -175)).toEqual(opposite);
    const kept = apply(s, stairGripDrag(grip(s, 'resize-br').grip, { x: 300, y: 500 }, true, 1));
    expect(kept.depth / kept.width).toBeCloseTo(3, 6);
    expect(world(kept, -kept.width / 2, -kept.depth / 2).x).toBeCloseTo(opposite.x, 6);
  });

  it('stops at the smallest stair instead of turning inside out', () => {
    const s = stair();
    const crushed = apply(s, stairGripDrag(grip(s, 'resize-b').grip, world(s, 0, -400), false, 1));
    expect(crushed.depth).toBe(MIN_STAIR_SIZE);
    expect(world(crushed, 0, -MIN_STAIR_SIZE / 2).y).toBeCloseTo(150, 6);
  });
});

describe('drawing the handles', () => {
  function recorder() {
    const calls: string[] = [];
    const ctx = new Proxy({ measureText: () => ({ width: 20 }) } as any, {
      get: (target, key: string) => target[key] ?? ((...args: unknown[]) => { calls.push(`${key}(${args.map(a => typeof a === 'number' ? Math.round(a) : a).join(',')})`); }),
      set: () => true,
    });
    return { calls, cs: { ctx, width: 800, height: 600, zoom: 1, camX: 200, camY: 300 } };
  }

  it('draws nine handles on a straight stair, one on the others, and none in Look', () => {
    const count = (s: Stair, handles?: boolean) => { const { calls, cs } = recorder(); drawStairHandles({ ...cs, handles } as any, s); return calls; };
    expect(count(stair()).filter(call => call.startsWith('fillRect')).length).toBe(8);
    expect(count(stair()).filter(call => call.startsWith('arc')).length).toBe(2); // the rotation handle's disc and its arrow
    expect(count(stair({ stairType: 'winder' })).filter(call => call.startsWith('fillRect')).length).toBe(0);
    expect(count(stair({ stairType: 'winder' })).filter(call => call.startsWith('arc')).length).toBe(2);
    expect(count(stair(), false)).toEqual([]);
  });

  it('shows the angle while the stair is turned', () => {
    const { calls, cs } = recorder();
    drawStairHandles(cs as any, stair({ rotation: 44.6 }), true);
    expect(calls).toContain('fillText(45°,400,300)');
  });
});

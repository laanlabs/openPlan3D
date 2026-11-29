import { describe, expect, it, vi } from 'vitest';
import { drawStair } from '$lib/utils/canvasRenderer';
import { canvasSymbolSvg } from '$lib/utils/canvasSymbolSvg';
import { canvasSymbolDxf } from '$lib/utils/canvasSymbolDxf';
import { mirroredContext } from '$lib/utils/mirroredCanvas';
import { findStairAt } from '$lib/utils/hitTesting';
import { duplicatePlanSelection } from '$lib/utils/duplicateSelection';
import { movePlanSelection } from '$lib/utils/moveToFloor';
import { createDefaultFloor } from '$lib/stores/project';
import { SPIRAL_START_ANGLE, SPIRAL_SWEEP, spiralRiserAngle, stairContainsLocalPoint, stairFlights, stairHasHandedness, stairIsFlipped,
  stairLocalBounds, stairPlanBounds, stairPlanRegions } from '$lib/utils/stairPlanGeometry';
import type { Stair } from '$lib/models/types';

// Issue #161: an L stair can be flipped to turn the other way; a U and a spiral follow the same flag.
const stair = (stairType: Stair['stairType'], more: Partial<Stair> = {}): Stair =>
  ({ id: 's', position: { x: 0, y: 0 }, rotation: 0, width: 100, depth: 300, riserCount: 14, stairType, direction: 'up', ...more });
const flipped = (stairType: Stair['stairType'], more: Partial<Stair> = {}) => stair(stairType, { ...more, flipped: true });

/** What the plan draws, in the stair's local frame: filled rectangles, arrowheads as [tip, direction] and captions. */
function drawn(s: Stair, selected = false) {
  let path: number[][] = [];
  const rects: number[][] = [], outlines: number[][] = [], heads: { tip: number[]; dir: number[] }[] = [], texts: [string, number, number][] = [];
  const arcs: number[][] = [];
  const ctx = { save() {}, restore() {}, translate() {}, rotate() {}, stroke() {}, closePath() {}, setLineDash() {},
    fillRect(x: number, y: number, w: number, h: number) { rects.push([x, y, w, h]); },
    strokeRect(x: number, y: number, w: number, h: number) { outlines.push([x, y, w, h]); },
    arc(x: number, y: number, r: number, start: number, end: number, ccw = false) { arcs.push([x, y, r, start, end, Number(ccw)]); },
    fillText(text: string, x: number, y: number) { texts.push([text, x, y]); },
    beginPath() { path = []; }, moveTo(x: number, y: number) { path.push([x, y]); }, lineTo(x: number, y: number) { path.push([x, y]); },
    fill() {
      if (path.length !== 3) return;
      const [tip, a, b] = path, vx = tip[0] - (a[0] + b[0]) / 2, vy = tip[1] - (a[1] + b[1]) / 2, l = Math.hypot(vx, vy);
      heads.push({ tip, dir: [vx / l, vy / l] });
    },
  } as unknown as CanvasRenderingContext2D;
  drawStair({ ctx, width: 500, height: 500, zoom: 1, camX: 0, camY: 0 } as never, s, selected);
  return { rects, outlines, heads, texts, arcs };
}
const sorted = (rects: number[][]) => rects.map(r => r.map(v => Math.round(v * 1e6) / 1e6 + 0)).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3]);
const mirrorRects = (rects: number[][]) => rects.map(([x, y, w, h]) => [-x - w, y, w, h]);

describe('flipped stair geometry', () => {
  it('turns an L the other way: the second run leaves the landing to the left', () => {
    const plain = stairFlights(stair('l-shaped')), mirrored = stairFlights(flipped('l-shaped'));
    expect(plain.runs[1]).toMatchObject({ start: { x: 50, y: 0 }, dir: { x: 1, y: 0 } });
    expect(mirrored.runs[1]).toMatchObject({ start: { x: -50, y: 0 }, dir: { x: -1, y: 0 }, length: 150, risers: 7, firstRiser: 7 });
    // The first run and the landing are symmetric, so they stay where they were.
    expect(mirrored.runs[0]).toEqual(plain.runs[0]);
    expect(mirrored.landings).toEqual(plain.landings);
    expect(stairLocalBounds(stair('l-shaped'))).toEqual({ minX: -50, maxX: 200, minY: -50, maxY: 150 });
    expect(stairLocalBounds(flipped('l-shaped'))).toEqual({ minX: -200, maxX: 50, minY: -50, maxY: 150 });
  });

  it('puts the return flight of a U on the other side', () => {
    const plain = stairFlights(stair('u-shaped')), mirrored = stairFlights(flipped('u-shaped'));
    expect(plain.runs.map(run => Math.sign(run.start.x))).toEqual([-1, 1]);
    expect(mirrored.runs.map(run => Math.sign(run.start.x))).toEqual([1, -1]);
    expect(mirrored.runs.map(run => run.dir)).toEqual(plain.runs.map(run => run.dir)); // still up one side, back down the other
    expect(stairLocalBounds(flipped('u-shaped'))).toEqual(stairLocalBounds(stair('u-shaped')));
  });

  it('winds a spiral the other way from the same first riser', () => {
    const plain = stair('spiral'), mirrored = flipped('spiral');
    expect(spiralRiserAngle(plain, 0)).toBe(SPIRAL_START_ANGLE);
    expect(spiralRiserAngle(plain, 14)).toBeCloseTo(SPIRAL_START_ANGLE + SPIRAL_SWEEP);
    for (let i = 0; i <= 14; i++) {
      const a = spiralRiserAngle(plain, i), b = spiralRiserAngle(mirrored, i);
      expect(Math.cos(b)).toBeCloseTo(-Math.cos(a));
      expect(Math.sin(b)).toBeCloseTo(Math.sin(a));
    }
    expect(stairPlanBounds(mirrored)).toEqual(stairPlanBounds(plain));
  });

  for (const type of ['l-shaped', 'u-shaped'] as const) {
    it(`${type}: flights are the mirror image and stay on the mirrored footprint`, () => {
      const plain = stairFlights(stair(type)), mirrored = stairFlights(flipped(type));
      expect(mirrored.runs.map(run => [-run.start.x + 0, run.start.y, -run.dir.x + 0, run.dir.y, run.width, run.length, run.risers, run.firstRiser]))
        .toEqual(plain.runs.map(run => [run.start.x, run.start.y, run.dir.x, run.dir.y, run.width, run.length, run.risers, run.firstRiser]));
      expect(sorted(stairPlanRegions(flipped(type)).map(r => [r.x, r.y, r.width, r.height])))
        .toEqual(sorted(mirrorRects(stairPlanRegions(stair(type)).map(r => [r.x, r.y, r.width, r.height]))));
      const s = flipped(type);
      const inside = (x: number, y: number) => stairPlanRegions(s).some(r => x >= r.x - 1e-6 && x <= r.x + r.width + 1e-6 && y >= r.y - 1e-6 && y <= r.y + r.height + 1e-6);
      for (const run of mirrored.runs) {
        const side = { x: -run.dir.y * run.width / 2, y: run.dir.x * run.width / 2 };
        const end = { x: run.start.x + run.dir.x * run.length, y: run.start.y + run.dir.y * run.length };
        for (const p of [run.start, end]) for (const k of [-1, 1]) expect(inside(p.x + k * side.x, p.y + k * side.y)).toBe(true);
      }
      for (const l of mirrored.landings) for (const [x, y] of [[l.x, l.y], [l.x + l.width, l.y + l.height]]) expect(inside(x, y)).toBe(true);
      // The second run still starts on the landing.
      const [, second] = mirrored.runs, [landing] = mirrored.landings;
      expect(second.start.x >= landing.x - 1e-6 && second.start.x <= landing.x + landing.width + 1e-6).toBe(true);
    });
  }

  it('leaves a straight stair alone and treats a missing or false flag as today', () => {
    expect(stairHasHandedness(stair('straight'))).toBe(false);
    expect(stairIsFlipped(flipped('straight'))).toBe(false);
    expect(stairFlights(flipped('straight'))).toEqual(stairFlights(stair('straight')));
    expect(stairPlanRegions(flipped('straight'))).toEqual(stairPlanRegions(stair('straight')));
    expect(drawn(flipped('straight'))).toEqual(drawn(stair('straight')));
    for (const type of ['l-shaped', 'u-shaped', 'spiral'] as const) {
      expect(stairHasHandedness(stair(type))).toBe(true);
      expect(stairIsFlipped(stair(type))).toBe(false);
      expect(stairFlights(stair(type, { flipped: false }))).toEqual(stairFlights(stair(type)));
      expect(drawn(stair(type, { flipped: false }))).toEqual(drawn(stair(type)));
    }
  });
});

describe('flipped stair on the plan', () => {
  for (const type of ['l-shaped', 'u-shaped'] as const) {
    it(`${type}: the symbol is the mirror image, with every arrow along the run it lies on`, () => {
      const plain = drawn(stair(type)), mirrored = drawn(flipped(type));
      expect(sorted(mirrored.rects)).toEqual(sorted(mirrorRects(plain.rects)));
      expect(sorted(mirrored.rects)).toEqual(sorted(stairPlanRegions(flipped(type)).map(r => [r.x, r.y, r.width, r.height])));
      const { runs } = stairFlights(flipped(type));
      expect(mirrored.heads.length).toBe(plain.heads.length);
      for (const head of mirrored.heads) {
        const run = runs.find(r => {
          const t = (head.tip[0] - r.start.x) * r.dir.x + (head.tip[1] - r.start.y) * r.dir.y;
          const off = Math.abs((head.tip[0] - r.start.x) * r.dir.y - (head.tip[1] - r.start.y) * r.dir.x);
          return t >= 0 && t <= r.length && off <= r.width / 2;
        })!;
        expect(run).toBeDefined();
        expect(head.dir[0] * run.dir.x + head.dir[1] * run.dir.y).toBeCloseTo(1);
      }
    });
  }

  it('keeps the caption readable and where it was', () => {
    for (const type of ['l-shaped', 'u-shaped', 'spiral'] as const) {
      expect(drawn(flipped(type)).texts.map(([text, x, y]) => [text, x + 0, y])).toEqual(drawn(stair(type)).texts);
    }
  });

  it('draws a flipped spiral arrow the other way round, for up and down', () => {
    for (const direction of ['up', 'down'] as const) {
      const plain = drawn(stair('spiral', { direction })).arcs.at(-1)!, mirrored = drawn(flipped('spiral', { direction })).arcs.at(-1)!;
      expect(mirrored[5]).toBe(1 - plain[5]);
      for (const k of [3, 4]) {
        expect(Math.cos(mirrored[k])).toBeCloseTo(-Math.cos(plain[k]));
        expect(Math.sin(mirrored[k])).toBeCloseTo(Math.sin(plain[k]));
      }
    }
  });

  it('outlines the selection around the flipped footprint', () => {
    const b = stairLocalBounds(flipped('l-shaped'));
    expect(drawn(flipped('l-shaped'), true).outlines.at(-1)).toEqual([b.minX - 2, b.minY - 2, b.maxX - b.minX + 4, b.maxY - b.minY + 4]);
  });

  it('is picked on its new side only, also when rotated', () => {
    const plain = stair('l-shaped'), mirrored = flipped('l-shaped');
    expect(stairContainsLocalPoint(plain, 150, 0)).toBe(true);
    expect(stairContainsLocalPoint(mirrored, 150, 0)).toBe(false);
    expect(stairContainsLocalPoint(mirrored, -150, 0)).toBe(true);
    // Rotated a quarter turn clockwise about (1000, 500): local -x points up the page.
    const turned = flipped('l-shaped', { position: { x: 1000, y: 500 }, rotation: 90 });
    expect(findStairAt({ x: 1000, y: 350 }, [turned])).toBe(turned);
    expect(findStairAt({ x: 1000, y: 650 }, [turned])).toBeNull();
    expect(findStairAt({ x: 1000, y: 650 }, [{ ...turned, flipped: false }])).not.toBeNull();
    const bounds = stairPlanBounds(turned);
    expect(bounds.minX).toBeCloseTo(850); expect(bounds.maxX).toBeCloseTo(1050);
    expect(bounds.minY).toBeCloseTo(300); expect(bounds.maxY).toBeCloseTo(550);
  });
});

describe('flipped stair in vector exports', () => {
  it('writes the mirrored symbol to SVG with upright text and no reflection transform', () => {
    const svg = (s: Stair) => canvasSymbolSvg(ctx => drawStair({ ctx, width: 0, height: 0, zoom: 1, camX: 0, camY: 0 }, s, false));
    const at = { position: { x: 100, y: 200 }, rotation: 30 };
    const plain = svg(stair('l-shaped', at)), mirrored = svg(flipped('l-shaped', at));
    // The second run: 150 × 100, to the right of the first run or to its left.
    expect(plain).toContain('<rect x="50" y="-50" width="150" height="100"');
    expect(mirrored).toContain('<rect x="-200" y="-50" width="150" height="100"');
    expect(mirrored).not.toContain('<rect x="50" y="-50" width="150" height="100"');
    expect(mirrored).toContain('>UP (l-shaped)</text>');
    expect(mirrored).not.toMatch(/scale\(|matrix\(|NaN|Infinity/);
    expect(mirrored.match(/<rect /g)!.length).toBe(plain.match(/<rect /g)!.length);
    // A spiral's arrow sweeps the other way.
    expect(svg(stair('spiral', at))).toMatch(/A 35 35 0 0 1/);
    expect(svg(flipped('spiral', at))).toMatch(/A 35 35 0 0 0/);
  });

  it('writes the mirrored symbol to DXF', () => {
    const lines = (s: Stair) => {
      const line = vi.fn(), text = vi.fn(), spline = vi.fn();
      canvasSymbolDxf({ drawLine: line, drawText: text, drawSpline: spline } as never, ctx => drawStair({ ctx, width: 0, height: 0, zoom: 1, camX: 0, camY: 0 }, s, false));
      return { xs: line.mock.calls.flatMap(call => [call[0], call[2]] as number[]), text: text.mock.calls, count: line.mock.calls.length };
    };
    const plain = lines(stair('l-shaped')), mirrored = lines(flipped('l-shaped'));
    expect([Math.min(...plain.xs), Math.max(...plain.xs)]).toEqual([-50, 200]);
    expect([Math.min(...mirrored.xs), Math.max(...mirrored.xs)]).toEqual([-200, 50]);
    expect(mirrored.count).toBe(plain.count);
    expect(mirrored.text.map(call => [call[0] + 0, call[1] + 0, call[4]])).toEqual(plain.text.map(call => [call[0] + 0, call[1] + 0, call[4]]));
  });
});

describe('mirrored drawing context', () => {
  it('negates x in the calls symbols use and passes styles and state through', () => {
    const calls: unknown[][] = [];
    const record = (name: string) => (...args: unknown[]) => { calls.push([name, ...args]); };
    const target: Record<string, unknown> = { fillStyle: '#000', lineWidth: 1 };
    for (const name of ['moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'rect', 'fillRect', 'strokeRect', 'arc', 'ellipse', 'fillText', 'translate', 'rotate', 'save', 'setLineDash']) target[name] = record(name);
    const ctx = mirroredContext(target as unknown as CanvasRenderingContext2D);
    ctx.fillStyle = '#123456'; ctx.lineWidth = 3;
    expect([target.fillStyle, target.lineWidth, ctx.fillStyle]).toEqual(['#123456', 3, '#123456']);
    ctx.save(); ctx.setLineDash([4, 3]);
    ctx.moveTo(10, 20); ctx.lineTo(-5, 7); ctx.quadraticCurveTo(1, 2, 3, 4); ctx.bezierCurveTo(1, 2, 3, 4, 5, 6);
    ctx.rect(10, 20, 30, 40); ctx.fillRect(10, 20, 30, 40); ctx.strokeRect(-40, 0, 30, 5);
    ctx.fillText('UP', 12, 8); ctx.translate(5, 6); ctx.rotate(0.5);
    ctx.arc(10, 0, 5, 0, Math.PI / 2); ctx.ellipse(10, 0, 5, 3, 0.25, 0, 1, true);
    expect(calls).toEqual([
      ['save'], ['setLineDash', [4, 3]],
      ['moveTo', -10, 20], ['lineTo', 5, 7], ['quadraticCurveTo', -1, 2, -3, 4], ['bezierCurveTo', -1, 2, -3, 4, -5, 6],
      ['rect', -40, 20, 30, 40], ['fillRect', -40, 20, 30, 40], ['strokeRect', 10, 0, 30, 5],
      ['fillText', 'UP', -12, 8], ['translate', -5, 6], ['rotate', -0.5],
      ['arc', -10, 0, 5, Math.PI, Math.PI / 2, true], ['ellipse', -10, 0, 5, 3, -0.25, Math.PI, Math.PI - 1, false],
    ]);
  });
});

describe('copies and moves', () => {
  const special: Stair = { ...flipped('l-shaped', { height: 287.5 }), id: 'stair', position: { x: 60, y: 70 } };

  it('keep the height and the flip when a stair is duplicated or pasted', () => {
    const floor = createDefaultFloor(0);
    floor.stairs = [structuredClone(special)];
    const [id] = duplicatePlanSelection(floor, new Set(['stair']), () => 'copy');
    expect(floor.stairs[1]).toEqual({ ...special, id, position: { x: 90, y: 100 } });
    expect(floor.stairs[0]).toEqual(special);
  });

  it('keep the height and the flip when a stair moves to another floor', () => {
    const source = createDefaultFloor(0), target = createDefaultFloor(1);
    source.stairs = [structuredClone(special)];
    expect(movePlanSelection(source, target, new Set(['stair']), () => 'unused')).toEqual(['stair']);
    expect(source.stairs).toEqual([]);
    expect(target.stairs).toEqual([special]);
  });
});

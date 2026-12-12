import type { Stair } from '$lib/models/types';
import { winderLayout } from './stairWinder';

export interface WinderInk { fill: string; outline: string; tread: string; arrow: string; selected: boolean }

/** The plan symbol of a quarter-turn stair with winders, in the stair's own frame (the caller has moved,
 *  turned and, for a flipped stair, mirrored the context). Only path, rectangle and arc calls, so the SVG and
 *  DXF symbol adapters record it as they do the other stair types. */
export function drawWinderStair(ctx: CanvasRenderingContext2D, stair: Stair, zoom: number, ink: WinderInk): void {
  const layout = winderLayout(stair), z = zoom;
  const path = (points: { x: number; y: number }[]) => {
    ctx.beginPath();
    points.forEach((p, i) => { if (i) ctx.lineTo(p.x * z, p.y * z); else ctx.moveTo(p.x * z, p.y * z); });
    ctx.closePath();
  };
  ctx.fillStyle = ink.fill; ctx.strokeStyle = ink.outline; ctx.lineWidth = ink.selected ? 2 : 1;
  path(layout.outline); ctx.fill();
  path(layout.outline); ctx.stroke();

  // Treads of the straight runs, then the winder lines (the first and last part the winders from the runs).
  ctx.strokeStyle = ink.tread; ctx.lineWidth = 0.5;
  const line = (ax: number, ay: number, bx: number, by: number) => { ctx.beginPath(); ctx.moveTo(ax * z, ay * z); ctx.lineTo(bx * z, by * z); ctx.stroke(); };
  for (const run of layout.runs) {
    const step = run.length / run.risers, half = run.width / 2;
    for (let i = 1; i < run.risers; i++) {
      const x = run.start.x + run.dir.x * step * i, y = run.start.y + run.dir.y * step * i;
      line(x - run.dir.y * half, y + run.dir.x * half, x + run.dir.y * half, y - run.dir.x * half);
    }
  }
  for (const [a, b] of layout.lines) line(a.x, a.y, b.x, b.y);
  ctx.fillStyle = ink.outline;
  ctx.fillRect(layout.post.x * z, layout.post.y * z, layout.post.width * z, layout.post.height * z);

  // The walking line: up the first run, a quarter circle round the corner, along the second run. Its arrow
  // points the way the stair's direction leads: to the head of an Up stair, to the foot of a Down stair.
  const walk = layout.walk, inset = Math.min(walk.start.y - walk.arcFrom.y, stair.width) * 0.15;
  const foot = { x: walk.start.x, y: walk.start.y - inset }, head = { x: walk.end.x - inset, y: walk.end.y };
  ctx.strokeStyle = ink.arrow; ctx.fillStyle = ink.arrow; ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(foot.x * z, foot.y * z);
  ctx.lineTo(walk.arcFrom.x * z, walk.arcFrom.y * z);
  ctx.arc(walk.arcCentre.x * z, walk.arcCentre.y * z, walk.arcRadius * z, Math.PI, Math.PI * 1.5, false);
  ctx.lineTo(head.x * z, head.y * z);
  ctx.stroke();
  const a = stair.width * 0.1 * z;
  ctx.beginPath();
  if (stair.direction === 'down') {
    ctx.moveTo(foot.x * z, foot.y * z + a); ctx.lineTo(foot.x * z - a, foot.y * z); ctx.lineTo(foot.x * z + a, foot.y * z);
  } else {
    ctx.moveTo(head.x * z + a, head.y * z); ctx.lineTo(head.x * z, head.y * z - a); ctx.lineTo(head.x * z, head.y * z + a);
  }
  ctx.closePath(); ctx.fill();
}

/** Where the stair's caption goes, in its own frame: the middle of the first run, clear of the winders. */
export function winderCaptionY(stair: Stair): number {
  const walk = winderLayout(stair).walk;
  return (walk.start.y + walk.arcFrom.y) / 2;
}

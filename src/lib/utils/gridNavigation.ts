export interface GridBox { left: number; top: number; width: number; height: number }

export type GridKey = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | 'Home' | 'End';

export function isGridKey(key: string): key is GridKey {
  return key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown' || key === 'Home' || key === 'End';
}

/**
 * The box an arrow key reaches from `boxes[from]`, or -1 at an edge. Boxes are in reading order and
 * may sit in grids with different column counts (two-column cards above three-column symbols), so
 * up and down go by position: the nearest row in that direction, then the box closest to the same column.
 */
export function gridNeighbor(boxes: readonly GridBox[], from: number, key: GridKey): number {
  const current = boxes[from];
  if (!current) return -1;
  if (key === 'Home') return 0;
  if (key === 'End') return boxes.length - 1;
  if (key === 'ArrowLeft') return from - 1;
  if (key === 'ArrowRight') return from + 1 < boxes.length ? from + 1 : -1;
  const down = key === 'ArrowDown';
  const middle = (box: GridBox) => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
  const here = middle(current);
  let best = -1, bestRow = Infinity, bestColumn = Infinity;
  boxes.forEach((box, index) => {
    const there = middle(box), row = (there.y - here.y) * (down ? 1 : -1);
    // Another row starts where its middle clears this box's half height.
    if (row <= current.height / 2) return;
    const column = Math.abs(there.x - here.x);
    if (row < bestRow - 1 || (Math.abs(row - bestRow) <= 1 && column < bestColumn)) { best = index; bestRow = row; bestColumn = column; }
  });
  return best;
}

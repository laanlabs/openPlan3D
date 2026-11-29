import { describe, expect, it } from 'vitest';
import { gridNeighbor, isGridKey, type GridBox } from '../src/lib/utils/gridNavigation';

const row = (top: number, columns: number, height: number, width = 240): GridBox[] =>
  Array.from({ length: columns }, (_, column) => ({ left: column * width / columns, top, width: width / columns - 8, height }));

// Three recent tiles, two rows of two cards, then three symbols with the last row short.
const boxes = [...row(0, 3, 70), ...row(100, 2, 110), ...row(220, 2, 110), ...row(360, 3, 60), ...row(430, 3, 60).slice(0, 1)];

describe('grid navigation', () => {
  it('moves left and right in reading order and stops at the ends', () => {
    expect(gridNeighbor(boxes, 0, 'ArrowRight')).toBe(1);
    expect(gridNeighbor(boxes, 2, 'ArrowRight')).toBe(3);
    expect(gridNeighbor(boxes, 3, 'ArrowLeft')).toBe(2);
    expect(gridNeighbor(boxes, 0, 'ArrowLeft')).toBe(-1);
    expect(gridNeighbor(boxes, boxes.length - 1, 'ArrowRight')).toBe(-1);
  });

  it('moves down and up to the nearest box of the next row, across grids of different widths', () => {
    expect(gridNeighbor(boxes, 0, 'ArrowDown')).toBe(3);
    expect(gridNeighbor(boxes, 2, 'ArrowDown')).toBe(4);
    expect(gridNeighbor(boxes, 3, 'ArrowDown')).toBe(5);
    expect(gridNeighbor(boxes, 6, 'ArrowDown')).toBe(9);
    expect(gridNeighbor(boxes, 9, 'ArrowUp')).toBe(6);
    expect(gridNeighbor(boxes, 4, 'ArrowUp')).toBe(2);
    // A short last row is still reachable from any column above it.
    expect(gridNeighbor(boxes, 9, 'ArrowDown')).toBe(10);
    expect(gridNeighbor(boxes, 8, 'ArrowDown')).toBe(10);
  });

  it('reports the edge above the first row and below the last', () => {
    for (const index of [0, 1, 2]) expect(gridNeighbor(boxes, index, 'ArrowUp')).toBe(-1);
    expect(gridNeighbor(boxes, 10, 'ArrowDown')).toBe(-1);
    expect(gridNeighbor(boxes, -1, 'ArrowDown')).toBe(-1);
  });

  it('jumps to the first and last box', () => {
    expect(gridNeighbor(boxes, 5, 'Home')).toBe(0);
    expect(gridNeighbor(boxes, 5, 'End')).toBe(10);
    expect(isGridKey('ArrowDown')).toBe(true);
    expect(isGridKey('Enter')).toBe(false);
  });
});

import { beforeEach, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { currentProject, loadProject, selectedElementId, selectedTool } from '$lib/stores/project';
import { onDragLeave, onDragOver, onDrop } from '$lib/utils/editor2d/dragDrop';
import { fakeEditor } from './fixtures/editor2d';
import { roomProject } from './fixtures/project';

// The canvas fills the page from its top left corner; the view is centred on the plan's origin.
const canvas = { getBoundingClientRect: () => ({ left: 0, top: 0 }) } as unknown as HTMLCanvasElement;

/** What the browser hands the canvas while an Objects panel item is dragged over it and dropped. */
function dragged(type: string, id: string, clientX: number, clientY: number) {
  const data: Record<string, string> = { 'application/o3d-type': type, 'application/o3d-id': id };
  const event = {
    clientX, clientY, prevented: false,
    preventDefault() { event.prevented = true; },
    dataTransfer: { types: Object.keys(data), dropEffect: 'none', getData: (key: string) => data[key] ?? '' },
  };
  return event as typeof event & DragEvent;
}

const editor = () => fakeEditor({ canvas, currentFloor: get(currentProject)!.floors[0] });
const floor = () => get(currentProject)!.floors[0];

beforeEach(() => { loadProject(roomProject()); selectedElementId.set(null); selectedTool.set('furniture'); });

it('shows a ghost under the pointer while an item is dragged over the plan, and takes it away again', () => {
  const ed = editor();
  const over = dragged('furniture', 'sofa', 500, 350);
  onDragOver(ed, over);
  expect(over.prevented).toBe(true);
  expect(over.dataTransfer.dropEffect).toBe('copy');
  expect(ed.dragPreview).toEqual({ x: 100, y: 50, type: 'item', width: 60, depth: 60 });
  onDragLeave(ed, over);
  expect(ed.dragPreview).toBeNull();
  // Something else dragged over the canvas (a file, a link) is not ours.
  const other = { ...over, prevented: false, dataTransfer: { types: ['Files'] } } as unknown as typeof over;
  onDragOver(ed, other);
  expect(ed.dragPreview).toBeNull();
});

it('drops furniture at the snapped point, selects it and goes back to the Select tool', () => {
  const ed = editor();
  onDrop(ed, dragged('furniture', 'sofa', 512, 361)); // plan point (112, 61): the 25 cm grid makes it (100, 50)
  expect(floor().furniture.map(item => [item.catalogId, item.position])).toEqual([['sofa', { x: 100, y: 50 }]]);
  expect(get(selectedElementId)).toBe(floor().furniture[0].id);
  expect(get(selectedTool)).toBe('select');
});

it('drops a door or window only onto a wall', () => {
  const ed = editor();
  onDrop(ed, dragged('door', 'single', 600, 450)); // the middle of the room
  expect(floor().doors).toEqual([]);
  expect(get(selectedTool)).toBe('furniture');
  onDrop(ed, dragged('window', 'standard', 600, 300)); // plan point (200, 0), on the top wall
  expect(floor().windows.map(item => [item.wallId, item.type, item.position])).toEqual([['a-0', 'standard', 0.5]]);
  expect(get(selectedElementId)).toBe(floor().windows[0].id);
  expect(get(selectedTool)).toBe('select');
});

it('drops nothing in Look, and nothing without both a kind and an id', () => {
  const look = fakeEditor({ canvas, currentFloor: floor(), viewOnly: true, dragPreview: { x: 0, y: 0, type: 'item', width: 60, depth: 60 } });
  const drop = dragged('furniture', 'sofa', 500, 350);
  onDrop(look, drop);
  expect(drop.prevented).toBe(true);
  expect(look.dragPreview).toBeNull();
  expect(floor().furniture).toEqual([]);
  onDrop(editor(), dragged('furniture', '', 500, 350));
  expect(floor().furniture).toEqual([]);
});

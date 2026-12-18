// What the 2D editor's modules share: the context FloorPlanCanvas.svelte hands them, the types of
// its gesture state and the constants more than one module needs.
//
// The state itself stays in the component. `Editor2D` is a view of it: every property reads (and,
// where it is not readonly, writes) the component variable of the same name at the moment it is
// used. A function that moved out of the component takes the context as its first parameter and
// says `ed.zoom` where it used to say `zoom`; nothing else about it changed.
import type { Writable } from 'svelte/store';
import type { Annotation, CustomEntourageDef, Door, Floor, FurnitureItem, Measurement, Point, Room, Stair, Wall, Window as Win } from '$lib/models/types';
import type { layerVisibility } from '$lib/stores/project';
import type { ProjectSettings } from '$lib/stores/settings';
import type { TranslationKey } from '$lib/i18n';
import type { CanvasState } from '$lib/utils/canvasInteraction';
import type { CanvasPalette } from '$lib/utils/canvasPalette';
import type { LineEnd } from '$lib/utils/dimensionEditing';
import type { WallSpot } from '$lib/utils/keyboardCursor';
import type { NorthArrowPlacement } from '$lib/utils/northArrow';
import type { NudgeKey } from '$lib/utils/nudge';
import type { OtherBuildingsUnderlay } from '$lib/utils/otherBuildingsPlan';
import type { StairGrip } from '$lib/utils/stairHandles';
import type { StairOpening } from '$lib/utils/stairOpenings';
import type { SnapFace } from '$lib/utils/stairSnap';
import type { WallGeometry } from '$lib/utils/wallTranslation';

export type DimensionLine = { x1: number; y1: number; x2: number; y2: number };

/** A handle of the selected furniture item: eight to resize it and one to turn it. */
export type HandleType = 'resize-tl' | 'resize-tr' | 'resize-bl' | 'resize-br' | 'resize-t' | 'resize-b' | 'resize-l' | 'resize-r' | 'rotate';

/** Which kinds of elements are shown (the switches of the Element List). */
export type LayerVisibility = typeof layerVisibility extends Writable<infer Shown> ? Shown : never;

/** One end of a wall. */
export type WallEnd = { wallId: string; endpoint: 'start' | 'end' };

/** Where each element of a multi-selection stood when its drag began. */
export type DragOrigins = Map<string, { start?: Point; end?: Point; curvePoint?: Point; position?: Point; opening?: { wallId: string; position: number; kind: 'door' | 'window' } }>;

export interface Editor2D {
  // ── Canvas and view ──
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly width: number;
  readonly height: number;
  camX: number;
  camY: number;
  zoom: number;
  readonly minimumZoom: number;
  /** Colours of the canvas in the current theme. */
  readonly palette: CanvasPalette;
  showGrid: boolean;
  readonly showRulers: boolean;
  readonly showMinimap: boolean;
  readonly minimapCanvas: HTMLCanvasElement | undefined;
  /** Whether the active floor's view is settled (fitted once, restored, or chosen by drawing). */
  initialFitDone: boolean;

  // ── The plan as shown ──
  readonly currentFloor: Floor | null;
  readonly detectedRooms: Room[];
  readonly roomPolygons: Map<string, Point[]>;
  readonly roomHolePolygons: Map<string, Point[][]>;
  /** Storey directly beneath the active one, drawn as a dim underlay. */
  readonly floorBelow: Floor | null;
  /** Other buildings on this level: a grey underlay that cannot be selected or edited. */
  readonly otherBuildings: OtherBuildingsUnderlay;
  readonly customEntourageDefs: CustomEntourageDef[] | undefined;
  readonly bgImage: HTMLImageElement | null;
  readonly layerVis: LayerVisibility;
  readonly showFurniture: boolean;
  readonly showDoors: boolean;
  readonly showWindows: boolean;
  readonly showRoomLabels: boolean;
  readonly showStairs: boolean;
  readonly showDimensions: boolean;
  readonly dimSettings: ProjectSettings;
  readonly currentSnapEnabled: boolean;
  readonly currentSnapToGrid: boolean;
  readonly currentSnapToWalls: boolean;
  readonly currentGridSize: number;

  // ── Selection ──
  readonly currentSelectedId: string | null;
  readonly currentSelectedIds: Set<string>;
  readonly currentSelectedRoomId: string | null;
  selectedGuideId: string | null;
  selectedMeasurementId: string | null;
  selectedAnnotationId: string | null;
  selectedTextAnnotationId: string | null;
  readonly northSelected: boolean;

  // ── The active tool and what it is in the middle of ──
  readonly currentTool: string;
  readonly measuring: boolean;
  readonly annotating: boolean;
  textAnnotationMode: boolean;
  readonly currentPlacingId: string | null;
  readonly currentPlacingRotation: number;
  readonly currentDoorType: Door['type'];
  readonly currentWindowType: Win['type'];
  readonly isPlacingStair: boolean;
  readonly isPlacingColumn: boolean;
  readonly placingColShape: 'round' | 'square';
  readonly currentEntourageDefId: string | null;
  readonly isCalibrating: boolean;
  readonly calPoints: Point[];
  /** True while the integrated elevation view covers the canvas area. */
  readonly elevationOpen: boolean;
  /** The next wall click opens its elevation. */
  readonly pickingElevation: boolean;
  /** Scan door join: the door picked first, while the second click is awaited. */
  readonly joinMode: { firstDoorId: string } | null;
  joinHint: 'doorJoin.hint' | 'doorJoin.sameRoom';
  wallStart: Point | null;
  wallSequenceFirst: Point | null;
  /** Digits typed while drawing a wall. */
  typedWallLength: string;
  lastWallPress: { time: number; x: number; y: number } | null;
  measureStart: Point | null;
  measureEnd: Point | null;
  annotationStart: Point | null;
  /** Where the pointer (or the keyboard cursor) is on the plan. */
  mousePos: Point;
  spaceDown: boolean;
  shiftDown: boolean;
  placementPreview: { wallId: string; position: number; type: 'door' | 'window' } | null;
  placementWallSnap: { position: Point; rotation: number; wallId: string } | null;
  wallSnapInfo: { wallId: string; side: 'normal' | 'anti'; wallAngle: number } | null;
  dragPreview: { x: number; y: number; type: string; width: number; depth: number } | null;
  splitBlocked: boolean;

  // ── Inline editors ──
  editingRoomId: string | null;
  editingRoomPos: { x: number; y: number };
  editingRoomName: string;
  editingDimensionId: string | null;
  dimensionLabel: string;
  editingTextAnnotationId: string | null;
  editingTextAnnotationPos: { x: number; y: number };
  editingTextAnnotationValue: string;

  // ── A press or drag in progress ──
  /** True while a press that began on the canvas is still in progress. */
  canvasGestureActive: boolean;
  canvasPressPosition: Point;
  furnitureGestureStarted: boolean;
  geometryGestureStarted: boolean;
  selectionPress: { floorId: string; x: number; y: number; world: Point } | null;
  lookPress: boolean;
  /** A press on something a wall lock holds in place; dragging it only says why nothing moves. */
  lockedPress: 'wallLock.blocked' | 'wallLock.blockedRoom' | 'wallLock.blockedSelection' | null;
  isPanning: boolean;
  panStartX: number;
  panStartY: number;
  marqueeStart: Point | null;
  marqueeEnd: Point | null;
  northDrag: { kind: 'rotate' | 'body'; origin: Point; started: boolean } | null;
  draggingFurnitureId: string | null;
  dragOffset: Point;
  dragStartRotation: number;
  dragWasWallSnapped: boolean;
  draggingHandle: HandleType | null;
  handleOrigScale: { x: number; y: number };
  handleOrigRotation: number;
  handleOrigPosition: Point;
  handleOrigBaseSize: { width: number; depth: number };
  draggingEntourageId: string | null;
  resizingEntourageId: string | null;
  draggingDoorId: string | null;
  draggingWindowId: string | null;
  draggingGuideId: string | null;
  draggingStairId: string | null;
  /** A handle of the selected stair being dragged. */
  stairGrip: StairGrip | null;
  /** What the dragged stair sits flush against. */
  stairSnapFaces: SnapFace[];
  stairDragOffset: Point;
  draggingColumnId: string | null;
  columnDragOffset: Point;
  draggingTextAnnotationId: string | null;
  textAnnotationDragOffset: Point;
  draggingDimension: { kind: 'measurement' | 'annotation'; id: string; part: LineEnd | 'line'; from: Point; line: DimensionLine; offset: number } | null;
  /** Dragging the unlocked background image: press point and the image position at that moment. */
  draggingBackground: { from: Point; origin: Point } | null;
  draggingRoomLabelId: string | null;
  roomLabelDragStart: Point;
  roomLabelOrigOffset: Point;
  roomLabelDragZoom: number;
  roomLabelDragOffset: Point | null;
  draggingRoomId: string | null;
  roomDragStartMouse: Point;
  readonly roomDragStartPositions: Map<string, WallGeometry>;
  draggingWallEndpoint: WallEnd | null;
  draggingConnectedEndpoints: WallEnd[];
  draggingWallParallel: { wallId: string; startMousePos: Point; origStart: Point; origEnd: Point; origCurve?: Point; connectedStart: WallEnd[]; connectedEnd: WallEnd[] } | null;
  /** The wall being curved. */
  draggingCurveHandle: string | null;
  draggingMultiSelect: { startMousePos: Point; origPositions: DragOrigins } | null;

  // ── Touch ──
  pinchState: { dist: number; cx: number; cy: number } | null;
  singleTouchActive: boolean;
  singleTouchOrigin: { clientX: number; clientY: number } | null;
  singleTouchMoved: boolean;
  lastTapTime: number;
  lastTapX: number;
  lastTapY: number;

  // ── Keyboard cursor and nudging ──
  /** Where the cursor stands, before the tool's snapping; null until it is first used. */
  keyCursorAt: Point | null;
  /** Showing: the last thing that pointed at the plan was the keyboard. */
  keyCursorOn: boolean;
  /** The last step was a fine one: what is placed there is not snapped. */
  keyCursorExact: boolean;
  /** With the door and window tools the cursor rides the walls. */
  keyCursorSpot: WallSpot | null;
  keyCursorHeading: NudgeKey;
  keyCursorSpeech: ReturnType<typeof setTimeout> | undefined;
  /** Set while a key press runs the pointer handlers: the plan position they read instead of the event's. */
  keyPoint: Point | null;
  lastPointer: { x: number; y: number };
  nudgeBurst: number;

  // ── Context menu ──
  ctxMenuVisible: boolean;
  ctxMenuX: number;
  ctxMenuY: number;
  ctxMenuTargetType: 'furniture' | 'wall' | 'door' | 'window' | 'room' | 'measurement' | 'dimension' | 'note' | 'canvas' | null;
  ctxMenuTargetId: string | null;
  ctxMenuWall: Wall | null;
  ctxMenuFurniture: FurnitureItem | null;
  ctxMenuRoom: Room | null;
  /** Plan position of the right-click that opened the menu; null when the keyboard opened it. */
  ctxMenuPoint: Point | null;

  // ── Stores the component subscribes to: their current values ──
  /** Look mode (stores/viewOnly.ts). */
  readonly viewOnly: boolean;
  readonly panMode: boolean;
  /** The interface language's translate function (`$t` in the component). */
  readonly t: (key: TranslationKey, variables?: Record<string, string | number>) => string;

  // ── What the component still does itself ──
  /** Asks for a redraw on the next frame. */
  markDirty(): void;
  /** The canvas, camera and palette in the form the shared renderer takes. */
  getCS(): CanvasState;
  /** Rounds a plan coordinate to the snap step; leaves it alone with Snap to Grid off or after a fine cursor step. */
  snap(v: number): number;
  screenToWorld(sx: number, sy: number): Point;
  worldToScreen(wx: number, wy: number): { x: number; y: number };
  /** The canvas height left free by the properties sheet that covers its lower part on a phone. */
  visibleCanvasHeight(): number;
  updateZoomControlsPosition(): void;
  zoomToFit(selectionOnly?: boolean): void;
  /** Bounds of the active floor's content with a margin: what the minimap shows. */
  getWorldBBox(): { minX: number; minY: number; maxX: number; maxY: number } | null;
  /** Where the north arrow stands on this floor, or null while it is not shown. */
  northPlacement(): NorthArrowPlacement | null;
  /** Detects the rooms again if the walls, the room data or the language changed. */
  updateDetectedRooms(): void;
  /** The rooms as labelled (areas between wall faces in edge-to-edge mode, stair openings left out). */
  shownRooms(): Room[];
  /** What stairs of other floors show on this one: openings they cut here, and Down stairs landing here. */
  stairsOfOtherFloors(): { voids: StairOpening[]; arriving: Stair[] };
  /** Envelope wall ids of the floor below, for its underlay. */
  getFloorBelowOuterIds(floor: Floor): Set<string>;
  /** Everything selected: elements, the measurement, dimension or note, and the room. */
  fitSelectionIds(): Set<string>;
  /** The one measurement or dimension that is selected on its own, if its layer is shown. */
  selectedDimension(): { kind: 'measurement'; item: Measurement } | { kind: 'annotation'; item: Annotation } | null;
  /** Opens the inline field for a dimension's label. */
  editDimensionLabel(id: string): void;
  /** Splits a wall at t (0 to 1) and returns the new wall's id; shows the notice when an opening is in the way. */
  trySplitWall(id: string, t: number): string | null;
}

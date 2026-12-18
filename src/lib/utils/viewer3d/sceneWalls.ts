// Wall bodies and baseboards of the active floor in the 3D view. Moved out of ThreeViewer.svelte
// unchanged; the scene group and the mesh-to-wall map are now parameters.
import * as THREE from 'three';
import type { Floor, Point } from '$lib/models/types';
import { getWallStartHeight, getWallEndHeight } from '$lib/models/types';
import { createSlopedBoxGeometry, mapWallUVs } from '$lib/utils/slopedWallGeometry';
import { buildWallSegments, baseboardSegment, wallProfileSpans, wallPathProfile, type WallSegment } from '$lib/utils/wallProfiles';
import { faceRuns, roomWallPainter, type FaceStretch } from '$lib/utils/roomWallColors';
import { DEPTH_ORDER, depthOffset } from '$lib/utils/depthOrder';
import { getWallTextureCanvas } from '$lib/utils/textureGenerator';
import { ownColorCanvasTexture } from '$lib/utils/viewerTextures';

/** The thinnest a wall is drawn in 3D, in cm. */
export const WALL_THICKNESS = 15;
export const BASEBOARD_HEIGHT = 8;

/** Generate a wall texture. Wall UVs already count 200 cm tiles (mapWallUVs), so it sets no repeat. */
function generateWallTexture(textureId: string, color: string): THREE.CanvasTexture {
  const canvas = getWallTextureCanvas(textureId, color);
  if (!canvas) {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const cx = c.getContext('2d')!;
    cx.fillStyle = color;
    cx.fillRect(0, 0, 64, 64);
    const tex = ownColorCanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }
  const tex = ownColorCanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Adds one mesh per wall segment (openings cut out) and the baseboards to `wallGroup`, and records
 *  each wall mesh's wall id in `wallMeshMap` for selection, highlight and transparency. */
export function buildWallBodies(floor: Floor, wallGroup: THREE.Group, wallMeshMap: Map<THREE.Object3D, string>) {
  const defaultInteriorMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, ...depthOffset(DEPTH_ORDER.interiorWall) });
  const defaultExteriorMat = new THREE.MeshStandardMaterial({ color: 0xd4cfc9, roughness: 0.85 });
  const baseboardMat = new THREE.MeshStandardMaterial({ color: 0xe8e0d4, roughness: 0.7 });
  // Rooms with a wall colour (Room.wallColor) paint the wall faces that look into them. Null on a floor without one.
  const roomColours = roomWallPainter(floor);
  const roomMats = new Map<string, THREE.MeshStandardMaterial>();
  /** One material per room wall colour and side. It differs from the default it replaces in colour only:
   *  the front keeps the interior faces' depth offset, the back has none, like every exterior face. */
  function roomMat(color: string, front: boolean): THREE.MeshStandardMaterial {
    const key = `${front ? 'front' : 'back'}${color.toLowerCase()}`;
    let mat = roomMats.get(key);
    if (!mat) roomMats.set(key, mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.9, ...(front ? depthOffset(DEPTH_ORDER.interiorWall) : {}) }));
    return mat;
  }

  for (const wall of floor.walls) {
    // Resolve per-side materials: interior and exterior can have independent color/texture
    const DEFAULT_2D_COLORS = ['#cccccc', '#888888', '#444444', '#404040'];

    function resolveWallMat(color: string | undefined, texture: string | undefined, fallback: THREE.MeshStandardMaterial, isInterior: boolean = false): THREE.MeshStandardMaterial {
      const polyOff = isInterior ? depthOffset(DEPTH_ORDER.interiorWall) : {};
      if (texture) {
        const tex = generateWallTexture(texture, color || '#888888');
        return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, ...polyOff });
      }
      if (color && !DEFAULT_2D_COLORS.includes(color.toLowerCase())) {
        return new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.9, ...polyOff });
      }
      return fallback;
    }

    // Interior: use interiorColor/interiorTexture if set, else fall back to wall.color/wall.texture
    // 'none' means explicitly no texture (overrides shared wall.texture)
    const intTex = wall.interiorTexture === 'none' ? undefined : (wall.interiorTexture || wall.texture);
    let interiorMat = resolveWallMat(
      wall.interiorColor || wall.color,
      intTex,
      defaultInteriorMat,
      true
    );
    // Exterior: use exteriorColor/exteriorTexture if set, else fall back to wall.color/wall.texture (auto-darkened)
    const extTex = wall.exteriorTexture === 'none' ? undefined : (wall.exteriorTexture || wall.texture);
    let exteriorMat: THREE.MeshStandardMaterial;
    if (extTex || wall.exteriorColor) {
      exteriorMat = resolveWallMat(wall.exteriorColor, extTex, defaultExteriorMat);
    } else if (wall.texture) {
      const extTex = generateWallTexture(wall.texture, wall.color || '#888888');
      exteriorMat = new THREE.MeshStandardMaterial({ map: extTex, roughness: 0.85 });
    } else if (wall.color && !DEFAULT_2D_COLORS.includes(wall.color.toLowerCase())) {
      const c = new THREE.Color(wall.color).offsetHSL(0, -0.05, -0.1);
      exteriorMat = new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 });
    } else {
      exteriorMat = defaultExteriorMat;
    }
    const startH = getWallStartHeight(wall);
    const endH = getWallEndHeight(wall);
    // A face with nothing of its own (it fell back to a default above) takes the wall colour of the room it
    // looks into. Where that colour changes along the run, at a wall that joins it, the two long faces of the
    // piece are divided there; the piece stays one mesh, so the plan without wall colours builds as it did.
    const ownFront = interiorMat !== defaultInteriorMat, ownBack = exteriorMat !== defaultExteriorMat;
    const stretchesOf = (start: Point, end: Point, thickness: number) => roomColours && !(ownFront && ownBack) ? roomColours(start, end, thickness) : [];
    /** The geometry of one piece and the materials of its faces: ends, top and bottom, then the front runs, then the back runs. */
    function piece(segment: WallSegment, thickness: number, stretches: FaceStretch[]) {
      const { cuts, runs } = faceRuns(segment, stretches);
      return {
        geometry: createSlopedBoxGeometry(segment.width, thickness, segment.bottomY, segment.topYLeft, segment.topYRight, cuts),
        materials: [
          exteriorMat, exteriorMat, // left, right
          interiorMat, interiorMat, // top, bottom
          ...runs.map(run => !ownFront && run?.front ? roomMat(run.front, true) : interiorMat), // front (interior)
          ...runs.map(run => !ownBack && run?.back ? roomMat(run.back, false) : exteriorMat), // back (exterior)
        ],
      };
    }

    // Curved wall handling
    if (wall.curvePoint) {
      const t = Math.max(wall.thickness, WALL_THICKNESS);
      const doors = floor.doors.filter(d => d.wallId === wall.id);
      const windows = floor.windows.filter(w => w.wallId === wall.id);
      for (const span of wallProfileSpans(wall, doors, windows)) {
        const angle = Math.atan2(span.end.y - span.start.y, span.end.x - span.start.x);
        const stretches = stretchesOf(span.start, span.end, t);
        for (const segment of span.segments) {
          const { geometry, materials } = piece(segment, t, stretches);
          const mesh = new THREE.Mesh(mapWallUVs(geometry, span.from + segment.offsetX), materials);
          mesh.castShadow = true; mesh.receiveShadow = true;
          mesh.position.set(span.start.x + segment.offsetX * Math.cos(angle), 0, span.start.y + segment.offsetX * Math.sin(angle));
          mesh.rotation.y = -angle; mesh.userData.wallId = wall.id; mesh.userData.xray = true;
          wallMeshMap.set(mesh, wall.id); wallGroup.add(mesh);
        }
      }
      // The same cuts keep baseboards out of curved doorways.
      if (Math.min(startH, endH) >= BASEBOARD_HEIGHT) {
        const base = { ...wall, height: BASEBOARD_HEIGHT, startHeight: BASEBOARD_HEIGHT, endHeight: BASEBOARD_HEIGHT };
        const pathLength = wallPathProfile(base).length;
        for (const span of wallProfileSpans(base, doors, windows)) {
          const angle = Math.atan2(span.end.y - span.start.y, span.end.x - span.start.x);
          for (const segment of span.segments) {
            const { width, offsetX } = baseboardSegment(segment, span, pathLength);
            if (width <= 0) continue;
            const mesh = new THREE.Mesh(createSlopedBoxGeometry(width, t + 2, segment.bottomY, segment.topYLeft, segment.topYRight), baseboardMat);
            mesh.position.set(span.start.x + offsetX * Math.cos(angle), 0, span.start.y + offsetX * Math.sin(angle));
            mesh.rotation.y = -angle; mesh.castShadow = true; mesh.userData.xray = true; wallGroup.add(mesh);
          }
        }
      }
        continue;
      }

      const dx = wall.end.x - wall.start.x;
      const dy = wall.end.y - wall.start.y;
      const len = Math.hypot(dx, dy);
      if (len < 1) continue;

      const t = Math.max(wall.thickness, WALL_THICKNESS);
      const angle = Math.atan2(dy, dx);
      const cx = (wall.start.x + wall.end.x) / 2;
      const cy = (wall.start.y + wall.end.y) / 2;

      const doorOpenings = floor.doors.filter((d) => d.wallId === wall.id);
      const winOpenings = floor.windows.filter((w) => w.wallId === wall.id);
      const segments = buildWallSegments(len, startH, endH, doorOpenings, winOpenings);

      // A multi-material wall: interior white, exterior brown, or what the wall or the room it faces sets
      const stretches = stretchesOf(wall.start, wall.end, t);
      for (const seg of segments) {
        const { geometry, materials } = piece(seg, t, stretches);
        const mesh = new THREE.Mesh(mapWallUVs(geometry, seg.offsetX), materials);
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        const localX = seg.offsetX - len / 2;
        mesh.position.set(
          cx + localX * Math.cos(angle),
          0,
          cy + localX * Math.sin(angle)
        );
        mesh.rotation.y = -angle;
        mesh.userData.wallId = wall.id;
        mesh.userData.xray = true;
        wallMeshMap.set(mesh, wall.id);
        wallGroup.add(mesh);
      }

      // Baseboard — the wall's own opening cuts at baseboard height, as on curved
      // walls: doors and windows whose sill is below the board cut it too.
      if (Math.min(startH, endH) >= BASEBOARD_HEIGHT) {
        for (const seg of buildWallSegments(len, BASEBOARD_HEIGHT, BASEBOARD_HEIGHT, doorOpenings, winOpenings)) {
          const { width, offsetX } = baseboardSegment(seg, { from: 0, length: len }, len);
          if (width <= 0) continue;
          const bbMesh = new THREE.Mesh(createSlopedBoxGeometry(width, t + 2, seg.bottomY, seg.topYLeft, seg.topYRight), baseboardMat);
          const localX = offsetX - len / 2;
          bbMesh.position.set(cx + localX * Math.cos(angle), 0, cy + localX * Math.sin(angle));
          bbMesh.rotation.y = -angle;
          bbMesh.castShadow = true;
          bbMesh.userData.xray = true;
          wallGroup.add(bbMesh);
        }
      }
  }
}

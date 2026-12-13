// Stairs of the 3D view: straight runs, landings and spiral treads. Moved out of ThreeViewer.svelte
// unchanged; the scene group and the project's floors are now parameters.
import * as THREE from 'three';
import type { Floor } from '$lib/models/types';
import { stairRises, stairSpan } from '$lib/utils/stairLevels';
import { spiralRiserAngle, stairFlights } from '$lib/utils/stairPlanGeometry';
import type { PickTag } from '$lib/utils/viewerPicking';
import { buildWinders } from './sceneWinders';

function buildStraightStairRun(group: THREE.Group, mat: THREE.MeshStandardMaterial, sideMat: THREE.MeshStandardMaterial, width: number, depth: number, riserCount: number, riserHeight: number, offsetX: number, offsetY: number, offsetZ: number) {
  const treadDepth = depth / riserCount;
  for (let i = 0; i < riserCount; i++) {
    const treadGeo = new THREE.BoxGeometry(width, 3, treadDepth);
    const tread = new THREE.Mesh(treadGeo, mat);
    tread.position.set(offsetX, offsetY + (i + 1) * riserHeight - 1.5, offsetZ + i * treadDepth + treadDepth / 2);
    tread.castShadow = true;
    tread.receiveShadow = true;
    group.add(tread);

    // Inset into the tread so no riser face is coplanar with the tread's sides or top.
    const riserGeo = new THREE.BoxGeometry(width - 1, riserHeight - 0.5, 2);
    const riser = new THREE.Mesh(riserGeo, sideMat);
    riser.position.set(offsetX, offsetY + i * riserHeight + (riserHeight - 0.5) / 2, offsetZ + i * treadDepth);
    riser.castShadow = true;
    group.add(riser);
  }
}

/** Stairs climb to the next floor (up) or descend to the floor below (down); see stairLevels.
 *  `floors` are the project's floors (the rise to the neighbouring floor comes from them). */
export function buildStairs(floors: Floor[], floor: Floor, group: THREE.Group, yOffset = 0, opacity = 1) {
  if (!floor.stairs?.length) return;
  const rises = stairRises(floors, floor.id);
  const reference = opacity < 1 ? { transparent: true, opacity } : {};
  for (const stair of floor.stairs) {
    const { base, rise: totalHeight } = stairSpan(stair, rises);
    const riserHeight = totalHeight / stair.riserCount;
    const mat = new THREE.MeshStandardMaterial({ color: 0xd4a574, roughness: 0.7, ...reference });
    const sideMat = new THREE.MeshStandardMaterial({ color: 0xb8956a, roughness: 0.8, ...reference });
    const type = stair.stairType || 'straight';

    const stairGroup = new THREE.Group();

    // Runs and landings follow the plan's shape, climbing the way its UP arrow points.
    // Stair-local plan (x, y) is the group's (x, z).
    const flights = stairFlights(stair);
    for (const run of flights.runs) {
      const runGroup = new THREE.Group();
      buildStraightStairRun(runGroup, mat, sideMat, run.width, run.length, run.risers, riserHeight, 0, 0, 0);
      runGroup.position.set(run.start.x, run.firstRiser * riserHeight, run.start.y);
      runGroup.rotation.y = Math.atan2(run.dir.x, run.dir.y);
      stairGroup.add(runGroup);
    }
    for (const landing of flights.landings) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(landing.width, 3, landing.height), mat);
      mesh.position.set(landing.x + landing.width / 2, landing.atRiser * riserHeight - 1.5, landing.y + landing.height / 2);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      stairGroup.add(mesh);
    }

    if (type === 'winder') buildWinders(stairGroup, stair, riserHeight, mat, sideMat);

    if (type === 'spiral') {
      const radius = Math.min(stair.width, stair.depth) / 2;
      const postR = radius * 0.1;
      // Center post
      const postGeo = new THREE.CylinderGeometry(postR, postR, totalHeight, 8);
      const post = new THREE.Mesh(postGeo, sideMat);
      post.position.set(0, totalHeight / 2, 0);
      post.castShadow = true;
      stairGroup.add(post);
      // Spiral treads as wedge-shaped steps, over the plan's sweep. The shape is laid flat with its y
      // along -z, so a plan angle a is the shape angle -a.
      for (let i = 0; i < stair.riserCount; i++) {
        const angle = -spiralRiserAngle(stair, i);
        const nextAngle = -spiralRiserAngle(stair, i + 1);
        const y = (i + 1) * riserHeight;
        // Create wedge shape using ExtrudeGeometry
        const shape = new THREE.Shape();
        shape.moveTo(postR * Math.cos(angle), postR * Math.sin(angle));
        shape.lineTo(radius * Math.cos(angle), radius * Math.sin(angle));
        // Arc outer edge
        const arcSteps = 4;
        for (let j = 1; j <= arcSteps; j++) {
          const a = angle + (nextAngle - angle) * (j / arcSteps);
          shape.lineTo(radius * Math.cos(a), radius * Math.sin(a));
        }
        shape.lineTo(postR * Math.cos(nextAngle), postR * Math.sin(nextAngle));
        shape.closePath();
        const extrudeSettings = { depth: 3, bevelEnabled: false };
        const geo = new THREE.ExtrudeGeometry(shape, extrudeSettings);
        const tread = new THREE.Mesh(geo, mat);
        tread.rotation.x = -Math.PI / 2;
        tread.position.y = y - 3; // the 3 cm extrusion rises from here; its top is the step, as on straight runs
        tread.castShadow = true;
        tread.receiveShadow = true;
        stairGroup.add(tread);
      }
    }

    // A down stair is the same flight as the up stair it meets on the floor below, so it keeps
    // that shape and footprint and only moves down (the plan draws both with the same treads).
    stairGroup.position.set(stair.position.x, yOffset + base, stair.position.y);
    stairGroup.rotation.y = -(stair.rotation * Math.PI) / 180;
    stairGroup.userData.pick = { kind: 'stair', id: stair.id } satisfies PickTag;
    group.add(stairGroup);
  }
}

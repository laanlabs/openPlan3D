// The corner of a quarter-turn stair in 3D: a wedge-shaped tread and a riser for each winder, and the newel
// post they turn around. The straight runs are built with the other stair types' runs (see sceneStairs).
import * as THREE from 'three';
import type { Stair } from '$lib/models/types';
import { stairIsFlipped } from '$lib/utils/stairPlanGeometry';
import { winderLayout } from '$lib/utils/stairWinder';

export function buildWinders(stairGroup: THREE.Group, stair: Stair, riserHeight: number, mat: THREE.Material, sideMat: THREE.Material) {
  const layout = winderLayout(stair), side = stairIsFlipped(stair) ? -1 : 1;
  for (const winder of layout.winders) {
    const top = (winder.atRiser + 1) * riserHeight;
    // Laid flat with the shape's y along -z, as the spiral treads are: plan (x, y) is shape (x, -y).
    const shape = new THREE.Shape(winder.polygon.map(p => new THREE.Vector2(side * p.x, -p.y)));
    const tread = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 3, bevelEnabled: false }), mat);
    tread.rotation.x = -Math.PI / 2;
    tread.position.y = top - 3;
    tread.castShadow = true;
    tread.receiveShadow = true;
    stairGroup.add(tread);

    const [a, b] = winder.riser.map(p => ({ x: side * p.x, y: p.y }));
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const riser = new THREE.Mesh(new THREE.BoxGeometry(Math.max(length - 1, 0.5), riserHeight - 0.5, 2), sideMat);
    riser.position.set((a.x + b.x) / 2, winder.atRiser * riserHeight + (riserHeight - 0.5) / 2, (a.y + b.y) / 2);
    riser.rotation.y = -Math.atan2(b.y - a.y, b.x - a.x);
    riser.castShadow = true;
    stairGroup.add(riser);
  }
  const last = layout.winders.at(-1);
  if (!last) return;
  const height = (last.atRiser + 1) * riserHeight, post = layout.post;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(post.width, height, post.height), sideMat);
  mesh.position.set(side * (post.x + post.width / 2), height / 2, post.y + post.height / 2);
  mesh.castShadow = true;
  stairGroup.add(mesh);
}

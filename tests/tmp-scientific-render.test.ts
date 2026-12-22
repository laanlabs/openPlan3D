import { it } from 'vitest';
import * as THREE from 'three';
import { writeFileSync } from 'node:fs';
import { scientificCatalog } from '$lib/utils/furnitureCatalogScientific';
import { createProceduralModel } from '$lib/utils/peopleModels3d';
import { furnitureSvg } from '$lib/utils/furnitureSvg';

const OUT = '/private/tmp/claude-503/s/184541739853/scratchpad/scientific/';
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const items = scientificCatalog.filter(item => !only || only.includes(item.id));

function render(id: string, def: any, yaw: number, pitch: number, size: number, stretch?: [number, number, number]): string {
  const d2 = stretch ? { ...def, width: def.width * stretch[0], depth: def.depth * stretch[1], height: def.height * stretch[2] } : def;
  const model = createProceduralModel(id, d2);
  model.updateMatrixWorld(true);
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  // camera basis: right, up, forward(view dir toward camera)
  const right = new THREE.Vector3(cy, 0, -sy), toCam = new THREE.Vector3(sy * cp, sp, cy * cp), up = new THREE.Vector3().crossVectors(toCam, right);
  const light = new THREE.Vector3(0.35, 0.8, 0.5).normalize();
  const tris: { pts: number[]; depth: number; fill: string; op: number }[] = [];
  model.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return;
    const geo = child.geometry as THREE.BufferGeometry, pos = geo.attributes.position, idx = geo.index;
    const m = child.material as THREE.MeshStandardMaterial;
    const n = idx ? idx.count : pos.count;
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < n; i += 3) {
      for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(pos, idx ? idx.getX(i + k) : i + k).applyMatrix4(child.matrixWorld);
      const normal = new THREE.Vector3().crossVectors(v[1].clone().sub(v[0]), v[2].clone().sub(v[0]));
      if (normal.lengthSq() < 1e-12) continue;
      normal.normalize();
      const facing = normal.dot(toCam);
      if (facing <= 0 && m.side !== THREE.DoubleSide && !m.transparent) continue;
      const lum = 0.45 + 0.55 * Math.max(0, (facing < 0 ? -1 : 1) * normal.dot(light));
      const c = m.color.clone().multiplyScalar(lum);
      tris.push({ pts: v.flatMap(p => [p.dot(right), -p.dot(up)]), depth: (v[0].dot(toCam) + v[1].dot(toCam) + v[2].dot(toCam)) / 3, fill: `#${c.getHexString()}`, op: m.transparent ? m.opacity : 1 });
    }
  });
  tris.sort((a, b) => a.depth - b.depth);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const t of tris) for (let i = 0; i < 6; i += 2) { minX = Math.min(minX, t.pts[i]); maxX = Math.max(maxX, t.pts[i]); minY = Math.min(minY, t.pts[i + 1]); maxY = Math.max(maxY, t.pts[i + 1]); }
  const s = (size - 20) / Math.max(maxX - minX, maxY - minY);
  const ox = (size - (maxX - minX) * s) / 2 - minX * s, oy = (size - (maxY - minY) * s) / 2 - minY * s;
  return tris.map(t => `<path d="M${(t.pts[0] * s + ox).toFixed(1)} ${(t.pts[1] * s + oy).toFixed(1)}L${(t.pts[2] * s + ox).toFixed(1)} ${(t.pts[3] * s + oy).toFixed(1)}L${(t.pts[4] * s + ox).toFixed(1)} ${(t.pts[5] * s + oy).toFixed(1)}Z" fill="${t.fill}" fill-opacity="${t.op}" stroke="${t.fill}" stroke-opacity="${t.op}" stroke-width="0.4"/>`).join('');
}

it('renders 3D sheets', () => {
  const size = 380, per = 6;
  for (let page = 0; page * per < items.length; page++) {
    const part = items.slice(page * per, page * per + per);
    let body = '';
    part.forEach((item, i) => {
      const y = i * (size + 22);
      body += `<text x="6" y="${y + 16}" font-size="15" font-family="sans-serif">${item.id}</text>`;
      body += `<g transform="translate(0,${y + 20})">${render(item.id, item, 0.6, 0.45, size)}</g>`;
      body += `<g transform="translate(${size},${y + 20})">${render(item.id, item, -2.4, 0.3, size)}</g>`;
      body += `<g transform="translate(${size * 2},${y + 20})">${render(item.id, item, Math.PI / 2, 0.02, size)}</g>`;
    });
    writeFileSync(`${OUT}m${page}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="${size * 3}" height="${part.length * (size + 22)}"><rect width="100%" height="100%" fill="#f1f5f9"/>${body}</svg>`);
  }
});

it('renders plan sheet', () => {
  const cols = 6, cell = 250, rows = Math.ceil(items.length / cols);
  for (const [name, ink, bg] of [['p-light', '', '#ffffff'], ['p-small', '', '#ffffff']] as const) {
    let body = '';
    items.forEach((item, i) => {
      const k = name === 'p-small' ? Math.min(60 / Math.max(item.width, item.depth), 0.5) : Math.min((cell - 40) / item.width, (cell - 60) / item.depth);
      const x = (i % cols) * cell + cell / 2, y = Math.floor(i / cols) * cell + cell / 2 + 10;
      body += `<text x="${x}" y="${y - cell / 2 + 6}" font-size="13" text-anchor="middle" font-family="sans-serif">${item.id}</text>`;
      body += `<g transform="translate(${x},${y})">${furnitureSvg(item.id, item.width * k, item.depth * k, ink || item.color)}</g>`;
    });
    writeFileSync(`${OUT}${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * cell}" height="${rows * cell}"><rect width="100%" height="100%" fill="${bg}"/>${body}</svg>`);
  }
});

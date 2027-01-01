/** Product-specific Three.js procedural 3D models for retail brand SKUs (IKEA, Leroy Merlin, JYSK, Maisons du Monde, Sklum). */

import * as THREE from 'three';
import type { FurnitureDef } from './furnitureCatalog';
import { getBrandProductBySku, resolveBrandVisualKind } from './brandCatalog';

function mat(color: string, roughness = 0.72, metalness = 0.05, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...opts });
}

function addBox(group: THREE.Group, w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addCyl(group: THREE.Group, rt: number, rb: number, h: number, x: number, y: number, z: number, material: THREE.Material, seg = 16) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function normalizeToBounds(group: THREE.Group, def: FurnitureDef) {
  const box = new THREE.Box3().setFromObject(group);
  const size = box.getSize(new THREE.Vector3());
  if (size.x > 0 && size.y > 0 && size.z > 0) {
    group.scale.set(def.width / size.x, def.height / size.y, def.depth / size.z);
    group.updateMatrixWorld(true);
    const b2 = new THREE.Box3().setFromObject(group);
    const c = b2.getCenter(new THREE.Vector3());
    group.position.set(-c.x, -b2.min.y, -c.z);
    group.updateMatrixWorld(true);
  }
}

/** Build a recognizable 3D model matching a specific retail product SKU. Returns `null` if unknown. */
export function createBrandModel3d(sku: string, def: FurnitureDef): THREE.Group | null {
  const product = getBrandProductBySku(sku);
  if (!product) return null;
  const kind = resolveBrandVisualKind(product);
  const w = def.width || product.width;
  const h = def.height || product.height;
  const d = def.depth || product.depth;
  const mainColor = def.color || product.color;
  const group = new THREE.Group();
  group.name = `brand_${product.sku}`;

  const fabric = mat(mainColor, 0.9, 0.02);
  const wood = mat('#b08968', 0.65, 0.05);
  const darkWood = mat('#5c4033', 0.6, 0.05);
  const metal = mat('#475569', 0.3, 0.8);
  const chrome = mat('#cbd5e1', 0.2, 0.9);
  const white = mat('#f8fafc', 0.45, 0.05);
  const glass = mat('#bae6fd', 0.08, 0.1, { transparent: true, opacity: 0.35, depthWrite: false });

  if (kind === 'sofa_kivik' || kind === 'sofa_nordic') {
    const legH = kind === 'sofa_kivik' ? 4 : 14;
    const armW = kind === 'sofa_kivik' ? w * 0.16 : w * 0.08;
    const baseH = h * 0.26;
    const seatH = h * 0.20;
    const backD = d * 0.24;
    // Legs
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      addCyl(group, 2.2, 1.6, legH, sx * (w / 2 - 8), legH / 2, sz * (d / 2 - 8), kind === 'sofa_kivik' ? darkWood : wood, 8);
    }
    // Base + wide arms + backrest
    addBox(group, w, baseH, d, 0, legH + baseH / 2, 0, fabric);
    addBox(group, armW, h * 0.42, d, -w / 2 + armW / 2, legH + baseH + h * 0.11, 0, fabric);
    addBox(group, armW, h * 0.42, d, w / 2 - armW / 2, legH + baseH + h * 0.11, 0, fabric);
    addBox(group, w - armW * 2, h - legH - baseH, backD, 0, legH + baseH + (h - legH - baseH) / 2, -d / 2 + backD / 2, fabric);
    // Individual cushions
    const seats = w > 185 ? 3 : 2;
    const cw = (w - armW * 2 - (seats + 1) * 1.5) / seats;
    for (let i = 0; i < seats; i++) {
      const cx = -w / 2 + armW + 1.5 + cw / 2 + i * (cw + 1.5);
      addBox(group, cw, seatH, d - backD - 3, cx, legH + baseH + seatH / 2, backD / 2, fabric);
      addBox(group, cw, h * 0.34, backD * 0.72, cx, legH + baseH + seatH + h * 0.14, -d / 2 + backD + backD * 0.25, fabric);
    }
  } else if (kind === 'sofa_l_chaise') {
    const legH = 5;
    const mainD = d * 0.56;
    const chaiseW = w * 0.36;
    addBox(group, w, h * 0.46, mainD, 0, legH + h * 0.23, -d / 2 + mainD / 2, fabric);
    addBox(group, chaiseW, h * 0.46, d - mainD, w / 2 - chaiseW / 2, legH + h * 0.23, d / 2 - (d - mainD) / 2, fabric);
    addBox(group, w, h * 0.52, d * 0.18, 0, legH + h * 0.74, -d / 2 + d * 0.09, fabric);
    addBox(group, w * 0.08, h * 0.62, mainD, -w / 2 + w * 0.04, legH + h * 0.31, -d / 2 + mainD / 2, fabric);
    addBox(group, w * 0.08, h * 0.62, d, w / 2 - w * 0.04, legH + h * 0.31, 0, fabric);
  } else if (kind === 'shelf_kallax') {
    const cols = 4;
    const rows = 4;
    const outer = 5;
    const inner = 2;
    addBox(group, w, outer, d, 0, outer / 2, 0, fabric);
    addBox(group, w, outer, d, 0, h - outer / 2, 0, fabric);
    addBox(group, outer, h, d, -w / 2 + outer / 2, h / 2, 0, fabric);
    addBox(group, outer, h, d, w / 2 - outer / 2, h / 2, 0, fabric);
    const innerW = w - outer * 2;
    const innerH = h - outer * 2;
    for (let c = 1; c < cols; c++) {
      addBox(group, inner, innerH, d, -innerW / 2 + (innerW / cols) * c, h / 2, 0, fabric);
    }
    for (let r = 1; r < rows; r++) {
      addBox(group, innerW, inner, d, 0, outer + (innerH / rows) * r, 0, fabric);
    }
  } else if (kind === 'bookshelf_billy') {
    const t = 2.5;
    addBox(group, t, h, d, -w / 2 + t / 2, h / 2, 0, fabric);
    addBox(group, t, h, d, w / 2 - t / 2, h / 2, 0, fabric);
    addBox(group, w, h, 1.2, 0, h / 2, -d / 2 + 0.6, fabric);
    for (let i = 0; i <= 5; i++) {
      addBox(group, w - t * 2, t, d, 0, 8 + ((h - 10) / 5) * i, 0, fabric);
    }
  } else if (kind === 'chair_wingback') {
    const legH = h * 0.22;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      addCyl(group, 2.2, 1.5, legH, sx * (w * 0.36), legH / 2, sz * (d * 0.34), darkWood, 8);
    }
    addBox(group, w * 0.88, h * 0.22, d * 0.82, 0, legH + h * 0.11, d * 0.04, fabric);
    addBox(group, w * 0.82, h * 0.62, d * 0.18, 0, legH + h * 0.48, -d * 0.34, fabric);
    addBox(group, w * 0.14, h * 0.32, d * 0.72, -w * 0.4, legH + h * 0.28, d * 0.02, fabric);
    addBox(group, w * 0.14, h * 0.32, d * 0.72, w * 0.4, legH + h * 0.28, d * 0.02, fabric);
    addBox(group, w * 0.12, h * 0.30, d * 0.26, -w * 0.39, h * 0.78, -d * 0.18, fabric);
    addBox(group, w * 0.12, h * 0.30, d * 0.26, w * 0.39, h * 0.78, -d * 0.18, fabric);
  } else if (kind === 'chair_poang') {
    for (const sx of [-1, 1]) {
      addBox(group, 4.5, 4.5, d * 0.92, sx * (w / 2 - 3), 2.25, 0, wood);
      addBox(group, 4.5, h * 0.52, 4.5, sx * (w / 2 - 3), h * 0.26, d * 0.34, wood);
      addBox(group, 4.5, 4.5, d * 0.86, sx * (w / 2 - 3), h * 0.52, -d * 0.02, wood);
    }
    addBox(group, w - 10, 10, d * 0.58, 0, h * 0.38, d * 0.08, fabric);
    const back = addBox(group, w - 10, h * 0.55, 10, 0, h * 0.68, -d * 0.22, fabric);
    back.rotation.x = -0.25;
  } else if (kind === 'chair_boucle') {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      addCyl(group, 2, 1.4, h * 0.24, sx * w * 0.3, h * 0.12, sz * d * 0.3, wood, 8);
    }
    addCyl(group, w * 0.44, w * 0.42, h * 0.30, 0, h * 0.39, 0, fabric, 20);
    addCyl(group, w * 0.46, w * 0.46, h * 0.42, 0, h * 0.68, -d * 0.08, fabric, 20);
  } else if (kind === 'table_coffee_oval') {
    addCyl(group, Math.max(w, d) * 0.28, Math.max(w, d) * 0.28, 4, 0, h - 2, 0, mat(mainColor, 0.5, 0.05), 24).scale.set(w / Math.max(w, d) * 1.75, 1, d / Math.max(w, d) * 1.75);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      addCyl(group, 2.2, 1.4, h - 4, sx * w * 0.34, (h - 4) / 2, sz * d * 0.32, wood, 10);
    }
  } else if (kind === 'dining_table_rect' || kind === 'desk_modern' || kind === 'table_coffee_minimal') {
    const topT = Math.max(3, h * 0.06);
    addBox(group, w, topT, d, 0, h - topT / 2, 0, mat(mainColor, 0.55, 0.05));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      addBox(group, 5, h - topT, 5, sx * (w / 2 - 6), (h - topT) / 2, sz * (d / 2 - 6), kind === 'desk_modern' ? metal : wood);
    }
  } else if (kind === 'office_chair_mesh') {
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      const leg = addBox(group, w * 0.46, 3.5, 4, Math.cos(a) * w * 0.22, 4, Math.sin(a) * w * 0.22, metal);
      leg.rotation.y = -a;
      addCyl(group, 2.5, 2.5, 3, Math.cos(a) * w * 0.42, 1.5, Math.sin(a) * w * 0.42, metal, 8);
    }
    addCyl(group, 3, 3, h * 0.32, 0, h * 0.18, 0, chrome, 12);
    addBox(group, w * 0.78, 8, d * 0.74, 0, h * 0.36, 0, fabric);
    addBox(group, w * 0.72, h * 0.56, 6, 0, h * 0.68, -d * 0.34, metal);
    addBox(group, 5, 3, d * 0.48, -w * 0.42, h * 0.52, 0, metal);
    addBox(group, 5, 3, d * 0.48, w * 0.42, h * 0.52, 0, metal);
  } else if (kind === 'wardrobe_tall' || kind === 'tv_unit_modern' || kind === 'sideboard_doors' || kind === 'dresser_wide' || kind === 'nightstand_drawers') {
    const legH = kind === 'wardrobe_tall' ? 6 : 12;
    addBox(group, w, h - legH, d, 0, legH + (h - legH) / 2, 0, fabric);
    const doors = kind === 'wardrobe_tall' || kind === 'tv_unit_modern' ? 3 : 2;
    for (let i = 1; i < doors; i++) {
      addBox(group, 1.2, h - legH - 4, 1.2, -w / 2 + (w / doors) * i, legH + (h - legH) / 2, d / 2 + 0.6, darkWood);
    }
    for (const sx of [-1, 1]) {
      addBox(group, 4, legH, 4, sx * (w / 2 - 8), legH / 2, -d / 2 + 8, metal);
      addBox(group, 4, legH, 4, sx * (w / 2 - 8), legH / 2, d / 2 - 8, metal);
    }
  } else if (kind === 'bed_platform' || kind === 'bed_panel') {
    addBox(group, w, h * 0.24, d, 0, h * 0.12, 0, fabric);
    addBox(group, w, h, 8, 0, h / 2, -d / 2 + 4, fabric);
    addBox(group, w - 8, h * 0.22, d - 12, 0, h * 0.35, 3, white);
    addBox(group, w * 0.38, 12, d * 0.22, -w * 0.22, h * 0.50, -d * 0.30, white);
    addBox(group, w * 0.38, 12, d * 0.22, w * 0.22, h * 0.50, -d * 0.30, white);
  } else if (kind === 'bath_shower') {
    addBox(group, w, 6, d, 0, 3, 0, white);
    addBox(group, w * 0.72, h - 6, 2, -w * 0.14, (h + 6) / 2, d / 2 - 1.5, glass);
    addBox(group, 2.5, h - 6, 2.5, -w * 0.5 + 1.5, (h + 6) / 2, d / 2 - 1.5, metal);
    addCyl(group, 1.8, 1.8, h * 0.85, 0, h * 0.45, -d / 2 + 4, chrome, 10);
    addCyl(group, 12, 12, 1.5, 0, h * 0.88, -d / 2 + 22, chrome, 18);
  } else if (kind === 'bath_vanity') {
    addBox(group, w, h * 0.62, d, 0, h * 0.55, 0, fabric);
    addBox(group, w + 2, 5, d + 2, 0, h * 0.88, 0, white);
    addCyl(group, 1.5, 1.5, 16, 0, h * 0.96, -d * 0.28, chrome, 10);
  } else if (kind === 'bath_wc') {
    addBox(group, w, h * 0.52, d * 0.68, 0, h * 0.26, d * 0.14, white);
    addBox(group, w, h, d * 0.28, 0, h / 2, -d / 2 + d * 0.14, white);
    addBox(group, 8, 2, 4, 0, h + 1, -d / 2 + d * 0.14, chrome);
  } else if (kind === 'mirror_arch') {
    addBox(group, w, h, Math.max(3, d), 0, h / 2, 0, mat('#eab308', 0.25, 0.85));
    addBox(group, w - 6, h - 6, Math.max(1.5, d * 0.6), 0, h / 2, d * 0.25, mat('#e2e8f0', 0.08, 0.95));
  } else if (kind === 'pergola_slatted') {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      addBox(group, 12, h, 12, sx * (w / 2 - 6), h / 2, sz * (d / 2 - 6), metal);
    }
    addBox(group, w, 14, 12, 0, h - 7, -d / 2 + 6, metal);
    addBox(group, w, 14, 12, 0, h - 7, d / 2 - 6, metal);
    for (let i = 1; i < 10; i++) {
      addBox(group, w - 12, 3, d / 14, 0, h - 7, -d / 2 + (d / 10) * i, metal);
    }
  } else if (kind === 'lamp_hektar') {
    addCyl(group, w * 0.35, w * 0.38, 4, 0, 2, 0, metal, 18);
    addCyl(group, 1.8, 1.8, h * 0.84, 0, h * 0.44, 0, metal, 10);
    addCyl(group, w * 0.14, w * 0.38, h * 0.18, 0, h * 0.88, 0, metal, 18);
  } else {
    addBox(group, w, h, d, 0, h / 2, 0, fabric);
  }

  normalizeToBounds(group, def);
  return group;
}

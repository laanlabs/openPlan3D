import { box, cylinder, darkMetal, glass, legs, mat, rubber, shade, steel, type SetModelBuilder } from './kit3d';

/**
 * Procedural 3D models of the Industrial set (furnitureCatalogIndustrial.ts).
 * Every builder stands on y = 0 and fills the full w × h × d bounding box proportionally
 * at any scale factor so `tests/set-objects.test.ts` passes cleanly.
 */
export const industrialModels: Record<string, SetModelBuilder> = {
  forklift: (group, w, d, h, color) => {
    const bodyMat = mat(color, 0.45, 0.2);
    const bodyD = d * 0.62;
    const bodyZ = -d * 0.19;
    const wr = Math.min(h * 0.14, d * 0.11);
    // Four wheels reaching ±w/2 and y=0
    for (const sx of [-1, 1]) {
      cylinder(group, wr, w * 0.12, sx * (w / 2 - w * 0.06), wr, bodyZ - bodyD * 0.3, rubber(), 'x');
      cylinder(group, wr * 1.15, w * 0.12, sx * (w / 2 - w * 0.06), wr * 1.15, bodyZ + bodyD * 0.32, rubber(), 'x');
    }
    // Lower chassis & counterweight
    box(group, w * 0.84, h * 0.32, bodyD, 0, h * 0.28, bodyZ, bodyMat);
    box(group, w * 0.82, h * 0.2, bodyD * 0.38, 0, h * 0.42, bodyZ - bodyD * 0.3, darkMetal());
    // Seat
    box(group, w * 0.38, h * 0.08, bodyD * 0.28, 0, h * 0.5, bodyZ - bodyD * 0.04, rubber());
    // Overhead guard cage posts & roof reaching y=h
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      box(group, w * 0.06, h * 0.52, d * 0.03, sx * w * 0.34, h * 0.72, bodyZ + sz * bodyD * 0.26, darkMetal());
    }
    box(group, w * 0.74, h * 0.04, bodyD * 0.58, 0, h * 0.98, bodyZ, darkMetal());
    // Mast rails at front of body
    const mastZ = bodyZ + bodyD / 2 + d * 0.02;
    for (const sx of [-1, 1]) {
      box(group, w * 0.08, h * 0.92, d * 0.04, sx * w * 0.28, h * 0.48, mastZ, darkMetal());
    }
    box(group, w * 0.64, h * 0.08, d * 0.03, 0, h * 0.14, mastZ + d * 0.02, darkMetal());
    // Forks reaching +d/2
    const forkLen = d / 2 - mastZ;
    for (const sx of [-1, 1]) {
      box(group, w * 0.1, h * 0.03, forkLen, sx * w * 0.2, h * 0.07, mastZ + forkLen / 2, steel());
    }
  },

  delivery_truck: (group, w, d, h, color) => {
    const cargoD = d * 0.72;
    const cargoZ = -d / 2 + cargoD / 2;
    const cabD = d - cargoD;
    const cabZ = d / 2 - cabD / 2;
    const wr = Math.min(h * 0.13, d * 0.15);
    // Cargo container reaching -d/2, ±w/2, and y=h
    box(group, w, h * 0.74, cargoD, 0, h * 0.63, cargoZ, mat(color, 0.5, 0.15));
    // Undercarriage frame
    box(group, w * 0.72, h * 0.1, d * 0.94, 0, h * 0.22, 0, darkMetal());
    // Cab at front reaching +d/2
    const cabMat = mat(shade(color, 0.92), 0.35, 0.2);
    box(group, w * 0.94, h * 0.58, cabD * 0.92, 0, h * 0.46, cabZ - cabD * 0.02, cabMat);
    box(group, w * 0.88, h * 0.22, cabD * 0.06, 0, h * 0.58, d / 2 - cabD * 0.05, glass());
    box(group, w * 0.96, h * 0.12, cabD * 0.12, 0, h * 0.2, d / 2 - cabD * 0.06, darkMetal());
    // Wheels touching y=0 and ±w/2
    for (const z of [-d * 0.32, -d * 0.12, d * 0.34]) {
      for (const sx of [-1, 1]) {
        cylinder(group, wr, w * 0.1, sx * (w / 2 - w * 0.05), wr, z, rubber(), 'x');
      }
    }
  },

  loading_dock: (group, w, d, h, color) => {
    const deckMat = mat(color, 0.7, 0.35);
    // Main concrete platform filling w × d × h
    box(group, w, h * 0.92, d * 0.94, 0, h * 0.46, -d * 0.03, deckMat);
    // Leveler steel plate on top
    box(group, w * 0.7, h * 0.06, d * 0.82, 0, h * 0.97, d * 0.02, steel());
    // Yellow safety side curbs
    for (const sx of [-1, 1]) {
      box(group, w * 0.06, h * 0.08, d * 0.9, sx * (w / 2 - w * 0.03), h * 0.96, 0, mat('#facc15', 0.6, 0.1));
    }
    // Black rubber dock bumpers at front (+d/2)
    for (const sx of [-1, 1]) {
      box(group, w * 0.12, h * 0.35, d * 0.06, sx * w * 0.4, h * 0.78, d / 2 - d * 0.03, rubber());
    }
  },

  overhead_crane: (group, w, d, h, color) => {
    const beamMat = mat(color, 0.45, 0.35);
    // Support end trucks spanning ±w/2 and y=0..h
    for (const sx of [-1, 1]) {
      box(group, w * 0.06, h, d, sx * (w / 2 - w * 0.03), h / 2, 0, darkMetal());
    }
    // Twin bridge girders
    for (const sz of [-1, 1]) {
      box(group, w * 0.88, h * 0.24, d * 0.24, 0, h * 0.82, sz * d * 0.3, beamMat);
    }
    // Center hoist trolley & hook block
    box(group, w * 0.16, h * 0.22, d * 0.56, 0, h * 0.89, 0, darkMetal());
    cylinder(group, Math.min(w, d) * 0.06, h * 0.45, 0, h * 0.56, 0, steel(), 'y');
    box(group, w * 0.07, h * 0.12, d * 0.14, 0, h * 0.32, 0, beamMat);
  },

  cantilever_rack: (group, w, d, h, color) => {
    const colMat = mat(color, 0.5, 0.4);
    const armMat = mat(shade(color, 1.15), 0.5, 0.3);
    // 4 upright columns with wide base skids spanning ±w/2 and ±d/2
    const cols = 4;
    for (let i = 0; i < cols; i++) {
      const x = -w * 0.46 + (w * 0.92 * i) / (cols - 1);
      // Base foot reaching -d/2..+d/2 and y=0
      box(group, w * 0.08, h * 0.05, d, x, h * 0.025, 0, colMat);
      // Upright post at back (-d/2)
      box(group, w * 0.06, h, d * 0.14, x, h / 2, -d / 2 + d * 0.07, colMat);
      // 4 cantilever arms projecting forward (+d/2)
      for (const f of [0.24, 0.46, 0.68, 0.9]) {
        box(group, w * 0.04, h * 0.035, d * 0.84, x, h * f, d * 0.08, armMat);
      }
    }
    // Cross bracing bar along back
    box(group, w * 0.92, h * 0.04, d * 0.05, 0, h * 0.5, -d / 2 + d * 0.07, steel());
  },

  heavy_shelving: (group, w, d, h, color) => {
    const beamMat = mat(color, 0.5, 0.3);
    const deckMat = steel();
    const t = Math.min(w, d) * 0.06;
    // Four corner uprights + center pair
    for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) {
      const x = sx === 0 ? 0 : sx * (w / 2 - t / 2);
      box(group, t, h, t, x, h / 2, sz * (d / 2 - t / 2), mat('#1e3a8a', 0.5, 0.4));
    }
    // Four shelf levels
    for (const f of [0.06, 0.36, 0.66, 0.96]) {
      box(group, w, h * 0.04, d, 0, h * f, 0, beamMat);
      box(group, w * 0.96, h * 0.02, d * 0.94, 0, h * f + h * 0.025, 0, deckMat);
    }
  },

  storage_silo: (group, w, d, h, color) => {
    const r = Math.min(w, d) * 0.46;
    const shellMat = mat(color, 0.35, 0.6);
    // Square steel base skid spanning full ±w/2 × ±d/2 at y=0
    box(group, w, h * 0.04, d, 0, h * 0.02, 0, darkMetal());
    // Four corner support legs
    legs(group, w * 0.92, d * 0.92, h * 0.24, Math.min(w, d) * 0.06, darkMetal());
    // Conical hopper bottom
    cylinder(group, r * 0.22, h * 0.2, 0, h * 0.26, 0, shellMat, 'y', r, 24);
    // Main vertical tank cylinder
    cylinder(group, r, h * 0.5, 0, h * 0.61, 0, shellMat, 'y', r, 24);
    // Conical top roof reaching y=h
    cylinder(group, r, h * 0.14, 0, h * 0.93, 0, mat(shade(color, 1.12), 0.3, 0.6), 'y', r * 0.18, 24);
  },

  industrial_bin: (group, w, d, h, color) => {
    const bodyMat = mat(color, 0.55, 0.1);
    const palletMat = mat('#b45309', 0.85, 0);
    // Base pallet runners
    for (const sx of [-1, 0, 1]) {
      box(group, w * 0.14, h * 0.14, d, sx * (w / 2 - w * 0.07), h * 0.07, 0, palletMat);
    }
    // Bin body with side ribs
    box(group, w, h * 0.82, d, 0, h * 0.55, 0, bodyMat);
    // Top rim flange reaching y=h
    box(group, w, h * 0.06, d, 0, h * 0.97, 0, mat(shade(color, 0.85), 0.5, 0.15));
  },

  industrial_compressor: (group, w, d, h, color) => {
    const tankMat = mat(color, 0.35, 0.4);
    // Base steel skid plate reaching ±w/2, ±d/2, y=0
    box(group, w, h * 0.08, d, 0, h * 0.04, 0, darkMetal());
    // Horizontal pressure vessel tank on left side
    const r = Math.min(d * 0.38, h * 0.3);
    cylinder(group, r, w * 0.56, -w * 0.16, h * 0.42, 0, tankMat, 'x', r, 24);
    // Motor / compressor housing on right side reaching y=h
    box(group, w * 0.36, h * 0.92, d * 0.86, w * 0.28, h * 0.54, 0, steel());
    // Cooling grille & pressure gauge
    box(group, w * 0.26, h * 0.3, d * 0.04, w * 0.28, h * 0.72, d * 0.44, darkMetal());
    cylinder(group, Math.min(w, d) * 0.07, d * 0.06, -w * 0.16, h * 0.8, 0, steel(), 'y');
  },

  electrical_cabinet: (group, w, d, h, color) => {
    const bodyMat = mat(color, 0.5, 0.35);
    // Plinth base touching y=0
    box(group, w * 0.96, h * 0.06, d * 0.94, 0, h * 0.03, 0, darkMetal());
    // Main steel enclosure reaching ±w/2, ±d/2, y=h
    box(group, w, h * 0.94, d, 0, h * 0.53, 0, bodyMat);
    // Front door panels & handles (+d/2)
    box(group, w * 0.015, h * 0.84, d * 0.02, 0, h * 0.53, d / 2 - d * 0.01, darkMetal());
    for (const sx of [-1, 1]) {
      box(group, w * 0.04, h * 0.1, d * 0.03, sx * w * 0.08, h * 0.52, d / 2 - d * 0.015, steel());
    }
    // High-voltage warning decal
    box(group, w * 0.14, h * 0.08, d * 0.02, w * 0.26, h * 0.78, d / 2 - d * 0.01, mat('#facc15', 0.4, 0.1));
  },

  welding_booth: (group, w, d, h, color) => {
    const wallMat = mat('#475569', 0.65, 0.3);
    const curtainMat = glass(color, 0.42);
    const t = Math.min(w, d) * 0.04;
    // Back and side partition walls
    box(group, w, h, t, 0, h / 2, -d / 2 + t / 2, wallMat);
    box(group, t, h, d, -w / 2 + t / 2, h / 2, 0, wallMat);
    box(group, t, h, d, w / 2 - t / 2, h / 2, 0, wallMat);
    // Front safety welding curtain
    box(group, w - t * 2, h * 0.82, t * 0.5, 0, h * 0.52, d / 2 - t / 2, curtainMat);
    box(group, w, h * 0.04, t, 0, h * 0.98, d / 2 - t / 2, darkMetal());
    // Worktable inside
    box(group, w * 0.6, h * 0.04, d * 0.36, 0, h * 0.42, -d * 0.18, steel());
    legs(group, w * 0.56, d * 0.32, h * 0.4, t * 0.8, darkMetal(), 0);
  },

  safety_barrier: (group, w, d, h, color) => {
    const yellowMat = mat(color, 0.45, 0.2);
    const postW = Math.min(w * 0.08, d * 0.9);
    // Floor base plates touching y=0 and ±w/2, ±d/2
    for (const sx of [-1, 1]) {
      box(group, postW * 1.4, h * 0.04, d, sx * (w / 2 - postW * 0.7), h * 0.02, 0, darkMetal());
      box(group, postW, h, d * 0.7, sx * (w / 2 - postW * 0.7), h / 2, 0, yellowMat);
    }
    // Upper and lower horizontal crash rails
    box(group, w - postW * 0.4, h * 0.14, d * 0.5, 0, h * 0.9, 0, yellowMat);
    box(group, w - postW * 0.4, h * 0.14, d * 0.5, 0, h * 0.45, 0, yellowMat);
    // Black hazard center band
    box(group, w * 0.18, h * 0.15, d * 0.54, 0, h * 0.9, 0, darkMetal());
    box(group, w * 0.18, h * 0.15, d * 0.54, 0, h * 0.45, 0, darkMetal());
  },

  electric_pallet_jack: (group, w, d, h, color) => {
    const bodyD = d * 0.34;
    const bodyZ = -d / 2 + bodyD / 2;
    const wr = Math.min(h * 0.12, d * 0.08);
    // Drive wheel & fork rollers touching y=0
    cylinder(group, wr, w * 0.22, 0, wr, -d / 2 + wr + d * 0.04, rubber(), 'x');
    for (const sx of [-1, 1]) {
      cylinder(group, wr * 0.65, w * 0.16, sx * w * 0.3, wr * 0.65, d / 2 - wr - d * 0.04, rubber(), 'x');
    }
    // Battery / motor housing reaching ±w/2
    box(group, w, h * 0.46, bodyD, 0, h * 0.36, bodyZ, mat(color, 0.45, 0.2));
    // Tiller arm & handle reaching y=h
    box(group, w * 0.14, h * 0.55, d * 0.06, 0, h * 0.72, bodyZ, darkMetal());
    box(group, w * 0.52, h * 0.06, d * 0.08, 0, h * 0.97, bodyZ, rubber());
    // Dual steel forks reaching +d/2
    const forkLen = d - bodyD;
    for (const sx of [-1, 1]) {
      box(group, w * 0.22, h * 0.06, forkLen, sx * w * 0.3, h * 0.11, bodyZ + bodyD / 2 + forkLen / 2, steel());
    }
  },

  reach_truck: (group, w, d, h, color) => {
    const bodyD = d * 0.54;
    const bodyZ = -d / 2 + bodyD / 2;
    const wr = Math.min(h * 0.09, d * 0.09);
    // Base drive & straddle wheels touching y=0
    for (const sx of [-1, 1]) {
      cylinder(group, wr, w * 0.1, sx * (w / 2 - w * 0.05), wr, -d / 2 + wr + d * 0.04, rubber(), 'x');
      cylinder(group, wr * 0.75, w * 0.1, sx * (w / 2 - w * 0.05), wr * 0.75, d / 2 - wr - d * 0.04, rubber(), 'x');
    }
    // Narrow high-density body & sideways cab
    box(group, w * 0.94, h * 0.38, bodyD, 0, h * 0.25, bodyZ, mat(color, 0.45, 0.2));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      box(group, w * 0.06, h * 0.58, d * 0.03, sx * w * 0.38, h * 0.68, bodyZ + sz * bodyD * 0.36, darkMetal());
    }
    box(group, w * 0.84, h * 0.04, bodyD * 0.78, 0, h * 0.96, bodyZ, darkMetal());
    // Tall reach mast reaching y=h
    const mastZ = bodyZ + bodyD / 2;
    for (const sx of [-1, 1]) {
      box(group, w * 0.08, h * 0.94, d * 0.05, sx * w * 0.3, h * 0.53, mastZ, darkMetal());
    }
    // Straddle outrigger legs & forks reaching +d/2
    const legLen = d / 2 - mastZ;
    for (const sx of [-1, 1]) {
      box(group, w * 0.14, h * 0.08, legLen, sx * (w / 2 - w * 0.07), h * 0.08, mastZ + legLen / 2, mat(color, 0.45, 0.2));
      box(group, w * 0.1, h * 0.03, legLen * 0.92, sx * w * 0.18, h * 0.16, mastZ + legLen * 0.46, steel());
    }
  },

  jib_crane: (group, w, d, h, color) => {
    const craneMat = mat(color, 0.45, 0.3);
    // Floor anchor skid spanning full ±d/2 for stability & bounding box
    box(group, w * 0.34, h * 0.03, d, -w / 2 + w * 0.17, h * 0.015, 0, darkMetal());
    // Vertical steel pillar
    const r = Math.min(w * 0.08, d * 0.26);
    cylinder(group, r, h * 0.97, -w * 0.34, h * 0.515, 0, craneMat, 'y');
    // Top swivel boom arm reaching +w/2 and y=h
    box(group, w * 0.86, h * 0.09, d * 0.24, w * 0.07, h * 0.93, 0, craneMat);
    // Diagonal brace under boom
    box(group, w * 0.42, h * 0.04, d * 0.12, -w * 0.1, h * 0.8, 0, darkMetal());
    // Trolley & hoist hook
    box(group, w * 0.12, h * 0.09, d * 0.32, w * 0.2, h * 0.84, 0, darkMetal());
    cylinder(group, Math.min(w, d) * 0.03, h * 0.28, w * 0.2, h * 0.66, 0, steel(), 'y');
  },

  dock_shelter: (group, w, d, h, color) => {
    const sealMat = mat(color, 0.85, 0.05);
    const frameMat = mat('#1e293b', 0.7, 0.2);
    // Rear steel mounting frame
    box(group, w, h, d * 0.16, 0, h / 2, -d / 2 + d * 0.08, frameMat);
    // Left and right inflatable side cushions
    for (const sx of [-1, 1]) {
      box(group, w * 0.14, h * 0.92, d * 0.84, sx * (w / 2 - w * 0.07), h * 0.46, d * 0.08, sealMat);
      // Yellow guide stripe
      box(group, w * 0.04, h * 0.68, d * 0.04, sx * (w / 2 - w * 0.07), h * 0.42, d / 2 - d * 0.02, mat('#facc15', 0.5, 0.1));
    }
    // Top header canopy curtain reaching y=h
    box(group, w, h * 0.18, d * 0.84, 0, h * 0.91, d * 0.08, sealMat);
  },

  industrial_pallet_rack: (group, w, d, h, color) => {
    const beamMat = mat(color, 0.5, 0.3);
    const uprightMat = mat('#1d4ed8', 0.5, 0.4);
    const boxMat = mat('#d97706', 0.8, 0);
    const palletMat = mat('#b45309', 0.85, 0);
    const t = Math.min(w, d) * 0.06;
    // 3 upright frames (left, center, right) spanning exact ±w/2 and ±d/2
    for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) {
      box(group, t, h, t, sx * (w / 2 - t / 2), h / 2, sz * (d / 2 - t / 2), uprightMat);
    }
    // 4 orange beam levels with pallet loads
    for (const f of [0.06, 0.32, 0.58, 0.84]) {
      for (const sz of [-1, 1]) {
        box(group, w, h * 0.03, t * 0.8, 0, h * f, sz * (d / 2 - t / 2), beamMat);
      }
      if (f < 0.8) {
        for (const cx of [-w * 0.25, w * 0.25]) {
          box(group, w * 0.4, h * 0.03, d * 0.82, cx, h * (f + 0.03), 0, palletMat);
          box(group, w * 0.36, h * 0.17, d * 0.72, cx, h * (f + 0.13), 0, boxMat);
        }
      }
    }
  },

  light_picking_rack: (group, w, d, h, color) => {
    const postMat = mat(color, 0.45, 0.35);
    const shelfMat = steel();
    const toteMat = mat('#38bdf8', 0.5, 0.1);
    const t = Math.min(w, d) * 0.06;
    legs(group, w, d, h, t, postMat);
    for (const f of [0.08, 0.3, 0.52, 0.74, 0.96]) {
      box(group, w, h * 0.025, d, 0, h * f, 0, shelfMat);
      if (f < 0.9) {
        for (let i = 0; i < 4; i++) {
          const bx = -w * 0.36 + (w * 0.72 * i) / 3;
          box(group, w * 0.18, h * 0.11, d * 0.78, bx, h * (f + 0.07), 0, toteMat);
        }
      }
    }
  },

  automated_storage_asrs: (group, w, d, h, color) => {
    const frameMat = mat(color, 0.45, 0.45);
    const binMat = mat('#38bdf8', 0.45, 0.15);
    const railMat = mat('#f59e0b', 0.4, 0.35);
    // Base floor track plate spanning exact ±w/2 × ±d/2
    box(group, w, h * 0.03, d, 0, h * 0.015, 0, darkMetal());
    // Twin vertical storage banks (back & front)
    for (const sz of [-1, 1]) {
      const bankD = d * 0.32;
      const bankZ = sz * (d / 2 - bankD / 2);
      box(group, w, h * 0.92, bankD, 0, h * 0.49, bankZ, frameMat);
      // Glowing blue automated tote grid front face
      for (const fy of [0.16, 0.34, 0.52, 0.7, 0.86]) {
        for (const fx of [-0.34, -0.11, 0.11, 0.34]) {
          box(group, w * 0.18, h * 0.1, bankD * 0.06, w * fx, h * fy, bankZ - sz * (bankD / 2 + 0.2), binMat);
        }
      }
    }
    // Center robotic shuttle mast reaching y=h
    box(group, w, h * 0.04, d * 0.28, 0, h * 0.98, 0, railMat);
    box(group, w * 0.14, h * 0.92, d * 0.18, 0, h * 0.49, 0, railMat);
    box(group, w * 0.22, h * 0.1, d * 0.24, 0, h * 0.46, 0, steel());
  },

  pallet_wrapper: (group, w, d, h, color) => {
    const towerMat = mat(color, 0.45, 0.3);
    // Base platform spanning ±w/2 and ±d/2 at y=0
    box(group, w, h * 0.06, d, 0, h * 0.03, 0, darkMetal());
    // Circular turntable on left side
    const r = Math.min(w * 0.32, d * 0.42);
    cylinder(group, r, h * 0.05, -w * 0.12, h * 0.085, 0, steel(), 'y');
    // Wrapped pallet preview on turntable
    box(group, r * 1.1, h * 0.45, r * 1.1, -w * 0.12, h * 0.33, 0, glass('#f8fafc', 0.55));
    // Vertical stretch-film mast tower on right reaching y=h
    box(group, w * 0.18, h * 0.94, d * 0.46, w * 0.38, h * 0.53, 0, towerMat);
    // Film roll carriage
    box(group, w * 0.12, h * 0.2, d * 0.24, w * 0.26, h * 0.42, 0, darkMetal());
  },

  scissor_lift: (group, w, d, h, color) => {
    const bodyMat = mat(color, 0.45, 0.25);
    const wr = Math.min(h * 0.08, d * 0.09);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      cylinder(group, wr, w * 0.1, sx * (w / 2 - w * 0.05), wr, sz * (d * 0.34), rubber(), 'x');
    }
    // Lower chassis frame spanning ±w/2, ±d/2
    box(group, w * 0.92, h * 0.12, d, 0, h * 0.12, 0, bodyMat);
    // Scissor X-arms
    const arm = box(group, w * 0.72, h * 0.05, d * 0.78, 0, h * 0.38, 0, darkMetal());
    arm.rotation.x = 0.55;
    const arm2 = box(group, w * 0.72, h * 0.05, d * 0.78, 0, h * 0.38, 0, darkMetal());
    arm2.rotation.x = -0.55;
    // Upper work deck & safety guardrails reaching y=h
    box(group, w, h * 0.06, d, 0, h * 0.62, 0, bodyMat);
    legs(group, w * 0.96, d * 0.96, h * 0.36, Math.min(w, d) * 0.04, mat('#facc15', 0.45, 0.2));
    box(group, w, h * 0.03, d * 0.05, 0, h * 0.98, d / 2 - d * 0.025, mat('#facc15', 0.45, 0.2));
    box(group, w, h * 0.03, d * 0.05, 0, h * 0.98, -d / 2 + d * 0.025, mat('#facc15', 0.45, 0.2));
  },

  industrial_workbench: (group, w, d, h, color) => {
    const frameMat = mat(color, 0.55, 0.35);
    const topMat = mat('#b45309', 0.75, 0.05);
    const t = Math.min(w, d) * 0.06;
    legs(group, w, d, h * 0.5, t, frameMat);
    // Lower storage shelf
    box(group, w * 0.94, h * 0.03, d * 0.9, 0, h * 0.14, 0, steel());
    // Solid butcher-block worktop
    box(group, w, h * 0.05, d, 0, h * 0.525, 0, topMat);
    // Rear tool pegboard panel reaching y=h
    box(group, w, h * 0.46, d * 0.08, 0, h * 0.77, -d / 2 + d * 0.04, frameMat);
    // Red side drawer cabinet
    box(group, w * 0.28, h * 0.36, d * 0.84, w * 0.32, h * 0.32, 0, mat('#dc2626', 0.45, 0.25));
  },

  fire_hose_cabinet: (group, w, d, h, color) => {
    const redMat = mat(color, 0.4, 0.25);
    box(group, w * 0.96, h * 0.04, d * 0.94, 0, h * 0.02, 0, darkMetal());
    box(group, w, h * 0.88, d, 0, h * 0.48, 0, redMat);
    // Glass door window
    box(group, w * 0.68, h * 0.52, d * 0.04, 0, h * 0.54, d / 2 - d * 0.02, glass('#fecaca', 0.55));
    // Illuminated top sign reaching y=h
    box(group, w * 0.5, h * 0.08, d * 0.18, 0, h * 0.96, 0, mat('#ffffff', 0.3, 0.05));
  },

  waste_compactor: (group, w, d, h, color) => {
    const greenMat = mat(color, 0.55, 0.3);
    // Base skid reaching ±w/2, ±d/2, y=0
    box(group, w, h * 0.08, d, 0, h * 0.04, 0, darkMetal());
    // Compaction container box on right
    box(group, w * 0.64, h * 0.88, d, w * 0.18, h * 0.52, 0, greenMat);
    // Hydraulic ram hopper unit on left reaching y=h
    box(group, w * 0.36, h * 0.72, d * 0.9, -w * 0.32, h * 0.44, 0, mat(shade(color, 0.8), 0.5, 0.35));
    box(group, w * 0.22, h * 0.16, d * 0.4, -w * 0.32, h * 0.92, 0, darkMetal());
  },

  pedestrian_walkway: (group, w, d, h, color) => {
    box(group, w, h * 0.7, d, 0, h * 0.35, 0, mat(color, 0.85, 0));
    const white = mat('#f8fafc', 0.8, 0);
    for (const sz of [-1, 1]) {
      box(group, w, h * 0.3, d * 0.08, 0, h * 0.85, sz * (d / 2 - d * 0.04), white);
    }
  },

  pedestrian_crosswalk: (group, w, d, h, color) => {
    box(group, w, h * 0.6, d, 0, h * 0.3, 0, mat('#334155', 0.9, 0));
    const stripeMat = mat(color, 0.8, 0);
    const count = 5;
    const sh = d / (count * 2);
    for (let i = 0; i < count; i++) {
      const z = -d * 0.45 + sh * 0.5 + i * sh * 2;
      box(group, w * 0.94, h * 0.4, sh, 0, h * 0.8, z, stripeMat);
    }
  },

  forklift_lane: (group, w, d, h, color) => {
    box(group, w, h * 0.5, d, 0, h * 0.25, 0, mat('#475569', 0.92, 0));
    const yellow = mat(color, 0.7, 0);
    for (const sz of [-1, 1]) {
      box(group, w, h * 0.5, d * 0.08, 0, h * 0.75, sz * (d / 2 - d * 0.04), yellow);
    }
    box(group, w * 0.28, h * 0.4, d * 0.06, 0, h * 0.75, 0, yellow);
  },

  hazard_floor_zone: (group, w, d, h, color) => {
    box(group, w, h * 0.6, d, 0, h * 0.3, 0, mat(color, 0.75, 0));
    const stripe = darkMetal();
    for (const sx of [-0.36, -0.12, 0.12, 0.36]) {
      box(group, w * 0.09, h * 0.4, d * 0.96, w * sx, h * 0.8, 0, stripe);
    }
  },

  safety_railing_corner: (group, w, d, h, color) => {
    const yellow = mat(color, 0.45, 0.2);
    const t = Math.min(w, d) * 0.08;
    // 3 corner posts touching y=0 and reaching ±w/2, ±d/2, y=h
    for (const [px, pz] of [
      [-w / 2 + t / 2, -d / 2 + t / 2],
      [w / 2 - t / 2, -d / 2 + t / 2],
      [-w / 2 + t / 2, d / 2 - t / 2],
    ]) {
      box(group, t * 1.4, h * 0.04, t * 1.4, px, h * 0.02, pz, darkMetal());
      box(group, t, h, t, px, h / 2, pz, yellow);
    }
    // Top & mid rails along X (-d/2) and Z (-w/2)
    for (const fy of [0.45, 0.9]) {
      box(group, w, h * 0.12, t * 0.7, 0, h * fy, -d / 2 + t / 2, yellow);
      box(group, t * 0.7, h * 0.12, d, -w / 2 + t / 2, h * fy, 0, yellow);
    }
  },

  safety_bollard: (group, w, d, h, color) => {
    // Base anchor plate spanning exact ±w/2, ±d/2 at y=0
    box(group, w, h * 0.05, d, 0, h * 0.025, 0, darkMetal());
    const r = Math.min(w, d) * 0.34;
    cylinder(group, r, h * 0.9, 0, h * 0.5, 0, mat(color, 0.4, 0.2), 'y');
    cylinder(group, r * 1.03, h * 0.12, 0, h * 0.76, 0, darkMetal(), 'y');
    cylinder(group, r, h * 0.05, 0, h * 0.975, 0, darkMetal(), 'y', r * 0.7);
  },
};

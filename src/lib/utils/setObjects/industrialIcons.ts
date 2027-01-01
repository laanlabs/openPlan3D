import { arrow, circle, line, plate, roundRect, tint, type SetIconDrawer } from './kit2d';

/** Plan symbols of the Industrial set by catalog id (furnitureCatalogIndustrial.ts). SVG/DXF safe. */
export const industrialIcons: Record<string, SetIconDrawer> = {
  forklift: (ctx, w, d, color, paper) => {
    const bodyY = -d * 0.5;
    const bodyD = d * 0.62;
    const bodyW = w * 0.86;
    // Counterweight body
    ctx.fillStyle = tint(color, '90');
    plate(ctx, -bodyW / 2, bodyY, bodyW, bodyD, 4);
    // Overhead guard roof cage
    ctx.fillStyle = paper;
    plate(ctx, -bodyW * 0.36, bodyY + bodyD * 0.24, bodyW * 0.72, bodyD * 0.54, 2);
    line(ctx, -bodyW * 0.36, bodyY + bodyD * 0.24, bodyW * 0.36, bodyY + bodyD * 0.78);
    line(ctx, bodyW * 0.36, bodyY + bodyD * 0.24, -bodyW * 0.36, bodyY + bodyD * 0.78);
    // Side wheels
    ctx.fillStyle = '#1f2937';
    const wy1 = bodyY + bodyD * 0.14;
    const wy2 = bodyY + bodyD * 0.78;
    ctx.fillRect(-w * 0.5, wy1, w * 0.1, bodyD * 0.2);
    ctx.fillRect(w * 0.4, wy1, w * 0.1, bodyD * 0.2);
    ctx.fillRect(-w * 0.5, wy2, w * 0.1, bodyD * 0.2);
    ctx.fillRect(w * 0.4, wy2, w * 0.1, bodyD * 0.2);
    // Mast bar & forks pointing forward (+d/2)
    ctx.fillStyle = '#374151';
    ctx.fillRect(-w * 0.42, bodyY + bodyD, w * 0.84, d * 0.06);
    ctx.strokeRect(-w * 0.42, bodyY + bodyD, w * 0.84, d * 0.06);
    ctx.fillRect(-w * 0.3, bodyY + bodyD + d * 0.06, w * 0.11, d * 0.32);
    ctx.strokeRect(-w * 0.3, bodyY + bodyD + d * 0.06, w * 0.11, d * 0.32);
    ctx.fillRect(w * 0.19, bodyY + bodyD + d * 0.06, w * 0.11, d * 0.32);
    ctx.strokeRect(w * 0.19, bodyY + bodyD + d * 0.06, w * 0.11, d * 0.32);
  },

  delivery_truck: (ctx, w, d, color, paper) => {
    const cabD = d * 0.26;
    const boxD = d * 0.7;
    // Cargo trailer box at rear (-d/2)
    ctx.fillStyle = tint(color, '80');
    plate(ctx, -w / 2, -d / 2, w, boxD, 3);
    // Roof ribs
    for (let i = 1; i <= 4; i++) {
      const ry = -d / 2 + (boxD * i) / 5;
      line(ctx, -w / 2 + 4, ry, w / 2 - 4, ry);
    }
    // Cab at front (+d/2)
    const cabY = d / 2 - cabD;
    ctx.fillStyle = '#cbd5e1';
    plate(ctx, -w * 0.46, cabY, w * 0.92, cabD, 5);
    // Windshield
    ctx.fillStyle = '#bae6fd';
    roundRect(ctx, -w * 0.4, cabY + cabD * 0.56, w * 0.8, cabD * 0.3, 3);
    ctx.fill();
    ctx.stroke();
    // Mirrors
    ctx.fillStyle = paper;
    ctx.fillRect(-w * 0.5, cabY + cabD * 0.52, w * 0.05, cabD * 0.12);
    ctx.fillRect(w * 0.45, cabY + cabD * 0.52, w * 0.05, cabD * 0.12);
  },

  loading_dock: (ctx, w, d, color, paper) => {
    ctx.fillStyle = tint(color, '70');
    plate(ctx, -w / 2, -d / 2, w, d, 2);
    // Leveler ramp plate
    ctx.fillStyle = paper;
    plate(ctx, -w * 0.36, -d * 0.38, w * 0.72, d * 0.76, 1);
    // Chevron ribs + direction arrow
    for (let i = -2; i <= 2; i++) {
      line(ctx, -w * 0.32, (d * i) / 9, w * 0.32, (d * i) / 9);
    }
    arrow(ctx, 0, -d * 0.25, 0, d * 0.28, 7);
    // Rubber bumpers at dock edge (+d/2)
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(-w * 0.48, d * 0.42, w * 0.12, d * 0.08);
    ctx.fillRect(w * 0.36, d * 0.42, w * 0.12, d * 0.08);
  },

  overhead_crane: (ctx, w, d, color, paper) => {
    // Double bridge girders spanning w
    ctx.fillStyle = tint(color, '99');
    plate(ctx, -w / 2, -d * 0.42, w, d * 0.22, 1);
    plate(ctx, -w / 2, d * 0.2, w, d * 0.22, 1);
    // End trucks
    ctx.fillStyle = '#374151';
    ctx.fillRect(-w / 2, -d / 2, w * 0.06, d);
    ctx.strokeRect(-w / 2, -d / 2, w * 0.06, d);
    ctx.fillRect(w * 0.44, -d / 2, w * 0.06, d);
    ctx.strokeRect(w * 0.44, -d / 2, w * 0.06, d);
    // Hoist trolley in center
    ctx.fillStyle = paper;
    plate(ctx, -w * 0.08, -d * 0.22, w * 0.16, d * 0.44, 2);
    circle(ctx, 0, 0, Math.min(w, d) * 0.14, true);
  },

  cantilever_rack: (ctx, w, d, color, paper) => {
    // Rear spine rail
    ctx.fillStyle = tint(color, 'aa');
    plate(ctx, -w / 2, -d / 2, w, d * 0.18, 1);
    // Cantilever columns & arms extending forward (+d/2)
    const count = 4;
    for (let i = 0; i < count; i++) {
      const cx = -w * 0.42 + (w * 0.84 * i) / (count - 1);
      ctx.fillStyle = paper;
      plate(ctx, cx - w * 0.03, -d * 0.48, w * 0.06, d * 0.96, 1);
      ctx.fillStyle = tint(color, '55');
      ctx.fillRect(cx - w * 0.015, -d * 0.3, w * 0.03, d * 0.78);
    }
    // Cross load bar indicator
    line(ctx, -w * 0.46, d * 0.15, w * 0.46, d * 0.15);
  },

  heavy_shelving: (ctx, w, d, color, paper) => {
    ctx.fillStyle = tint(color, '65');
    plate(ctx, -w / 2, -d / 2, w, d, 1);
    // 3 bays separated by uprights
    for (let i = 1; i <= 2; i++) {
      const x = -w / 2 + (w * i) / 3;
      line(ctx, x, -d / 2, x, d / 2);
    }
    // Diagonal bracing
    ctx.fillStyle = paper;
    line(ctx, -w / 2, -d / 2, w / 2, d / 2);
    line(ctx, w / 2, -d / 2, -w / 2, d / 2);
    // Corner posts
    const p = Math.min(w, d) * 0.1;
    ctx.fillStyle = tint(color, 'cc');
    ctx.fillRect(-w / 2, -d / 2, p, p);
    ctx.fillRect(w / 2 - p, -d / 2, p, p);
    ctx.fillRect(-w / 2, d / 2 - p, p, p);
    ctx.fillRect(w / 2 - p, d / 2 - p, p, p);
  },

  storage_silo: (ctx, w, d, color, paper) => {
    // Support base frame
    ctx.fillStyle = paper;
    plate(ctx, -w / 2, -d / 2, w, d, 2);
    // Circular tank shell
    const r = Math.min(w, d) * 0.46;
    ctx.fillStyle = tint(color, '80');
    circle(ctx, 0, 0, r, true);
    ctx.fillStyle = paper;
    circle(ctx, 0, 0, r * 0.55, true);
    // Top hatch & cross ribs
    line(ctx, -r, 0, r, 0);
    line(ctx, 0, -r, 0, r);
    circle(ctx, 0, 0, r * 0.16, true);
  },

  industrial_bin: (ctx, w, d, color, paper) => {
    ctx.fillStyle = tint(color, '80');
    plate(ctx, -w / 2, -d / 2, w, d, 3);
    ctx.fillStyle = paper;
    plate(ctx, -w * 0.38, -d * 0.36, w * 0.76, d * 0.72, 2);
    line(ctx, -w * 0.38, -d * 0.12, w * 0.38, -d * 0.12);
    line(ctx, -w * 0.38, d * 0.12, w * 0.38, d * 0.12);
  },

  industrial_compressor: (ctx, w, d, color, paper) => {
    // Base skid
    ctx.fillStyle = '#cbd5e1';
    plate(ctx, -w / 2, -d / 2, w, d, 2);
    // Horizontal air tank on left half
    ctx.fillStyle = tint(color, '99');
    roundRect(ctx, -w * 0.46, -d * 0.34, w * 0.56, d * 0.68, d * 0.32);
    ctx.fill();
    ctx.stroke();
    // Motor / pump unit on right half
    ctx.fillStyle = paper;
    plate(ctx, w * 0.14, -d * 0.36, w * 0.32, d * 0.72, 2);
    circle(ctx, w * 0.3, 0, Math.min(w, d) * 0.18, true);
  },

  electrical_cabinet: (ctx, w, d, color, paper) => {
    ctx.fillStyle = tint(color, '88');
    plate(ctx, -w / 2, -d / 2, w, d, 1);
    // Center seam for double doors
    line(ctx, 0, -d / 2, 0, d / 2);
    // Front door hinges & warning bolt
    ctx.fillStyle = paper;
    ctx.fillRect(-w * 0.12, d * 0.36, w * 0.08, d * 0.12);
    ctx.fillRect(w * 0.04, d * 0.36, w * 0.08, d * 0.12);
    // Lightning bolt symbol
    ctx.beginPath();
    ctx.moveTo(w * 0.03, -d * 0.28);
    ctx.lineTo(-w * 0.06, 0);
    ctx.lineTo(w * 0.02, 0);
    ctx.lineTo(-w * 0.04, d * 0.26);
    ctx.stroke();
  },

  welding_booth: (ctx, w, d, color, paper) => {
    // 3 enclosed walls (back, left, right) open at front (+d/2)
    ctx.fillStyle = paper;
    plate(ctx, -w / 2, -d / 2, w, d, 1);
    ctx.fillStyle = tint(color, '90');
    const t = Math.min(w, d) * 0.07;
    ctx.fillRect(-w / 2, -d / 2, w, t);
    ctx.strokeRect(-w / 2, -d / 2, w, t);
    ctx.fillRect(-w / 2, -d / 2, t, d);
    ctx.strokeRect(-w / 2, -d / 2, t, d);
    ctx.fillRect(w / 2 - t, -d / 2, t, d);
    ctx.strokeRect(w / 2 - t, -d / 2, t, d);
    // Welding worktable inside
    ctx.fillStyle = '#94a3b8';
    plate(ctx, -w * 0.3, -d * 0.32, w * 0.6, d * 0.34, 1);
    // Curtain rail at front
    line(ctx, -w / 2 + t, d / 2 - t * 0.5, w / 2 - t, d / 2 - t * 0.5);
  },

  safety_barrier: (ctx, w, d, color, _paper) => {
    // Two floor post plates at ends
    ctx.fillStyle = tint(color, 'cc');
    plate(ctx, -w / 2, -d / 2, w * 0.08, d, 1);
    plate(ctx, w * 0.42, -d / 2, w * 0.08, d, 1);
    // Double rail bar across width
    ctx.fillStyle = tint(color, '99');
    plate(ctx, -w * 0.42, -d * 0.25, w * 0.84, d * 0.5, 1);
    // Hazard stripes
    const step = w * 0.14;
    for (let x = -w * 0.38; x < w * 0.36; x += step) {
      line(ctx, x, -d * 0.25, x + step * 0.45, d * 0.25);
    }
  },

  electric_pallet_jack: (ctx, w, d, color, paper) => {
    // Battery / drive unit at rear (-d/2)
    ctx.fillStyle = tint(color, 'bb');
    plate(ctx, -w * 0.48, -d * 0.5, w * 0.96, d * 0.34, 3);
    // Tiller handle arm
    ctx.fillStyle = paper;
    line(ctx, 0, -d * 0.36, 0, -d * 0.16);
    circle(ctx, 0, -d * 0.4, Math.min(w, d) * 0.12, true);
    // Dual forks pointing forward (+d/2)
    ctx.fillStyle = '#475569';
    ctx.fillRect(-w * 0.4, -d * 0.16, w * 0.22, d * 0.66);
    ctx.strokeRect(-w * 0.4, -d * 0.16, w * 0.22, d * 0.66);
    ctx.fillRect(w * 0.18, -d * 0.16, w * 0.22, d * 0.66);
    ctx.strokeRect(w * 0.18, -d * 0.16, w * 0.22, d * 0.66);
  },

  reach_truck: (ctx, w, d, color, paper) => {
    const bodyD = d * 0.56;
    ctx.fillStyle = tint(color, 'aa');
    plate(ctx, -w * 0.48, -d * 0.5, w * 0.96, bodyD, 4);
    // Sideways operator compartment
    ctx.fillStyle = paper;
    plate(ctx, -w * 0.34, -d * 0.4, w * 0.68, bodyD * 0.6, 2);
    // Reach mast carriage
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(-w * 0.48, -d * 0.5 + bodyD, w * 0.96, d * 0.08);
    // Straddle outrigger legs & forks reaching +d/2
    ctx.fillStyle = tint(color, '70');
    ctx.fillRect(-w * 0.5, -d * 0.5 + bodyD + d * 0.08, w * 0.14, d * 0.36);
    ctx.strokeRect(-w * 0.5, -d * 0.5 + bodyD + d * 0.08, w * 0.14, d * 0.36);
    ctx.fillRect(w * 0.36, -d * 0.5 + bodyD + d * 0.08, w * 0.14, d * 0.36);
    ctx.strokeRect(w * 0.36, -d * 0.5 + bodyD + d * 0.08, w * 0.14, d * 0.36);
    ctx.fillStyle = '#475569';
    ctx.fillRect(-w * 0.22, -d * 0.5 + bodyD + d * 0.08, w * 0.1, d * 0.36);
    ctx.fillRect(w * 0.12, -d * 0.5 + bodyD + d * 0.08, w * 0.1, d * 0.36);
  },

  jib_crane: (ctx, w, d, color, paper) => {
    // Pillar base plate on left
    ctx.fillStyle = '#334155';
    plate(ctx, -w * 0.5, -d * 0.48, w * 0.28, d * 0.96, 2);
    ctx.fillStyle = tint(color, 'cc');
    circle(ctx, -w * 0.36, 0, Math.min(w, d) * 0.26, true);
    // Boom arm extending toward +w/2
    ctx.fillStyle = tint(color, '99');
    plate(ctx, -w * 0.36, -d * 0.14, w * 0.86, d * 0.28, 1);
    // Trolley & hook indicator
    ctx.fillStyle = paper;
    plate(ctx, w * 0.14, -d * 0.22, w * 0.16, d * 0.44, 1);
    circle(ctx, w * 0.22, 0, Math.min(w, d) * 0.1, true);
  },

  dock_shelter: (ctx, w, d, color, paper) => {
    // Rear seal flange (-d/2)
    ctx.fillStyle = tint(color, 'bb');
    plate(ctx, -w / 2, -d / 2, w, d * 0.22, 1);
    // Side inflatable cushions
    ctx.fillStyle = tint(color, '88');
    plate(ctx, -w / 2, -d * 0.28, w * 0.14, d * 0.78, 2);
    plate(ctx, w * 0.36, -d * 0.28, w * 0.14, d * 0.78, 2);
    // Clear bay floor
    ctx.fillStyle = paper;
    plate(ctx, -w * 0.36, -d * 0.28, w * 0.72, d * 0.72, 1);
    arrow(ctx, 0, d * 0.3, 0, -d * 0.16, 6);
  },

  industrial_pallet_rack: (ctx, w, d, color, paper) => {
    ctx.fillStyle = paper;
    plate(ctx, -w / 2, -d / 2, w, d, 1);
    // Orange longitudinal beams
    ctx.fillStyle = tint(color, 'cc');
    ctx.fillRect(-w / 2, -d / 2, w, d * 0.1);
    ctx.fillRect(-w / 2, d * 0.4, w, d * 0.1);
    // Two pallet bays inside
    for (const cx of [-w * 0.24, w * 0.24]) {
      ctx.fillStyle = '#fde68a';
      plate(ctx, cx - w * 0.2, -d * 0.34, w * 0.4, d * 0.68, 1);
      line(ctx, cx - w * 0.2, -d * 0.34, cx + w * 0.2, d * 0.34);
      line(ctx, cx + w * 0.2, -d * 0.34, cx - w * 0.2, d * 0.34);
    }
    // Blue uprights
    ctx.fillStyle = '#1d4ed8';
    for (const x of [-w / 2, -w * 0.02, w * 0.46]) {
      ctx.fillRect(x, -d / 2, w * 0.04, d);
    }
  },

  light_picking_rack: (ctx, w, d, color, paper) => {
    ctx.fillStyle = tint(color, '45');
    plate(ctx, -w / 2, -d / 2, w, d, 1);
    // 4 compartment dividers for small picking totes
    for (let i = 1; i <= 3; i++) {
      const x = -w / 2 + (w * i) / 4;
      line(ctx, x, -d / 2, x, d / 2);
    }
    ctx.fillStyle = paper;
    for (let i = 0; i < 4; i++) {
      const bx = -w / 2 + (w * i) / 4 + w * 0.03;
      plate(ctx, bx, -d * 0.32, w * 0.19, d * 0.64, 1);
    }
  },

  automated_storage_asrs: (ctx, w, d, color, paper) => {
    // High-density dual storage towers with center shuttle aisle
    ctx.fillStyle = tint(color, '99');
    plate(ctx, -w / 2, -d / 2, w, d, 2);
    // Left and right rack banks
    ctx.fillStyle = paper;
    plate(ctx, -w * 0.46, -d * 0.42, w * 0.92, d * 0.28, 1);
    plate(ctx, -w * 0.46, d * 0.14, w * 0.92, d * 0.28, 1);
    // Center rail aisle & robotic shuttle
    ctx.fillStyle = '#38bdf8';
    plate(ctx, -w * 0.46, -d * 0.09, w * 0.92, d * 0.18, 1);
    ctx.fillStyle = '#0ea5e9';
    plate(ctx, -w * 0.1, -d * 0.12, w * 0.2, d * 0.24, 1);
    // Divider lines
    for (let i = 1; i <= 4; i++) {
      const x = -w * 0.46 + (w * 0.92 * i) / 5;
      line(ctx, x, -d * 0.42, x, -d * 0.14);
      line(ctx, x, d * 0.14, x, d * 0.42);
    }
  },

  pallet_wrapper: (ctx, w, d, color, paper) => {
    // Rectangular machine deck
    ctx.fillStyle = '#e2e8f0';
    plate(ctx, -w / 2, -d / 2, w, d, 2);
    // Circular turntable on left side
    const r = Math.min(w * 0.34, d * 0.44);
    ctx.fillStyle = paper;
    circle(ctx, -w * 0.12, 0, r, true);
    circle(ctx, -w * 0.12, 0, r * 0.5, true);
    // Film mast tower on right side
    ctx.fillStyle = tint(color, 'bb');
    plate(ctx, w * 0.28, -d * 0.32, w * 0.2, d * 0.64, 2);
  },

  scissor_lift: (ctx, w, d, color, paper) => {
    // Outer chassis
    ctx.fillStyle = tint(color, '80');
    plate(ctx, -w / 2, -d / 2, w, d, 2);
    // Inner guardrailed deck
    ctx.fillStyle = paper;
    plate(ctx, -w * 0.4, -d * 0.4, w * 0.8, d * 0.8, 1);
    // X-brace scissor pattern
    line(ctx, -w * 0.4, -d * 0.4, w * 0.4, d * 0.4);
    line(ctx, w * 0.4, -d * 0.4, -w * 0.4, d * 0.4);
    // Corner wheels
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(-w * 0.5, -d * 0.42, w * 0.1, d * 0.18);
    ctx.fillRect(w * 0.4, -d * 0.42, w * 0.1, d * 0.18);
    ctx.fillRect(-w * 0.5, d * 0.24, w * 0.1, d * 0.18);
    ctx.fillRect(w * 0.4, d * 0.24, w * 0.1, d * 0.18);
  },

  industrial_workbench: (ctx, w, d, color, paper) => {
    ctx.fillStyle = tint(color, '60');
    plate(ctx, -w / 2, -d / 2, w, d, 2);
    // Pegboard backsplash at rear (-d/2)
    ctx.fillStyle = '#334155';
    ctx.fillRect(-w / 2, -d / 2, w, d * 0.14);
    // Vise & tool mat on worktop
    ctx.fillStyle = paper;
    plate(ctx, -w * 0.36, -d * 0.22, w * 0.46, d * 0.58, 1);
    ctx.fillStyle = '#dc2626';
    plate(ctx, w * 0.22, d * 0.08, w * 0.16, d * 0.28, 1);
  },

  fire_hose_cabinet: (ctx, w, d, color, paper) => {
    ctx.fillStyle = tint(color, 'cc');
    plate(ctx, -w / 2, -d / 2, w, d, 1);
    // Front glass hose reel hint
    ctx.fillStyle = paper;
    ctx.fillRect(-w * 0.34, d * 0.1, w * 0.68, d * 0.32);
    circle(ctx, 0, -d * 0.08, Math.min(w, d) * 0.28, true);
  },

  waste_compactor: (ctx, w, d, color, paper) => {
    ctx.fillStyle = tint(color, 'aa');
    plate(ctx, -w / 2, -d / 2, w, d, 2);
    // Hopper chamber on right half
    ctx.fillStyle = paper;
    plate(ctx, -w * 0.08, -d * 0.36, w * 0.52, d * 0.72, 1);
    // Hydraulic ram arrow pushing left-to-right
    arrow(ctx, -w * 0.4, 0, -w * 0.12, 0, 6);
    line(ctx, -w * 0.16, -d * 0.44, -w * 0.16, d * 0.44);
  },

  pedestrian_walkway: (ctx, w, d, color) => {
    ctx.fillStyle = tint(color, '99');
    plate(ctx, -w / 2, -d / 2, w, d, 2);
    // White edge lines
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-w / 2, -d * 0.48, w, d * 0.08);
    ctx.fillRect(-w / 2, d * 0.4, w, d * 0.08);
    // Center directional arrows
    arrow(ctx, -w * 0.34, 0, -w * 0.08, 0, 8);
    arrow(ctx, w * 0.08, 0, w * 0.34, 0, 8);
  },

  pedestrian_crosswalk: (ctx, w, d, _color, paper) => {
    ctx.fillStyle = '#334155';
    plate(ctx, -w / 2, -d / 2, w, d, 1);
    // Zebra stripes across width
    ctx.fillStyle = paper;
    const stripes = 5;
    const stripeH = d / (stripes * 2);
    for (let i = 0; i < stripes; i++) {
      const sy = -d * 0.45 + i * stripeH * 2;
      ctx.fillRect(-w * 0.46, sy, w * 0.92, stripeH);
      ctx.strokeRect(-w * 0.46, sy, w * 0.92, stripeH);
    }
  },

  forklift_lane: (ctx, w, d, color) => {
    ctx.fillStyle = tint(color, '38');
    plate(ctx, -w / 2, -d / 2, w, d, 1);
    // Solid yellow traffic borders
    ctx.fillStyle = tint(color, 'ee');
    ctx.fillRect(-w / 2, -d / 2, w, d * 0.08);
    ctx.fillRect(-w / 2, d * 0.42, w, d * 0.08);
    // Center dashed hint & direction arrow
    line(ctx, -w * 0.38, 0, -w * 0.16, 0);
    arrow(ctx, w * 0.04, 0, w * 0.38, 0, 10);
  },

  hazard_floor_zone: (ctx, w, d, color) => {
    ctx.fillStyle = tint(color, '45');
    plate(ctx, -w / 2, -d / 2, w, d, 2);
    // Diagonal hazard hatching
    const step = w * 0.14;
    for (let x = -w * 0.48; x < w * 0.48 - step * 0.4; x += step) {
      line(ctx, x, -d * 0.46, x + step * 0.45, d * 0.46);
    }
    ctx.strokeRect(-w / 2, -d / 2, w, d);
  },

  safety_railing_corner: (ctx, w, d, color) => {
    const t = Math.min(w, d) * 0.14;
    // L-shaped yellow-black guardrail along back (-d/2) and left (-w/2)
    ctx.fillStyle = tint(color, 'cc');
    plate(ctx, -w / 2, -d / 2, w, t, 2);
    plate(ctx, -w / 2, -d / 2, t, d, 2);
    // 3 corner posts
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(-w / 2, -d / 2, t * 1.1, t * 1.1);
    ctx.fillRect(w / 2 - t * 1.1, -d / 2, t * 1.1, t * 1.1);
    ctx.fillRect(-w / 2, d / 2 - t * 1.1, t * 1.1, t * 1.1);
  },

  safety_bollard: (ctx, w, d, color) => {
    ctx.fillStyle = '#334155';
    plate(ctx, -w / 2, -d / 2, w, d, 2);
    ctx.fillStyle = tint(color, 'ee');
    circle(ctx, 0, 0, Math.min(w, d) * 0.36, true);
    circle(ctx, 0, 0, Math.min(w, d) * 0.16, true);
  },
};

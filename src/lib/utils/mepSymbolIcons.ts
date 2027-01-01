/** Vector IEC/UNE architectural schematic drawers for the extended MEP symbol catalog. */

type MepDrawFn = (ctx: CanvasRenderingContext2D, w: number, d: number, color: string, paper: string) => void;

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string) {
  ctx.fillStyle = color;
  ctx.font = `bold ${Math.max(5, size)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

function outletHead(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.45, cy);
  ctx.lineTo(cx - r * 0.45, cy - r * 1.35);
  ctx.moveTo(cx + r * 0.45, cy);
  ctx.lineTo(cx + r * 0.45, cy - r * 1.35);
  ctx.stroke();
}

export const mepSymbolDrawers: Record<string, MepDrawFn> = {
  // === Electrical ===
  sym_double_outlet: (ctx, w, d, color) => {
    const r = Math.min(w * 0.24, d * 0.42);
    outletHead(ctx, -r * 1.15, r * 0.55, r * 0.8, color);
    outletHead(ctx, r * 1.15, r * 0.55, r * 0.8, color);
    ctx.beginPath();
    ctx.moveTo(-w * 0.42, r * 0.55);
    ctx.lineTo(w * 0.42, r * 0.55);
    ctx.stroke();
  },
  sym_gfci_outlet: (ctx, w, d, color) => {
    const r = Math.min(w, d) * 0.36;
    ctx.strokeStyle = color;
    ctx.strokeRect(-r, -r, r * 2, r * 2);
    outletHead(ctx, 0, r * 0.45, r * 0.5, color);
    label(ctx, 'IP', 0, r * 0.72, r * 0.48, color);
  },
  sym_usb_outlet: (ctx, w, d, color, paper) => {
    const r = Math.min(w, d) * 0.4;
    ctx.fillStyle = paper;
    ctx.strokeStyle = color;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.strokeRect(-r, -r, r * 2, r * 2);
    label(ctx, 'USB', 0, 0, r * 0.62, color);
  },
  sym_2way_switch: (ctx, w, d, color, paper) => {
    const r = Math.min(w, d) * 0.22;
    ctx.strokeStyle = color;
    ctx.fillStyle = paper;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 1.3, -r * 1.8);
    ctx.moveTo(r * 1.3, -r * 1.8);
    ctx.lineTo(r * 1.8, -r * 1.45);
    ctx.moveTo(0, r);
    ctx.lineTo(-r * 1.3, r * 1.8);
    ctx.moveTo(-r * 1.3, r * 1.8);
    ctx.lineTo(-r * 1.8, r * 1.45);
    ctx.stroke();
  },
  sym_dimmer: (ctx, w, d, color, paper) => {
    const r = Math.min(w, d) * 0.34;
    ctx.strokeStyle = color;
    ctx.fillStyle = paper;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, r * 0.85);
    ctx.lineTo(r * 0.85, -r * 0.85);
    ctx.moveTo(r * 0.4, -r * 0.85);
    ctx.lineTo(r * 0.85, -r * 0.85);
    ctx.lineTo(r * 0.85, -r * 0.4);
    ctx.stroke();
  },
  sym_panel_board: (ctx, w, d, color, paper) => {
    ctx.fillStyle = paper;
    ctx.strokeStyle = color;
    ctx.fillRect(-w * 0.45, -d * 0.42, w * 0.9, d * 0.84);
    ctx.strokeRect(-w * 0.45, -d * 0.42, w * 0.9, d * 0.84);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-w * 0.45, -d * 0.42);
    ctx.lineTo(w * 0.45, -d * 0.42);
    ctx.lineTo(w * 0.45, d * 0.42);
    ctx.closePath();
    ctx.fill();
  },
  sym_wall_sconce: (ctx, w, d, color) => {
    const r = Math.min(w, d) * 0.35;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(-r, d * 0.38);
    ctx.lineTo(r, d * 0.38);
    ctx.moveTo(0, d * 0.38);
    ctx.lineTo(0, 0);
    ctx.moveTo(-r * 0.65, -r * 0.65);
    ctx.lineTo(r * 0.65, r * 0.65);
    ctx.moveTo(r * 0.65, -r * 0.65);
    ctx.lineTo(-r * 0.65, r * 0.65);
    ctx.stroke();
  },
  sym_led_strip: (ctx, w, d, color) => {
    ctx.fillStyle = color + '40';
    ctx.strokeStyle = color;
    ctx.fillRect(-w * 0.48, -d * 0.3, w * 0.96, d * 0.6);
    ctx.strokeRect(-w * 0.48, -d * 0.3, w * 0.96, d * 0.6);
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.arc((i / 4) * w * 0.85, 0, Math.min(w, d) * 0.14, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    }
  },
  sym_ev_charger: (ctx, w, d, color, paper) => {
    ctx.fillStyle = paper;
    ctx.strokeStyle = color;
    ctx.fillRect(-w * 0.44, -d * 0.42, w * 0.88, d * 0.84);
    ctx.strokeRect(-w * 0.44, -d * 0.42, w * 0.88, d * 0.84);
    label(ctx, 'EV', 0, 0, Math.min(w, d) * 0.52, color);
  },
  sym_emergency_light: (ctx, w, d, color, paper) => {
    ctx.fillStyle = paper;
    ctx.strokeStyle = color;
    ctx.fillRect(-w * 0.45, -d * 0.4, w * 0.9, d * 0.8);
    ctx.strokeRect(-w * 0.45, -d * 0.4, w * 0.9, d * 0.8);
    ctx.beginPath();
    ctx.moveTo(-w * 0.35, -d * 0.3);
    ctx.lineTo(w * 0.35, d * 0.3);
    ctx.moveTo(w * 0.35, -d * 0.3);
    ctx.lineTo(-w * 0.35, d * 0.3);
    ctx.stroke();
    label(ctx, 'E', 0, 0, Math.min(w, d) * 0.62, color);
  },

  // === Plumbing ===
  sym_hot_water: (ctx, w, d, color, paper) => {
    const r = Math.min(w, d) * 0.38;
    ctx.fillStyle = paper;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    label(ctx, 'H', 0, 0, r * 1.1, color);
  },
  sym_cold_water: (ctx, w, d, color, paper) => {
    const r = Math.min(w, d) * 0.38;
    ctx.fillStyle = paper;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    label(ctx, 'C', 0, 0, r * 1.1, color);
  },
  sym_shutoff_valve: (ctx, w, d, color) => {
    const rw = w * 0.42;
    const rh = d * 0.35;
    ctx.fillStyle = color + '40';
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(-rw, -rh);
    ctx.lineTo(0, 0);
    ctx.lineTo(-rw, rh);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(rw, -rh);
    ctx.lineTo(0, 0);
    ctx.lineTo(rw, rh);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  },
  sym_floor_drain: (ctx, w, d, color, paper) => {
    const s = Math.min(w, d) * 0.78;
    ctx.fillStyle = paper;
    ctx.strokeStyle = color;
    ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.strokeRect(-s / 2, -s / 2, s, s);
    ctx.beginPath();
    ctx.moveTo(-s * 0.32, -s * 0.2);
    ctx.lineTo(s * 0.32, -s * 0.2);
    ctx.moveTo(-s * 0.32, 0);
    ctx.lineTo(s * 0.32, 0);
    ctx.moveTo(-s * 0.32, s * 0.2);
    ctx.lineTo(s * 0.32, s * 0.2);
    ctx.stroke();
  },
  sym_downspout: (ctx, w, d, color, paper) => {
    const r = Math.min(w, d) * 0.38;
    ctx.fillStyle = paper;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
    ctx.stroke();
  },
  sym_manifold: (ctx, w, d, color, paper) => {
    ctx.fillStyle = paper;
    ctx.strokeStyle = color;
    ctx.fillRect(-w * 0.46, -d * 0.4, w * 0.92, d * 0.8);
    ctx.strokeRect(-w * 0.46, -d * 0.4, w * 0.92, d * 0.8);
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.arc((i / 3) * w * 0.75, 0, Math.min(w, d) * 0.16, 0, Math.PI * 2);
      ctx.stroke();
    }
  },
  sym_dishwasher_hookup: (ctx, w, d, color, paper) => {
    const s = Math.min(w, d) * 0.78;
    ctx.fillStyle = paper;
    ctx.strokeStyle = color;
    ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.strokeRect(-s / 2, -s / 2, s, s);
    label(ctx, 'DW', 0, 0, s * 0.42, color);
  },
  sym_outdoor_faucet: (ctx, w, d, color) => {
    const r = Math.min(w, d) * 0.35;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(-r, 0);
    ctx.lineTo(r * 0.7, 0);
    ctx.lineTo(r * 0.7, r * 0.8);
    ctx.moveTo(-r * 0.25, -r * 0.65);
    ctx.lineTo(r * 0.25, -r * 0.65);
    ctx.moveTo(0, -r * 0.65);
    ctx.lineTo(0, 0);
    ctx.stroke();
  },

  // === HVAC ===
  sym_radiator: (ctx, w, d, color, paper) => {
    ctx.fillStyle = paper;
    ctx.strokeStyle = color;
    ctx.fillRect(-w * 0.46, -d * 0.4, w * 0.92, d * 0.8);
    ctx.strokeRect(-w * 0.46, -d * 0.4, w * 0.92, d * 0.8);
    const fins = 7;
    for (let i = 1; i < fins; i++) {
      const x = -w * 0.46 + (w * 0.92 * i) / fins;
      ctx.beginPath();
      ctx.moveTo(x, -d * 0.4);
      ctx.lineTo(x, d * 0.4);
      ctx.stroke();
    }
  },
  sym_ac_split: (ctx, w, d, color, paper) => {
    ctx.fillStyle = paper;
    ctx.strokeStyle = color;
    ctx.fillRect(-w * 0.46, -d * 0.4, w * 0.92, d * 0.8);
    ctx.strokeRect(-w * 0.46, -d * 0.4, w * 0.92, d * 0.8);
    label(ctx, 'AC', 0, 0, Math.min(w, d) * 0.56, color);
  },
  sym_ac_outdoor: (ctx, w, d, color, paper) => {
    ctx.fillStyle = paper;
    ctx.strokeStyle = color;
    ctx.fillRect(-w * 0.46, -d * 0.42, w * 0.92, d * 0.84);
    ctx.strokeRect(-w * 0.46, -d * 0.42, w * 0.92, d * 0.84);
    const r = Math.min(w, d) * 0.34;
    ctx.beginPath();
    ctx.arc(-w * 0.12, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-w * 0.12 - r * 0.7, 0);
    ctx.lineTo(-w * 0.12 + r * 0.7, 0);
    ctx.moveTo(-w * 0.12, -r * 0.7);
    ctx.lineTo(-w * 0.12, r * 0.7);
    ctx.stroke();
  },
  sym_thermostat: (ctx, w, d, color, paper) => {
    const r = Math.min(w, d) * 0.38;
    ctx.fillStyle = paper;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    label(ctx, 'T', 0, 0, r * 1.1, color);
  },
  sym_boiler: (ctx, w, d, color, paper) => {
    ctx.fillStyle = paper;
    ctx.strokeStyle = color;
    ctx.fillRect(-w * 0.44, -d * 0.42, w * 0.88, d * 0.84);
    ctx.strokeRect(-w * 0.44, -d * 0.42, w * 0.88, d * 0.84);
    ctx.beginPath();
    ctx.arc(0, 0, Math.min(w, d) * 0.25, 0, Math.PI * 2);
    ctx.stroke();
    label(ctx, 'B', 0, 0, Math.min(w, d) * 0.34, color);
  },
  sym_vent_grille: (ctx, w, d, color, paper) => {
    ctx.fillStyle = paper;
    ctx.strokeStyle = color;
    ctx.fillRect(-w * 0.45, -d * 0.4, w * 0.9, d * 0.8);
    ctx.strokeRect(-w * 0.45, -d * 0.4, w * 0.9, d * 0.8);
    ctx.beginPath();
    ctx.moveTo(-w * 0.35, -d * 0.15);
    ctx.lineTo(w * 0.35, -d * 0.15);
    ctx.moveTo(-w * 0.35, d * 0.15);
    ctx.lineTo(w * 0.35, d * 0.15);
    ctx.stroke();
  },

  // === Telecom & Security ===
  sym_ethernet: (ctx, w, d, color, paper) => {
    const r = Math.min(w, d) * 0.4;
    ctx.fillStyle = paper;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r, r * 0.85);
    ctx.lineTo(-r, r * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    label(ctx, 'D', 0, r * 0.28, r * 0.72, color);
  },
  sym_tv_antenna: (ctx, w, d, color, paper) => {
    const s = Math.min(w, d) * 0.76;
    ctx.fillStyle = paper;
    ctx.strokeStyle = color;
    ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.strokeRect(-s / 2, -s / 2, s, s);
    label(ctx, 'TV', 0, 0, s * 0.44, color);
  },
  sym_wifi_ap: (ctx, w, d, color) => {
    const r = Math.min(w, d) * 0.42;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, r * 0.45, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
    for (const f of [0.42, 0.7, 0.96]) {
      ctx.beginPath();
      ctx.arc(0, r * 0.45, r * f, -Math.PI * 0.78, -Math.PI * 0.22);
      ctx.stroke();
    }
  },
  sym_intercom: (ctx, w, d, color, paper) => {
    ctx.fillStyle = paper;
    ctx.strokeStyle = color;
    ctx.fillRect(-w * 0.42, -d * 0.4, w * 0.84, d * 0.8);
    ctx.strokeRect(-w * 0.42, -d * 0.4, w * 0.84, d * 0.8);
    label(ctx, 'IC', 0, 0, Math.min(w, d) * 0.56, color);
  },
  sym_cctv: (ctx, w, d, color) => {
    const r = Math.min(w, d) * 0.36;
    ctx.fillStyle = color + '35';
    ctx.strokeStyle = color;
    ctx.fillRect(-r, -r * 0.55, r * 1.4, r * 1.1);
    ctx.strokeRect(-r, -r * 0.55, r * 1.4, r * 1.1);
    ctx.beginPath();
    ctx.moveTo(r * 0.4, 0);
    ctx.lineTo(r * 1.1, -r * 0.55);
    ctx.lineTo(r * 1.1, r * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  },
  sym_alarm_sensor: (ctx, w, d, color, paper) => {
    const r = Math.min(w, d) * 0.4;
    ctx.fillStyle = paper;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    label(ctx, 'PIR', 0, 0, r * 0.62, color);
  },

  // === Linear Conduit / Pipe Runs & Industrial MEP Endpoints ===
  sym_elec_circuit: (ctx, w, d, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.5, d * 0.16);
    ctx.beginPath();
    ctx.moveTo(-w * 0.48, 0);
    ctx.lineTo(w * 0.48, 0);
    ctx.stroke();
    // Phase ticks
    for (const fx of [-0.25, 0, 0.25]) {
      ctx.beginPath();
      ctx.moveTo(w * fx - d * 0.25, -d * 0.35);
      ctx.lineTo(w * fx + d * 0.25, d * 0.35);
      ctx.stroke();
    }
  },
  sym_elec_3phase: (ctx, w, d, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.5, d * 0.15);
    for (const oy of [-d * 0.22, 0, d * 0.22]) {
      ctx.beginPath();
      ctx.moveTo(-w * 0.48, oy);
      ctx.lineTo(w * 0.48, oy);
      ctx.stroke();
    }
    label(ctx, '3~', 0, 0, Math.max(6, d * 0.72), color);
  },
  sym_cable_tray: (ctx, w, d, color) => {
    ctx.strokeStyle = color;
    ctx.fillStyle = color + '25';
    ctx.fillRect(-w * 0.48, -d * 0.42, w * 0.96, d * 0.84);
    ctx.strokeRect(-w * 0.48, -d * 0.42, w * 0.96, d * 0.84);
    for (let x = -w * 0.4; x <= w * 0.4; x += Math.max(12, w * 0.1)) {
      ctx.beginPath();
      ctx.moveTo(x, -d * 0.42);
      ctx.lineTo(x, d * 0.42);
      ctx.stroke();
    }
  },
  sym_3phase_outlet: (ctx, w, d, color, paper) => {
    const r = Math.min(w, d) * 0.42;
    ctx.fillStyle = paper;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    label(ctx, '3~', 0, 0, r * 0.78, color);
  },
  sym_pipe_cold: (ctx, w, d, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(-w * 0.48, -d * 0.2, w * 0.96, d * 0.4);
    label(ctx, 'AF', 0, 0, Math.max(6, d * 0.65), '#ffffff');
  },
  sym_pipe_hot: (ctx, w, d, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(-w * 0.48, -d * 0.2, w * 0.96, d * 0.4);
    label(ctx, 'ACS', 0, 0, Math.max(5.5, d * 0.6), '#ffffff');
  },
  sym_pipe_drain: (ctx, w, d, color) => {
    ctx.fillStyle = color + '45';
    ctx.strokeStyle = color;
    ctx.fillRect(-w * 0.48, -d * 0.34, w * 0.96, d * 0.68);
    ctx.strokeRect(-w * 0.48, -d * 0.34, w * 0.96, d * 0.68);
    // Flow arrow
    ctx.beginPath();
    ctx.moveTo(-w * 0.14, 0);
    ctx.lineTo(w * 0.14, 0);
    ctx.lineTo(w * 0.06, -d * 0.22);
    ctx.moveTo(w * 0.14, 0);
    ctx.lineTo(w * 0.06, d * 0.22);
    ctx.stroke();
  },
  sym_pipe_air: (ctx, w, d, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(-w * 0.48, -d * 0.18, w * 0.96, d * 0.36);
    label(ctx, 'AIR', 0, 0, Math.max(5.5, d * 0.58), '#ffffff');
  },
  sym_compressed_air_point: (ctx, w, d, color, paper) => {
    const r = Math.min(w, d) * 0.42;
    ctx.fillStyle = paper;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    label(ctx, 'P', 0, 0, r * 0.85, color);
  },
  sym_fire_sprinkler: (ctx, w, d, color, paper) => {
    const r = Math.min(w, d) * 0.4;
    ctx.fillStyle = paper;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 0.7, -r * 0.7);
    ctx.lineTo(r * 0.7, r * 0.7);
    ctx.moveTo(r * 0.7, -r * 0.7);
    ctx.lineTo(-r * 0.7, r * 0.7);
    ctx.stroke();
  },
};

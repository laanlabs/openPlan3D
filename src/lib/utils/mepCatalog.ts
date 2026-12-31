import type { FurnitureDef } from './furnitureCatalog';

/**
 * Extended MEP technical 2D-only symbol catalog (Electrical, Plumbing, HVAC, Telecom & Security).
 * Imported with explicit `.ts` extension from `furnitureCatalog.ts` so `tooling/catalog-manifest.mjs`
 * can load it directly in plain Node without a bundler.
 */
export const mepExtraSymbols: FurnitureDef[] = [
  // Electrical (+10)
  { id: 'sym_double_outlet', name: 'Double Outlet', category: 'Electrical', icon: '🔌', color: '#2563eb', width: 20, depth: 15, height: 0, symbol: true },
  { id: 'sym_gfci_outlet', name: 'Waterproof / GFCI Outlet', category: 'Electrical', icon: '💧', color: '#1d4ed8', width: 16, depth: 16, height: 0, symbol: true },
  { id: 'sym_usb_outlet', name: 'USB Outlet', category: 'Electrical', icon: '🔌', color: '#2563eb', width: 16, depth: 16, height: 0, symbol: true },
  { id: 'sym_2way_switch', name: '2-Way Switch', category: 'Electrical', icon: '🔘', color: '#2563eb', width: 16, depth: 16, height: 0, symbol: true },
  { id: 'sym_dimmer', name: 'Dimmer Switch', category: 'Electrical', icon: '🔆', color: '#2563eb', width: 16, depth: 16, height: 0, symbol: true },
  { id: 'sym_panel_board', name: 'Distribution Panel', category: 'Electrical', icon: '⚡', color: '#1e40af', width: 40, depth: 15, height: 0, symbol: true },
  { id: 'sym_wall_sconce', name: 'Wall Light Point', category: 'Electrical', icon: '💡', color: '#eab308', width: 16, depth: 16, height: 0, symbol: true },
  { id: 'sym_led_strip', name: 'LED Strip Run', category: 'Electrical', icon: '✨', color: '#ca8a04', width: 100, depth: 10, height: 0, symbol: true },
  { id: 'sym_ev_charger', name: 'EV Wallbox Charger', category: 'Electrical', icon: '🔋', color: '#16a34a', width: 32, depth: 20, height: 0, symbol: true },
  { id: 'sym_emergency_light', name: 'Emergency Light', category: 'Electrical', icon: '🚨', color: '#dc2626', width: 24, depth: 14, height: 0, symbol: true },
  { id: 'sym_elec_circuit', name: 'Electrical Circuit Run 230V', category: 'Electrical', icon: '〰️', color: '#2563eb', width: 200, depth: 12, height: 0, symbol: true },
  { id: 'sym_elec_3phase', name: '3-Phase Circuit Run 400V', category: 'Electrical', icon: '⚡', color: '#ea580c', width: 200, depth: 14, height: 0, symbol: true },
  { id: 'sym_cable_tray', name: 'Industrial Cable Tray', category: 'Electrical', icon: '🪜', color: '#475569', width: 200, depth: 30, height: 0, symbol: true },
  { id: 'sym_3phase_outlet', name: '3-Phase Industrial Outlet 400V', category: 'Electrical', icon: '🔌', color: '#dc2626', width: 24, depth: 20, height: 0, symbol: true },

  // Plumbing (+8)
  { id: 'sym_hot_water', name: 'Hot Water Point', category: 'Plumbing', icon: '🔴', color: '#dc2626', width: 15, depth: 15, height: 0, symbol: true },
  { id: 'sym_cold_water', name: 'Cold Water Point', category: 'Plumbing', icon: '🔵', color: '#0284c7', width: 15, depth: 15, height: 0, symbol: true },
  { id: 'sym_shutoff_valve', name: 'Shutoff Valve', category: 'Plumbing', icon: '🔧', color: '#0ea5e9', width: 18, depth: 14, height: 0, symbol: true },
  { id: 'sym_floor_drain', name: 'Floor Drain', category: 'Plumbing', icon: '⬛', color: '#0369a1', width: 18, depth: 18, height: 0, symbol: true },
  { id: 'sym_downspout', name: 'Rain Downspout', category: 'Plumbing', icon: '⬇️', color: '#0ea5e9', width: 16, depth: 16, height: 0, symbol: true },
  { id: 'sym_manifold', name: 'Plumbing Manifold', category: 'Plumbing', icon: '🧰', color: '#0284c7', width: 45, depth: 16, height: 0, symbol: true },
  { id: 'sym_dishwasher_hookup', name: 'Dishwasher Hookup', category: 'Plumbing', icon: '🫧', color: '#0ea5e9', width: 16, depth: 16, height: 0, symbol: true },
  { id: 'sym_outdoor_faucet', name: 'Outdoor Faucet', category: 'Plumbing', icon: '🚰', color: '#0284c7', width: 16, depth: 16, height: 0, symbol: true },
  { id: 'sym_pipe_cold', name: 'Cold Water Pipe Run', category: 'Plumbing', icon: '💧', color: '#0284c7', width: 200, depth: 12, height: 0, symbol: true },
  { id: 'sym_pipe_hot', name: 'Hot Water Pipe Run', category: 'Plumbing', icon: '🔥', color: '#dc2626', width: 200, depth: 12, height: 0, symbol: true },
  { id: 'sym_pipe_drain', name: 'Drainage / Waste Pipe Run', category: 'Plumbing', icon: '⬛', color: '#64748b', width: 200, depth: 14, height: 0, symbol: true },
  { id: 'sym_pipe_air', name: 'Compressed Air Pipe Run', category: 'Plumbing', icon: '💨', color: '#0891b2', width: 200, depth: 12, height: 0, symbol: true },
  { id: 'sym_compressed_air_point', name: 'Compressed Air Drop', category: 'Plumbing', icon: '🌀', color: '#0891b2', width: 18, depth: 18, height: 0, symbol: true },

  // HVAC (+6)
  { id: 'sym_radiator', name: 'Radiator Point', category: 'HVAC', icon: '♨️', color: '#ea580c', width: 90, depth: 16, height: 0, symbol: true },
  { id: 'sym_ac_split', name: 'AC Split (Indoor)', category: 'HVAC', icon: '❄️', color: '#0284c7', width: 85, depth: 22, height: 0, symbol: true },
  { id: 'sym_ac_outdoor', name: 'AC Condenser (Outdoor)', category: 'HVAC', icon: '🌀', color: '#0369a1', width: 80, depth: 36, height: 0, symbol: true },
  { id: 'sym_thermostat', name: 'Thermostat', category: 'HVAC', icon: '🌡️', color: '#ea580c', width: 16, depth: 16, height: 0, symbol: true },
  { id: 'sym_boiler', name: 'Boiler / Aerothermal', category: 'HVAC', icon: '🔥', color: '#c2410c', width: 48, depth: 36, height: 0, symbol: true },
  { id: 'sym_vent_grille', name: 'Ventilation Grille', category: 'HVAC', icon: '🌬️', color: '#0891b2', width: 30, depth: 18, height: 0, symbol: true },

  // Telecom & Security (+6)
  { id: 'sym_ethernet', name: 'RJ45 Data Port', category: 'Telecom & Security', icon: '🌐', color: '#7c3aed', width: 16, depth: 16, height: 0, symbol: true },
  { id: 'sym_tv_antenna', name: 'TV / Coax Port', category: 'Telecom & Security', icon: '📺', color: '#6d28d9', width: 16, depth: 16, height: 0, symbol: true },
  { id: 'sym_wifi_ap', name: 'Wi-Fi Access Point', category: 'Telecom & Security', icon: '📶', color: '#7c3aed', width: 20, depth: 20, height: 0, symbol: true },
  { id: 'sym_intercom', name: 'Video Intercom', category: 'Telecom & Security', icon: '🔔', color: '#5b21b6', width: 18, depth: 14, height: 0, symbol: true },
  { id: 'sym_cctv', name: 'CCTV Camera', category: 'Telecom & Security', icon: '📷', color: '#4c1d95', width: 20, depth: 20, height: 0, symbol: true },
  { id: 'sym_alarm_sensor', name: 'Motion / Alarm Sensor', category: 'Telecom & Security', icon: '🛡️', color: '#dc2626', width: 16, depth: 16, height: 0, symbol: true },
  { id: 'sym_fire_sprinkler', name: 'Fire Sprinkler Head', category: 'Telecom & Security', icon: '🚿', color: '#dc2626', width: 22, depth: 22, height: 0, symbol: true },
];

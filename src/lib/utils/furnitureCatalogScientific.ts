import type { FurnitureDef } from './furnitureCatalog';

/**
 * The Scientific set (issue #195): furniture and instruments for laboratories and observatories.
 * Drawn by the app (setObjects/), so no model files. Sizes are typical ones in cm and every object
 * can be resized. `loose` marks bench-top instruments, which rest on the bench they are placed on.
 */
const set = 'scientific' as const;

export const scientificCatalog: FurnitureDef[] = [
  // Benches & tables
  { id: 'lab_bench', name: 'Lab Bench', category: 'Benches & Tables', icon: '🧪', color: '#94a3b8', width: 180, depth: 75, height: 90, set },
  { id: 'lab_island_shelves', name: 'Lab Island with Shelves', category: 'Benches & Tables', icon: '🧪', color: '#94a3b8', width: 300, depth: 150, height: 180, set },
  { id: 'optical_table', name: 'Optical Table', category: 'Benches & Tables', icon: '🔬', color: '#374151', width: 240, depth: 120, height: 80, set },
  { id: 'electronics_workbench', name: 'Electronics Workbench', category: 'Benches & Tables', icon: '🔌', color: '#a16207', width: 180, depth: 80, height: 90, set },
  { id: 'esd_bench', name: 'ESD Bench', category: 'Benches & Tables', icon: '⚡', color: '#2563eb', width: 150, depth: 75, height: 90, set },
  { id: 'esd_bench_shelves', name: 'ESD Bench with Shelves', category: 'Benches & Tables', icon: '⚡', color: '#2563eb', width: 150, depth: 75, height: 180, set },
  { id: 'soldering_bench_shelves', name: 'Soldering Bench with Shelves', category: 'Benches & Tables', icon: '🔥', color: '#0f766e', width: 150, depth: 75, height: 180, set },
  { id: 'granite_surface_plate', name: 'Granite Surface Plate', category: 'Benches & Tables', icon: '⬛', color: '#1f2937', width: 120, depth: 80, height: 95, set },
  { id: 'vibration_table', name: 'Vibration Table', category: 'Benches & Tables', icon: '〰️', color: '#4b5563', width: 90, depth: 75, height: 80, set },
  // Lab furnishings
  { id: 'lab_trolley', name: 'Lab Trolley', category: 'Lab Furnishings', icon: '🛒', color: '#cbd5e1', width: 80, depth: 50, height: 90, set },
  { id: 'lab_stool', name: 'Lab Stool', category: 'Lab Furnishings', icon: '🪑', color: '#1f2937', width: 40, depth: 40, height: 65, set, noTop: true },
  { id: 'dry_storage_cabinet', name: 'Dry Storage Cabinet', category: 'Lab Furnishings', icon: '🗄️', color: '#e5e7eb', width: 90, depth: 60, height: 180, set },
  { id: 'lab_sink', name: 'Lab Sink', category: 'Lab Furnishings', icon: '🚰', color: '#cbd5e1', width: 120, depth: 65, height: 90, set, noTop: true },
  { id: 'instrument_rack', name: 'Instrument Rack', category: 'Lab Furnishings', icon: '🎛️', color: '#374151', width: 60, depth: 80, height: 200, set, noTop: true },
  { id: 'control_console', name: 'Control Console', category: 'Lab Furnishings', icon: '🎛️', color: '#475569', width: 180, depth: 100, height: 120, set, noTop: true },
  // Optics
  { id: 'microscope', name: 'Microscope', category: 'Optics', icon: '🔬', color: '#e5e7eb', width: 25, depth: 35, height: 40, set, loose: true, noTop: true },
  { id: 'optical_rail', name: 'Optical Rail', category: 'Optics', icon: '📏', color: '#111827', width: 120, depth: 10, height: 10, set, loose: true, noTop: true },
  { id: 'laser_head', name: 'Laser Head', category: 'Optics', icon: '🔦', color: '#b91c1c', width: 45, depth: 15, height: 15, set, loose: true, noTop: true },
  { id: 'optical_screen', name: 'Optical Screen', category: 'Optics', icon: '⬜', color: '#f3f4f6', width: 40, depth: 20, height: 50, set, loose: true, noTop: true },
  { id: 'spectrometer', name: 'Spectrometer', category: 'Optics', icon: '🌈', color: '#6b7280', width: 50, depth: 40, height: 25, set, loose: true },
  // Instruments
  { id: 'oscilloscope', name: 'Oscilloscope', category: 'Instruments', icon: '📈', color: '#d1d5db', width: 38, depth: 18, height: 22, set, loose: true },
  { id: 'bench_power_supply', name: 'Bench Power Supply', category: 'Instruments', icon: '🔋', color: '#9ca3af', width: 25, depth: 32, height: 16, set, loose: true },
  { id: 'soldering_station', name: 'Soldering Station', category: 'Instruments', icon: '🔥', color: '#1d4ed8', width: 28, depth: 20, height: 14, set, loose: true, noTop: true },
  { id: 'probe_station', name: 'Probe Station', category: 'Instruments', icon: '🔍', color: '#6b7280', width: 90, depth: 80, height: 70, set, loose: true, noTop: true },
  { id: 'precision_balance', name: 'Precision Balance', category: 'Instruments', icon: '⚖️', color: '#e5e7eb', width: 22, depth: 35, height: 30, set, loose: true, noTop: true },
  // Test equipment
  { id: 'tensile_test_frame', name: 'Tensile Test Frame', category: 'Test Equipment', icon: '🏋️', color: '#1e3a8a', width: 100, depth: 70, height: 220, set, noTop: true },
  { id: 'environmental_test_chamber', name: 'Environmental Test Chamber', category: 'Test Equipment', icon: '🌡️', color: '#e5e7eb', width: 110, depth: 140, height: 200, set },
  { id: 'hardness_tester', name: 'Hardness Tester', category: 'Test Equipment', icon: '💎', color: '#0f766e', width: 30, depth: 55, height: 80, set, loose: true, noTop: true },
  // Astronomy
  { id: 'reflecting_telescope', name: 'Reflecting Telescope', category: 'Astronomy', icon: '🔭', color: '#111827', width: 100, depth: 100, height: 170, set, noTop: true },
  { id: 'refracting_telescope', name: 'Refracting Telescope', category: 'Astronomy', icon: '🔭', color: '#f3f4f6', width: 100, depth: 100, height: 160, set, noTop: true },
  { id: 'radio_telescope_dish', name: 'Radio Telescope Dish', category: 'Astronomy', icon: '📡', color: '#e5e7eb', width: 300, depth: 300, height: 350, set, noTop: true },
  { id: 'telescope_pier', name: 'Telescope Pier', category: 'Astronomy', icon: '🗼', color: '#4b5563', width: 40, depth: 40, height: 110, set },
  { id: 'all_sky_camera', name: 'All-Sky Camera', category: 'Astronomy', icon: '📷', color: '#e5e7eb', width: 25, depth: 25, height: 30, set, loose: true, noTop: true },
];

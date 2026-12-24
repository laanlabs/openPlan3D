import type { FurnitureDef } from './furnitureCatalog';

/**
 * The Commercial set (issue #195): equipment for shops, commercial kitchens, warehouses, workshops
 * and reception areas. Drawn by the app (setObjects/), so no model files. Sizes are typical ones in cm
 * and every object can be resized. `loose` marks what is carried to a table or a rack and may rest on one.
 */
const set = 'commercial' as const;

export const commercialCatalog: FurnitureDef[] = [
  // Counters & kiosks
  { id: 'checkout_lane', name: 'Checkout Lane', category: 'Counters & Kiosks', icon: '🛒', color: '#64748b', width: 250, depth: 110, height: 90, set },
  { id: 'self_checkout', name: 'Self Checkout', category: 'Counters & Kiosks', icon: '🧾', color: '#475569', width: 120, depth: 70, height: 150, set },
  { id: 'ticket_kiosk', name: 'Ticket Kiosk', category: 'Counters & Kiosks', icon: '🎫', color: '#0369a1', width: 60, depth: 50, height: 160, set },
  { id: 'reception_desk', name: 'Reception Desk', category: 'Counters & Kiosks', icon: '🛎️', color: '#a16207', width: 220, depth: 90, height: 110, set },
  // Racks & displays
  { id: 'gondola_shelving', name: 'Gondola Shelving', category: 'Racks & Displays', icon: '🗄️', color: '#94a3b8', width: 120, depth: 90, height: 160, set, noTop: true },
  { id: 'glass_display_case', name: 'Glass Display Case', category: 'Racks & Displays', icon: '🔲', color: '#7dd3fc', width: 150, depth: 60, height: 100, set },
  { id: 'garment_rack', name: 'Garment Rack', category: 'Racks & Displays', icon: '👔', color: '#9ca3af', width: 150, depth: 55, height: 160, set, noTop: true },
  { id: 'refrigerated_display', name: 'Refrigerated Display', category: 'Racks & Displays', icon: '🧊', color: '#bae6fd', width: 190, depth: 90, height: 200, set, noTop: true },
  { id: 'pallet_rack', name: 'Pallet Rack', category: 'Racks & Displays', icon: '🏗️', color: '#ea580c', width: 280, depth: 110, height: 400, set, noTop: true },
  { id: 'server_rack', name: 'Server Rack', category: 'Racks & Displays', icon: '🖥️', color: '#1f2937', width: 60, depth: 110, height: 200, set, noTop: true },
  { id: 'open_frame_server_rack', name: 'Open-Frame Server Rack', category: 'Racks & Displays', icon: '🖥️', color: '#374151', width: 55, depth: 80, height: 200, set, noTop: true },
  // Material handling
  { id: 'belt_conveyor', name: 'Belt Conveyor', category: 'Material Handling', icon: '➡️', color: '#4b5563', width: 300, depth: 70, height: 90, set },
  { id: 'roller_conveyor', name: 'Roller Conveyor', category: 'Material Handling', icon: '➡️', color: '#9ca3af', width: 300, depth: 70, height: 80, set },
  { id: 'pallet_jack', name: 'Pallet Jack', category: 'Material Handling', icon: '🛠️', color: '#dc2626', width: 55, depth: 155, height: 120, set, noTop: true },
  { id: 'shipping_pallet', name: 'Shipping Pallet', category: 'Material Handling', icon: '🟫', color: '#b45309', width: 120, depth: 80, height: 15, set, loose: true },
  { id: 'lift_table', name: 'Lift Table', category: 'Material Handling', icon: '⬆️', color: '#2563eb', width: 130, depth: 80, height: 90, set },
  { id: 'rolling_tool_cart', name: 'Rolling Tool Cart', category: 'Material Handling', icon: '🧰', color: '#b91c1c', width: 85, depth: 50, height: 95, set },
  { id: 'shopping_cart', name: 'Shopping Cart', category: 'Material Handling', icon: '🛒', color: '#9ca3af', width: 60, depth: 100, height: 105, set, noTop: true },
  { id: 'packing_station', name: 'Packing Station', category: 'Material Handling', icon: '📦', color: '#a16207', width: 180, depth: 80, height: 200, set, noTop: true },
  // Food equipment
  { id: 'stainless_prep_table', name: 'Stainless Prep Table', category: 'Food Equipment', icon: '🔪', color: '#cbd5e1', width: 150, depth: 70, height: 90, set },
  { id: 'six_burner_range', name: 'Six-Burner Range', category: 'Food Equipment', icon: '🍳', color: '#94a3b8', width: 90, depth: 85, height: 95, set, noTop: true },
  { id: 'deck_oven', name: 'Deck Oven', category: 'Food Equipment', icon: '🍞', color: '#94a3b8', width: 130, depth: 100, height: 170, set },
  { id: 'three_bay_sink', name: 'Three-Bay Sink', category: 'Food Equipment', icon: '🚰', color: '#cbd5e1', width: 190, depth: 70, height: 110, set, noTop: true },
  { id: 'espresso_machine', name: 'Espresso Machine', category: 'Food Equipment', icon: '☕', color: '#b91c1c', width: 75, depth: 55, height: 50, set, loose: true },
  // Machine tools
  { id: 'cnc_mill', name: 'CNC Mill', category: 'Machine Tools', icon: '⚙️', color: '#e5e7eb', width: 250, depth: 220, height: 260, set, noTop: true },
  { id: 'metal_lathe', name: 'Metal Lathe', category: 'Machine Tools', icon: '⚙️', color: '#0f766e', width: 220, depth: 90, height: 140, set, noTop: true },
  { id: 'drill_press', name: 'Drill Press', category: 'Machine Tools', icon: '🔩', color: '#1d4ed8', width: 50, depth: 75, height: 170, set, noTop: true },
  { id: 'table_saw', name: 'Table Saw', category: 'Machine Tools', icon: '🪚', color: '#6b7280', width: 160, depth: 110, height: 90, set, noTop: true },
  // Tool tables
  { id: 'tool_table_drawers', name: 'Tool Table with Drawers', category: 'Tool Tables', icon: '🧰', color: '#b45309', width: 180, depth: 75, height: 90, set },
  { id: 'tool_table_side_cabinet', name: 'Tool Table with Side Cabinet', category: 'Tool Tables', icon: '🧰', color: '#b45309', width: 180, depth: 75, height: 90, set },
  // Office equipment
  { id: 'photocopier', name: 'Photocopier', category: 'Office Equipment', icon: '🖨️', color: '#e5e7eb', width: 65, depth: 70, height: 115, set, noTop: true },
  { id: 'wide_format_plotter', name: 'Wide-Format Plotter', category: 'Office Equipment', icon: '🖨️', color: '#d1d5db', width: 190, depth: 70, height: 115, set, noTop: true },
  { id: 'waiting_seats', name: 'Waiting Seats', category: 'Office Equipment', icon: '💺', color: '#1e40af', width: 180, depth: 65, height: 85, set, noTop: true },
];

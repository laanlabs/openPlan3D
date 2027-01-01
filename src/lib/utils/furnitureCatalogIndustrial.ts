import type { FurnitureDef } from './furnitureCatalog';

/**
 * The Industrial set: equipment and infrastructure for industrial warehouses, workshops, and
 * logistics halls ("naves industriales"). Drawn procedurally in 2D and 3D (setObjects/), so no
 * external model downloads are needed. Sizes are typical cm dimensions and fully resizable.
 */
const set = 'industrial' as const;

export const industrialCatalog: FurnitureDef[] = [
  // Logistics & Docks
  { id: 'forklift', name: 'Forklift', category: 'Logistics & Docks', icon: '🚜', color: '#f59e0b', width: 120, depth: 240, height: 215, set, noTop: true },
  { id: 'delivery_truck', name: 'Delivery Truck', category: 'Logistics & Docks', icon: '🚚', color: '#e2e8f0', width: 250, depth: 700, height: 360, set, noTop: true },
  { id: 'loading_dock', name: 'Loading Dock Leveler', category: 'Logistics & Docks', icon: '🚧', color: '#64748b', width: 300, depth: 220, height: 120, set },
  { id: 'overhead_crane', name: 'Overhead Crane Bridge', category: 'Logistics & Docks', icon: '🏗️', color: '#eab308', width: 600, depth: 140, height: 110, set, noTop: true },
  { id: 'electric_pallet_jack', name: 'Electric Pallet Jack', category: 'Logistics & Docks', icon: '🛞', color: '#eab308', width: 70, depth: 175, height: 125, set, noTop: true },
  { id: 'reach_truck', name: 'Reach Truck', category: 'Logistics & Docks', icon: '🚜', color: '#f97316', width: 130, depth: 235, height: 280, set, noTop: true },
  { id: 'jib_crane', name: 'Pillar Jib Crane', category: 'Logistics & Docks', icon: '🏗️', color: '#eab308', width: 260, depth: 100, height: 320, set, noTop: true },
  { id: 'dock_shelter', name: 'Dock Shelter / Seal', category: 'Logistics & Docks', icon: '🚪', color: '#334155', width: 340, depth: 110, height: 360, set, noTop: true },

  // Industrial Storage
  { id: 'cantilever_rack', name: 'Cantilever Rack', category: 'Industrial Storage', icon: '📏', color: '#2563eb', width: 300, depth: 120, height: 350, set, noTop: true },
  { id: 'heavy_shelving', name: 'Heavy-Duty Shelving', category: 'Industrial Storage', icon: '🗄️', color: '#ea580c', width: 240, depth: 80, height: 250, set, noTop: true },
  { id: 'storage_silo', name: 'Storage Silo', category: 'Industrial Storage', icon: '🛢️', color: '#94a3b8', width: 220, depth: 220, height: 450, set, noTop: true },
  { id: 'industrial_bin', name: 'Industrial Pallet Bin', category: 'Industrial Storage', icon: '📦', color: '#0284c7', width: 120, depth: 100, height: 100, set, loose: true },
  { id: 'industrial_pallet_rack', name: 'Industrial Pallet Rack', category: 'Industrial Storage', icon: '🗄️', color: '#ea580c', width: 300, depth: 110, height: 450, set, noTop: true },
  { id: 'light_picking_rack', name: 'Light Picking Shelving', category: 'Industrial Storage', icon: '📚', color: '#3b82f6', width: 180, depth: 60, height: 200, set, noTop: true },
  { id: 'automated_storage_asrs', name: 'Automated Smart Storage (AS/RS)', category: 'Industrial Storage', icon: '🤖', color: '#0f172a', width: 320, depth: 240, height: 520, set, noTop: true },
  { id: 'pallet_wrapper', name: 'Stretch Pallet Wrapper', category: 'Industrial Storage', icon: '🔄', color: '#0284c7', width: 220, depth: 160, height: 240, set, noTop: true },

  // Industrial Plant & Safety
  { id: 'industrial_compressor', name: 'Air Compressor Unit', category: 'Industrial Plant & Safety', icon: '💨', color: '#1d4ed8', width: 160, depth: 80, height: 150, set, noTop: true },
  { id: 'electrical_cabinet', name: 'Industrial Electrical Cabinet', category: 'Industrial Plant & Safety', icon: '⚡', color: '#475569', width: 120, depth: 60, height: 210, set, noTop: true },
  { id: 'welding_booth', name: 'Welding Booth', category: 'Industrial Plant & Safety', icon: '🔥', color: '#dc2626', width: 220, depth: 180, height: 220, set, noTop: true },
  { id: 'safety_barrier', name: 'Safety Guardrail', category: 'Industrial Plant & Safety', icon: '🛡️', color: '#facc15', width: 200, depth: 20, height: 110, set, noTop: true },
  { id: 'scissor_lift', name: 'Scissor Lift Platform', category: 'Industrial Plant & Safety', icon: '⬆️', color: '#ef4444', width: 120, depth: 220, height: 210, set, noTop: true },
  { id: 'industrial_workbench', name: 'Heavy Industrial Workbench', category: 'Industrial Plant & Safety', icon: '🛠️', color: '#475569', width: 200, depth: 80, height: 175, set },
  { id: 'fire_hose_cabinet', name: 'Fire Hose Cabinet (BIE)', category: 'Industrial Plant & Safety', icon: '🧯', color: '#dc2626', width: 80, depth: 35, height: 160, set, noTop: true },
  { id: 'waste_compactor', name: 'Industrial Waste Compactor', category: 'Industrial Plant & Safety', icon: '♻️', color: '#15803d', width: 240, depth: 170, height: 150, set, noTop: true },
  { id: 'pedestrian_walkway', name: 'Pedestrian Walkway Strip', category: 'Industrial Plant & Safety', icon: '🚶', color: '#16a34a', width: 300, depth: 120, height: 1, set, noTop: true },
  { id: 'pedestrian_crosswalk', name: 'Pedestrian Crosswalk', category: 'Industrial Plant & Safety', icon: '🦓', color: '#f8fafc', width: 200, depth: 120, height: 1, set, noTop: true },
  { id: 'forklift_lane', name: 'Forklift Traffic Lane', category: 'Industrial Plant & Safety', icon: '➡️', color: '#facc15', width: 400, depth: 180, height: 1, set, noTop: true },
  { id: 'hazard_floor_zone', name: 'Hazard Safety Zone', category: 'Industrial Plant & Safety', icon: '⚠️', color: '#f59e0b', width: 240, depth: 180, height: 1, set, noTop: true },
  { id: 'safety_railing_corner', name: 'Corner Safety Railing (L-Shape)', category: 'Industrial Plant & Safety', icon: '📐', color: '#facc15', width: 150, depth: 150, height: 110, set, noTop: true },
  { id: 'safety_bollard', name: 'Safety Protection Bollard', category: 'Industrial Plant & Safety', icon: '🟡', color: '#facc15', width: 30, depth: 30, height: 100, set, noTop: true },
];

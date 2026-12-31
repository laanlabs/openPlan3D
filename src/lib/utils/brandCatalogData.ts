/** Curated retail furniture & home-improvement reference catalog (IKEA, Leroy Merlin, JYSK, Maisons du Monde, Sklum). */

export type BrandId = 'ikea' | 'leroy_merlin' | 'jysk' | 'maisons_du_monde' | 'sklum';

export interface BrandMeta {
  id: BrandId;
  name: string;
  color: string;
  website: string;
}

export interface BrandProduct {
  sku: string;
  brand: BrandId;
  series: string;
  name: string;
  catalogId: string;
  category: string;
  /** Real product dimensions in cm */
  width: number;
  depth: number;
  height: number;
  color: string;
  priceEur: number;
  link: string;
  material?: string;
}

export const BRANDS: readonly BrandMeta[] = [
  { id: 'ikea', name: 'IKEA', color: '#0058a3', website: 'https://www.ikea.com/es/es/' },
  { id: 'leroy_merlin', name: 'Leroy Merlin', color: '#16a34a', website: 'https://www.leroymerlin.es/' },
  { id: 'jysk', name: 'JYSK', color: '#0f2f66', website: 'https://jysk.es/' },
  { id: 'maisons_du_monde', name: 'Maisons du Monde', color: '#b45309', website: 'https://www.maisonsdumonde.com/ES/es' },
  { id: 'sklum', name: 'Sklum', color: '#334155', website: 'https://www.sklum.com/es/' },
];

const ikeaUrl = (q: string) => `https://www.ikea.com/es/es/search/?q=${encodeURIComponent(q)}`;
const leroyUrl = (q: string) => `https://www.leroymerlin.es/search?q=${encodeURIComponent(q)}`;
const jyskUrl = (q: string) => `https://jysk.es/search?query=${encodeURIComponent(q)}`;
const mdmUrl = (q: string) => `https://www.maisonsdumonde.com/ES/es/search?q=${encodeURIComponent(q)}`;
const sklumUrl = (q: string) => `https://www.sklum.com/es/buscar?q=${encodeURIComponent(q)}`;

export const BRAND_PRODUCTS: readonly BrandProduct[] = [
  // === IKEA (29 products) ===
  { sku: 'IK-49440597', brand: 'ikea', series: 'KIVIK', name: 'KIVIK 3-Seat Sofa', catalogId: 'sofa', category: 'Living Room', width: 228, depth: 95, height: 83, color: '#64748b', priceEur: 599, link: ikeaUrl('KIVIK sofa 3 plazas'), material: 'Fabric' },
  { sku: 'IK-69216757', brand: 'ikea', series: 'FRIHETEN', name: 'FRIHETEN Corner Sofa-Bed', catalogId: 'sofa_l', category: 'Living Room', width: 230, depth: 151, height: 66, color: '#475569', priceEur: 549, link: ikeaUrl('FRIHETEN sofa esquina'), material: 'Fabric' },
  { sku: 'IK-09320046', brand: 'ikea', series: 'EKTORP', name: 'EKTORP 2-Seat Loveseat', catalogId: 'loveseat', category: 'Living Room', width: 179, depth: 88, height: 88, color: '#e2e8f0', priceEur: 399, link: ikeaUrl('EKTORP sofa 2 plazas'), material: 'Cotton' },
  { sku: 'IK-80359854', brand: 'ikea', series: 'STRANDMON', name: 'STRANDMON Wing Chair', catalogId: 'chair', category: 'Living Room', width: 82, depth: 96, height: 101, color: '#334155', priceEur: 249, link: ikeaUrl('STRANDMON sillon'), material: 'Fabric' },
  { sku: 'IK-79240799', brand: 'ikea', series: 'POÄNG', name: 'POÄNG Armchair', catalogId: 'chair', category: 'Living Room', width: 68, depth: 82, height: 100, color: '#d6d3d1', priceEur: 119, link: ikeaUrl('POANG sillon'), material: 'Wood' },
  { sku: 'IK-40104294', brand: 'ikea', series: 'LACK', name: 'LACK Coffee Table', catalogId: 'coffee_table', category: 'Living Room', width: 90, depth: 55, height: 45, color: '#e5e7eb', priceEur: 29.99, link: ikeaUrl('LACK mesa centro'), material: 'Wood' },
  { sku: 'IK-70239710', brand: 'ikea', series: 'STOCKHOLM', name: 'STOCKHOLM Walnut Coffee Table', catalogId: 'coffee_table', category: 'Living Room', width: 180, depth: 59, height: 40, color: '#92400e', priceEur: 299, link: ikeaUrl('STOCKHOLM mesa centro'), material: 'Wood' },
  { sku: 'IK-49184998', brand: 'ikea', series: 'BESTÅ', name: 'BESTÅ TV Bench', catalogId: 'tv_stand', category: 'Living Room', width: 180, depth: 42, height: 48, color: '#f1f5f9', priceEur: 215, link: ikeaUrl('BESTA mueble TV'), material: 'Wood' },
  { sku: 'IK-00263850', brand: 'ikea', series: 'BILLY', name: 'BILLY Bookcase 80×202', catalogId: 'bookshelf', category: 'Living Room', width: 80, depth: 28, height: 202, color: '#f8fafc', priceEur: 59.99, link: ikeaUrl('BILLY estanteria'), material: 'Wood' },
  { sku: 'IK-30275861', brand: 'ikea', series: 'KALLAX', name: 'KALLAX Shelving Unit 4×4', catalogId: 'storage', category: 'Living Room', width: 147, depth: 39, height: 147, color: '#f8fafc', priceEur: 99.99, link: ikeaUrl('KALLAX estanteria'), material: 'Wood' },
  { sku: 'IK-40425525', brand: 'ikea', series: 'STOENSE', name: 'STOENSE Low Pile Rug', catalogId: 'rug', category: 'Decor', width: 170, depth: 240, height: 2, color: '#d6d3d1', priceEur: 99, link: ikeaUrl('STOENSE alfombra'), material: 'Fabric' },
  { sku: 'IK-00215307', brand: 'ikea', series: 'HEKTAR', name: 'HEKTAR Floor Lamp', catalogId: 'floor_lamp', category: 'Lighting', width: 47, depth: 47, height: 181, color: '#374151', priceEur: 69.99, link: ikeaUrl('HEKTAR lampara pie'), material: 'Metal' },
  { sku: 'IK-29009475', brand: 'ikea', series: 'MALM', name: 'MALM Queen Bed Frame', catalogId: 'bed_queen', category: 'Bedroom', width: 209, depth: 176, height: 100, color: '#d6b48c', priceEur: 249, link: ikeaUrl('MALM cama'), material: 'Wood' },
  { sku: 'IK-79009816', brand: 'ikea', series: 'HEMNES', name: 'HEMNES Single Bed', catalogId: 'bed_twin', category: 'Bedroom', width: 211, depth: 104, height: 112, color: '#f8fafc', priceEur: 199, link: ikeaUrl('HEMNES cama individual'), material: 'Wood' },
  { sku: 'IK-80214549', brand: 'ikea', series: 'MALM', name: 'MALM 2-Drawer Nightstand', catalogId: 'nightstand', category: 'Bedroom', width: 40, depth: 48, height: 55, color: '#f1f5f9', priceEur: 49.99, link: ikeaUrl('MALM mesita noche'), material: 'Wood' },
  { sku: 'IK-60403574', brand: 'ikea', series: 'MALM', name: 'MALM 6-Drawer Dresser', catalogId: 'dresser', category: 'Bedroom', width: 160, depth: 48, height: 78, color: '#f8fafc', priceEur: 179, link: ikeaUrl('MALM comoda 6 cajones'), material: 'Wood' },
  { sku: 'IK-59244893', brand: 'ikea', series: 'PAX', name: 'PAX / FORSAND Wardrobe', catalogId: 'wardrobe', category: 'Bedroom', width: 150, depth: 60, height: 236, color: '#f1f5f9', priceEur: 445, link: ikeaUrl('PAX FORSAND armario'), material: 'Wood' },
  { sku: 'IK-70340826', brand: 'ikea', series: 'EKEDALEN', name: 'EKEDALEN Extendable Table', catalogId: 'dining_table', category: 'Dining', width: 120, depth: 80, height: 75, color: '#b08968', priceEur: 229, link: ikeaUrl('EKEDALEN mesa comedor'), material: 'Wood' },
  { sku: 'IK-70103250', brand: 'ikea', series: 'INGOLF', name: 'INGOLF Dining Chair', catalogId: 'dining_chair', category: 'Dining', width: 43, depth: 52, height: 91, color: '#f8fafc', priceEur: 69, link: ikeaUrl('INGOLF silla'), material: 'Wood' },
  { sku: 'IK-00388628', brand: 'ikea', series: 'HAVSTA', name: 'HAVSTA Sideboard', catalogId: 'storage', category: 'Dining', width: 121, depth: 47, height: 89, color: '#6b7280', priceEur: 299, link: ikeaUrl('HAVSTA aparador'), material: 'Wood' },
  { sku: 'IK-60244745', brand: 'ikea', series: 'MICKE', name: 'MICKE Desk 142×50', catalogId: 'desk', category: 'Office', width: 142, depth: 50, height: 75, color: '#f8fafc', priceEur: 119, link: ikeaUrl('MICKE escritorio'), material: 'Wood' },
  { sku: 'IK-19022808', brand: 'ikea', series: 'BEKANT', name: 'BEKANT Desk 160×80', catalogId: 'desk', category: 'Office', width: 160, depth: 80, height: 75, color: '#d6b48c', priceEur: 219, link: ikeaUrl('BEKANT escritorio'), material: 'Wood' },
  { sku: 'IK-70261150', brand: 'ikea', series: 'MARKUS', name: 'MARKUS Office Chair', catalogId: 'office_chair', category: 'Office', width: 62, depth: 60, height: 140, color: '#334155', priceEur: 199, link: ikeaUrl('MARKUS silla oficina'), material: 'Fabric' },
  { sku: 'IK-39291321', brand: 'ikea', series: 'METOD', name: 'METOD / VOXTORP Base Unit', catalogId: 'counter', category: 'Kitchen', width: 120, depth: 62, height: 88, color: '#f1f5f9', priceEur: 340, link: ikeaUrl('METOD VOXTORP mueble cocina'), material: 'Wood' },
  { sku: 'IK-40496429', brand: 'ikea', series: 'LAGAN', name: 'LAGAN Fridge/Freezer', catalogId: 'fridge', category: 'Kitchen', width: 55, depth: 58, height: 177, color: '#e2e8f0', priceEur: 349, link: ikeaUrl('LAGAN frigorifico'), material: 'Metal' },
  { sku: 'IK-00411723', brand: 'ikea', series: 'MATTRADITION', name: 'MATTRADITION Built-in Oven', catalogId: 'oven', category: 'Kitchen', width: 60, depth: 55, height: 60, color: '#374151', priceEur: 299, link: ikeaUrl('MATTRADITION horno'), material: 'Metal' },
  { sku: 'IK-60475500', brand: 'ikea', series: 'RENODLAD', name: 'RENODLAD Dishwasher', catalogId: 'dishwasher', category: 'Kitchen', width: 60, depth: 55, height: 82, color: '#cbd5e1', priceEur: 449, link: ikeaUrl('RENODLAD lavavajillas'), material: 'Metal' },
  { sku: 'IK-00462332', brand: 'ikea', series: 'KILSVIKEN', name: 'KILSVIKEN Quartz Sink', catalogId: 'sink_k', category: 'Kitchen', width: 56, depth: 46, height: 85, color: '#475569', priceEur: 199, link: ikeaUrl('KILSVIKEN fregadero'), material: 'Stone' },
  { sku: 'IK-40508404', brand: 'ikea', series: 'FEJKA', name: 'FEJKA Artificial Monstera', catalogId: 'floor_plant', category: 'Decor', width: 45, depth: 45, height: 130, color: '#22c55e', priceEur: 49.99, link: ikeaUrl('FEJKA planta'), material: 'Plastic' },

  // === Leroy Merlin (21 products) ===
  { sku: 'LM-82671234', brand: 'leroy_merlin', series: 'Sensea Remix', name: 'Sensea Remix Vanity 80', catalogId: 'sink_b', category: 'Bathroom', width: 80, depth: 46, height: 85, color: '#cbd5e1', priceEur: 279, link: leroyUrl('Sensea Remix mueble lavabo'), material: 'Wood' },
  { sku: 'LM-82419820', brand: 'leroy_merlin', series: 'Sensea Neo', name: 'Sensea Neo Shower 120×80', catalogId: 'shower', category: 'Bathroom', width: 120, depth: 80, height: 200, color: '#bae6fd', priceEur: 389, link: leroyUrl('Sensea Neo mampara ducha'), material: 'Glass' },
  { sku: 'LM-82144510', brand: 'leroy_merlin', series: 'Sensea Essential', name: 'Sensea Essential Bathtub', catalogId: 'bathtub', category: 'Bathroom', width: 170, depth: 75, height: 56, color: '#f8fafc', priceEur: 269, link: leroyUrl('Sensea banera acrilica'), material: 'Acrylic' },
  { sku: 'LM-16328445', brand: 'leroy_merlin', series: 'Roca The Gap', name: 'Roca The Gap WC', catalogId: 'toilet', category: 'Bathroom', width: 37, depth: 65, height: 79, color: '#f8fafc', priceEur: 249, link: leroyUrl('Roca The Gap inodoro'), material: 'Ceramic' },
  { sku: 'LM-15109234', brand: 'leroy_merlin', series: 'Roca Victoria', name: 'Roca Victoria Bidet', catalogId: 'bidet', category: 'Bathroom', width: 36, depth: 53, height: 40, color: '#f8fafc', priceEur: 119, link: leroyUrl('Roca Victoria bide'), material: 'Ceramic' },
  { sku: 'LM-84552019', brand: 'leroy_merlin', series: 'Sensea', name: 'Sensea Backlit LED Mirror', catalogId: 'mirror', category: 'Bathroom', width: 80, depth: 5, height: 70, color: '#94a3b8', priceEur: 89.99, link: leroyUrl('Sensea espejo LED'), material: 'Glass' },
  { sku: 'LM-83901122', brand: 'leroy_merlin', series: 'Delinia iD', name: 'Delinia iD Base Module 120', catalogId: 'counter', category: 'Kitchen', width: 120, depth: 60, height: 85, color: '#e2e8f0', priceEur: 319, link: leroyUrl('Delinia iD mueble cocina'), material: 'Wood' },
  { sku: 'LM-82990114', brand: 'leroy_merlin', series: 'Teka', name: 'Teka HBB 605 Oven', catalogId: 'oven', category: 'Kitchen', width: 60, depth: 56, height: 60, color: '#1e293b', priceEur: 269, link: leroyUrl('Teka horno HBB 605'), material: 'Metal' },
  { sku: 'LM-82774512', brand: 'leroy_merlin', series: 'Balay', name: 'Balay 3EB865FR Induction', catalogId: 'stove', category: 'Kitchen', width: 60, depth: 52, height: 85, color: '#0f172a', priceEur: 349, link: leroyUrl('Balay induccion 3EB865FR'), material: 'Glass' },
  { sku: 'LM-82334410', brand: 'leroy_merlin', series: 'Delinia', name: 'Delinia Stainless Sink', catalogId: 'sink_k', category: 'Kitchen', width: 60, depth: 50, height: 85, color: '#94a3b8', priceEur: 109, link: leroyUrl('Delinia fregadero acero'), material: 'Metal' },
  { sku: 'LM-84901230', brand: 'leroy_merlin', series: 'Beko', name: 'Beko Washer-Dryer 8kg', catalogId: 'washer_dryer', category: 'Bathroom', width: 60, depth: 60, height: 84, color: '#e2e8f0', priceEur: 429, link: leroyUrl('Beko lavasecadora'), material: 'Metal' },
  { sku: 'LM-83661209', brand: 'leroy_merlin', series: 'Spaceo Home', name: 'Spaceo Home Wardrobe 120', catalogId: 'wardrobe', category: 'Bedroom', width: 120, depth: 60, height: 200, color: '#f8fafc', priceEur: 329, link: leroyUrl('Spaceo Home armario'), material: 'Wood' },
  { sku: 'LM-83119800', brand: 'leroy_merlin', series: 'Spaceo Kub', name: 'Spaceo Kub Modular Shelf', catalogId: 'bookshelf', category: 'Living Room', width: 105, depth: 32, height: 140, color: '#b08968', priceEur: 79.99, link: leroyUrl('Spaceo Kub estanteria'), material: 'Wood' },
  { sku: 'LM-84118821', brand: 'leroy_merlin', series: 'Inspire', name: 'Inspire Pendant Lamp 45', catalogId: 'pendant_light', category: 'Lighting', width: 45, depth: 45, height: 35, color: '#fbbf24', priceEur: 59.99, link: leroyUrl('Inspire lampara colgante'), material: 'Metal' },
  { sku: 'LM-82550091', brand: 'leroy_merlin', series: 'Inspire', name: 'Inspire Recessed LED Spot', catalogId: 'recessed_light', category: 'Lighting', width: 15, depth: 15, height: 5, color: '#f8fafc', priceEur: 12.99, link: leroyUrl('Inspire foco empotrable'), material: 'Metal' },
  { sku: 'LM-84339102', brand: 'leroy_merlin', series: 'Inspire', name: 'Inspire LED Ceiling Light', catalogId: 'ceiling_light', category: 'Lighting', width: 40, depth: 40, height: 10, color: '#fef08a', priceEur: 44.99, link: leroyUrl('Inspire plafon LED'), material: 'Plastic' },
  { sku: 'LM-82607741', brand: 'leroy_merlin', series: 'Naterial', name: 'Naterial Odyssea Patio Table', catalogId: 'patio_table', category: 'Outdoor Furniture', width: 160, depth: 100, height: 75, color: '#475569', priceEur: 499, link: leroyUrl('Naterial Odyssea mesa'), material: 'Metal' },
  { sku: 'LM-82607755', brand: 'leroy_merlin', series: 'Naterial', name: 'Naterial Patio Chair', catalogId: 'patio_chair', category: 'Outdoor Furniture', width: 56, depth: 58, height: 85, color: '#64748b', priceEur: 69.99, link: leroyUrl('Naterial silla jardin'), material: 'Metal' },
  { sku: 'LM-83882041', brand: 'leroy_merlin', series: 'Naterial', name: 'Naterial Bioclimatic Pergola', catalogId: 'pergola', category: 'Structures', width: 300, depth: 300, height: 250, color: '#334155', priceEur: 1499, link: leroyUrl('Naterial pergola bioclimatica'), material: 'Metal' },
  { sku: 'LM-82112090', brand: 'leroy_merlin', series: 'Dexter', name: 'Dexter Garage Workbench', catalogId: 'workbench', category: 'Garage', width: 160, depth: 60, height: 85, color: '#78716c', priceEur: 189, link: leroyUrl('Dexter banco trabajo'), material: 'Metal' },
  { sku: 'LM-82112140', brand: 'leroy_merlin', series: 'Dexter', name: 'Dexter Tool Cabinet', catalogId: 'tool_cabinet', category: 'Garage', width: 70, depth: 45, height: 140, color: '#dc2626', priceEur: 169, link: leroyUrl('Dexter armario herramientas'), material: 'Metal' },

  // === JYSK (18 products) ===
  { sku: 'JY-3600451', brand: 'jysk', series: 'GEDVED', name: 'GEDVED 3-Seat Sofa', catalogId: 'sofa', category: 'Living Room', width: 210, depth: 84, height: 85, color: '#94a3b8', priceEur: 499, link: jyskUrl('GEDVED sofa'), material: 'Fabric' },
  { sku: 'JY-3601902', brand: 'jysk', series: 'VEJLBY', name: 'VEJLBY Chaise Sofa', catalogId: 'sofa_l', category: 'Living Room', width: 243, depth: 156, height: 86, color: '#cbd5e1', priceEur: 699, link: jyskUrl('VEJLBY sofa'), material: 'Fabric' },
  { sku: 'JY-3600811', brand: 'jysk', series: 'EGEDAL', name: 'EGEDAL 2.5-Seat Sofa', catalogId: 'loveseat', category: 'Living Room', width: 170, depth: 81, height: 82, color: '#64748b', priceEur: 349, link: jyskUrl('EGEDAL sofa'), material: 'Fabric' },
  { sku: 'JY-3611092', brand: 'jysk', series: 'UDSBJERG', name: 'UDSBJERG Velvet Armchair', catalogId: 'chair', category: 'Living Room', width: 64, depth: 68, height: 86, color: '#15803d', priceEur: 125, link: jyskUrl('UDSBJERG sillon'), material: 'Fabric' },
  { sku: 'JY-3618201', brand: 'jysk', series: 'DOKKEDAL', name: 'DOKKEDAL Coffee Table', catalogId: 'coffee_table', category: 'Living Room', width: 115, depth: 60, height: 45, color: '#e2e8f0', priceEur: 75, link: jyskUrl('DOKKEDAL mesa centro'), material: 'Wood' },
  { sku: 'JY-3620441', brand: 'jysk', series: 'AALBORG', name: 'AALBORG TV Stand', catalogId: 'tv_stand', category: 'Living Room', width: 150, depth: 40, height: 50, color: '#b08968', priceEur: 149, link: jyskUrl('AALBORG mueble TV'), material: 'Wood' },
  { sku: 'JY-3644120', brand: 'jysk', series: 'TRAPPEDAL', name: 'TRAPPEDAL Bookcase', catalogId: 'bookshelf', category: 'Living Room', width: 70, depth: 30, height: 178, color: '#92400e', priceEur: 95, link: jyskUrl('TRAPPEDAL estanteria'), material: 'Wood' },
  { sku: 'JY-3600125', brand: 'jysk', series: 'KONGSBERG', name: 'KONGSBERG Bed Frame 160', catalogId: 'bed_queen', category: 'Bedroom', width: 218, depth: 172, height: 101, color: '#64748b', priceEur: 299, link: jyskUrl('KONGSBERG cama'), material: 'Fabric' },
  { sku: 'JY-3617221', brand: 'jysk', series: 'LIMFJORDEN', name: 'LIMFJORDEN Nightstand', catalogId: 'nightstand', category: 'Bedroom', width: 41, depth: 48, height: 56, color: '#d6b48c', priceEur: 45, link: jyskUrl('LIMFJORDEN mesita'), material: 'Wood' },
  { sku: 'JY-3617235', brand: 'jysk', series: 'LIMFJORDEN', name: 'LIMFJORDEN 6-Drawer Dresser', catalogId: 'dresser', category: 'Bedroom', width: 161, depth: 48, height: 79, color: '#d6b48c', priceEur: 199, link: jyskUrl('LIMFJORDEN comoda'), material: 'Wood' },
  { sku: 'JY-3600987', brand: 'jysk', series: 'VINDERUP', name: 'VINDERUP 3-Door Wardrobe', catalogId: 'wardrobe', category: 'Bedroom', width: 151, depth: 59, height: 200, color: '#b08968', priceEur: 279, link: jyskUrl('VINDERUP armario'), material: 'Wood' },
  { sku: 'JY-3619550', brand: 'jysk', series: 'MARSTRAND', name: 'MARSTRAND Dining Table', catalogId: 'dining_table', category: 'Dining', width: 120, depth: 80, height: 75, color: '#f8fafc', priceEur: 299, link: jyskUrl('MARSTRAND mesa comedor'), material: 'Wood' },
  { sku: 'JY-3611440', brand: 'jysk', series: 'JONSTRUP', name: 'JONSTRUP Dining Chair', catalogId: 'dining_chair', category: 'Dining', width: 45, depth: 53, height: 87, color: '#92400e', priceEur: 45, link: jyskUrl('JONSTRUP silla'), material: 'Leather' },
  { sku: 'JY-3648021', brand: 'jysk', series: 'MARKSKEL', name: 'MARKSKEL Sideboard', catalogId: 'storage', category: 'Dining', width: 132, depth: 43, height: 88, color: '#f8fafc', priceEur: 269, link: jyskUrl('MARKSKEL aparador'), material: 'Wood' },
  { sku: 'JY-3620112', brand: 'jysk', series: 'TAMHOLT', name: 'TAMHOLT Oak Desk', catalogId: 'desk', category: 'Office', width: 100, depth: 50, height: 77, color: '#d6b48c', priceEur: 115, link: jyskUrl('TAMHOLT escritorio'), material: 'Wood' },
  { sku: 'JY-3620334', brand: 'jysk', series: 'ABBETVED', name: 'ABBETVED Desk 120×48', catalogId: 'desk', category: 'Office', width: 120, depth: 48, height: 76, color: '#f8fafc', priceEur: 99, link: jyskUrl('ABBETVED escritorio'), material: 'Wood' },
  { sku: 'JY-3620990', brand: 'jysk', series: 'TJELE', name: 'TJELE Ergonomic Office Chair', catalogId: 'office_chair', category: 'Office', width: 68, depth: 77, height: 120, color: '#1e293b', priceEur: 139, link: jyskUrl('TJELE silla oficina'), material: 'Leather' },
  { sku: 'JY-3680412', brand: 'jysk', series: 'RINGSTED', name: 'RINGSTED Woven Rug', catalogId: 'rug', category: 'Decor', width: 160, depth: 230, height: 2, color: '#c2956b', priceEur: 89, link: jyskUrl('RINGSTED alfombra'), material: 'Fabric' },

  // === Maisons du Monde (6 products) ===
  { sku: 'MDM-218940', brand: 'maisons_du_monde', series: 'NIO', name: 'NIO Linen 3-Seat Sofa', catalogId: 'sofa', category: 'Living Room', width: 212, depth: 92, height: 84, color: '#e7e5e4', priceEur: 799, link: mdmUrl('NIO sofa lino'), material: 'Fabric' },
  { sku: 'MDM-189231', brand: 'maisons_du_monde', series: 'PORTOBELLO', name: 'PORTOBELLO Solid Oak TV Unit', catalogId: 'tv_stand', category: 'Living Room', width: 160, depth: 45, height: 55, color: '#b08968', priceEur: 429, link: mdmUrl('PORTOBELLO mueble TV'), material: 'Wood' },
  { sku: 'MDM-201554', brand: 'maisons_du_monde', series: 'ANDERSEN', name: 'ANDERSEN Dining Table', catalogId: 'dining_table', category: 'Dining', width: 160, depth: 90, height: 76, color: '#92400e', priceEur: 499, link: mdmUrl('ANDERSEN mesa comedor'), material: 'Wood' },
  { sku: 'MDM-230118', brand: 'maisons_du_monde', series: 'LOUNG', name: 'LOUNG Bouclé Armchair', catalogId: 'chair', category: 'Living Room', width: 78, depth: 78, height: 82, color: '#f5f5f4', priceEur: 299, link: mdmUrl('LOUNG sillon boucle'), material: 'Fabric' },
  { sku: 'MDM-214098', brand: 'maisons_du_monde', series: 'LOUISON', name: 'LOUISON Arched Brass Mirror', catalogId: 'mirror', category: 'Decor', width: 70, depth: 4, height: 160, color: '#eab308', priceEur: 159, link: mdmUrl('LOUISON espejo arco'), material: 'Glass' },
  { sku: 'MDM-199301', brand: 'maisons_du_monde', series: 'FICUS', name: 'Artificial Ficus in Ceramic Pot', catalogId: 'floor_plant', category: 'Decor', width: 50, depth: 50, height: 135, color: '#16a34a', priceEur: 79, link: mdmUrl('ficus maceta ceramica'), material: 'Plastic' },

  // === Sklum (6 products) ===
  { sku: 'SK-104281', brand: 'sklum', series: 'BRICH SCAND', name: 'BRICH SCAND Nordic Chair', catalogId: 'dining_chair', category: 'Dining', width: 46, depth: 52, height: 82, color: '#f8fafc', priceEur: 44.95, link: sklumUrl('BRICH SCAND silla'), material: 'Plastic' },
  { sku: 'SK-119820', brand: 'sklum', series: 'TUPAI', name: 'TUPAI Mango Wood Coffee Table', catalogId: 'coffee_table', category: 'Living Room', width: 110, depth: 60, height: 42, color: '#a16207', priceEur: 169.95, link: sklumUrl('TUPAI mesa centro'), material: 'Wood' },
  { sku: 'SK-108914', brand: 'sklum', series: 'UISH', name: 'UISH Minimal Floor Lamp', catalogId: 'floor_lamp', category: 'Lighting', width: 40, depth: 40, height: 160, color: '#1e293b', priceEur: 89.95, link: sklumUrl('UISH lampara pie'), material: 'Metal' },
  { sku: 'SK-122045', brand: 'sklum', series: 'ARHIZA', name: 'ARHIZA Outdoor Armchair', catalogId: 'patio_chair', category: 'Outdoor Furniture', width: 72, depth: 74, height: 78, color: '#78716c', priceEur: 199.95, link: sklumUrl('ARHIZA sillon jardin'), material: 'Metal' },
  { sku: 'SK-115502', brand: 'sklum', series: 'DEIRA', name: 'DEIRA Rattan Nightstand', catalogId: 'nightstand', category: 'Bedroom', width: 45, depth: 40, height: 55, color: '#d6b48c', priceEur: 79.95, link: sklumUrl('DEIRA mesita noche'), material: 'Wood' },
  { sku: 'SK-129910', brand: 'sklum', series: 'GAYA', name: 'GAYA Oak Sideboard', catalogId: 'storage', category: 'Living Room', width: 140, depth: 42, height: 78, color: '#b08968', priceEur: 369.95, link: sklumUrl('GAYA aparador'), material: 'Wood' },
];

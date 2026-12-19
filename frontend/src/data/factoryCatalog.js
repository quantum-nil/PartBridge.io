// Deterministic Factory Parts Catalog Engine
// Generates 118,800+ addressable industrial spare parts & sub-assemblies
// on demand with O(1) memory overhead — interleaved so EVERY page shows
// diverse hardware families (Nut, Bolt, Gear, Bearing, Chain, Shaft, Valve, Pump...).

export const CATALOG_CATEGORIES = [
  { id: 'all', name: 'All Disciplines', short: 'All' },
  { id: 'fasteners', name: 'Fasteners (Nuts & Bolts)', short: 'Nuts & Bolts' },
  { id: 'bearings', name: 'Bearings & Bushings', short: 'Bearings' },
  { id: 'gearboxes', name: 'Gears, Chains & Shafts', short: 'Gears & Chains' },
  { id: 'pumps', name: 'Pumps & Valves', short: 'Pumps & Valves' },
  { id: 'motors', name: 'Motors & VFD Drives', short: 'Motors' },
  { id: 'hydraulics', name: 'Hydraulics & Pneumatics', short: 'Hydraulics' },
  { id: 'seals', name: 'Seals & Gaskets', short: 'Seals' },
  { id: 'conveyors', name: 'Conveyors & Handling', short: 'Conveyors' },
  { id: 'robotics', name: 'CNC & Robotics', short: 'Robotics' },
  { id: 'electrical', name: 'Electrical & Switchgear', short: 'Electrical' },
  { id: 'compressors', name: 'Compressors & HVAC', short: 'Compressors' },
];

export const CATALOG_STANDARDS = ['All', 'ISO', 'DIN', 'NEMA', 'ANSI', 'JIS'];

const SUPPLIERS = [
  { name: 'Mahalaxmi Bearings, Hingna', distance: '3.1 km' },
  { name: 'Vidarbha Castings, Butibori', distance: '4.2 km' },
  { name: 'Deccan Precision Works, Hingna', distance: '6.8 km' },
  { name: 'Nagpur Industrial Seals, MIDC', distance: '2.9 km' },
  { name: 'Kaveri Forge & Mach., Butibori', distance: '5.4 km' },
  { name: 'Central Electromech, MIDC', distance: '3.7 km' },
  { name: 'Sahyadri Hydraulics, Kalmeshwar', distance: '8.2 km' },
  { name: 'Apex Automation Controls, MIDC', distance: '4.6 km' },
];

const MATERIALS = [
  'Chrome Steel 100Cr6',
  'Stainless Steel 316L',
  'Alloy Steel 42CrMo4',
  'High-Tensile 8.8 Steel',
  'Cast Iron EN-GJL-250',
  'Ductile Iron SG500',
  'Die-Cast Aluminum ADC12',
  'Viton FKM / SS Garter',
  'SiC / Carbon-Graphite',
  '20MnCr5 Case-Hardened',
  'Bronze CuSn12',
  'PTFE Virgin Grade',
];

const SIZES = [
  { code: 'M08', label: '8 mm', bore: 8, od: 22, w: 7, rating: '0.55 kW' },
  { code: 'M10', label: '10 mm', bore: 10, od: 26, w: 8, rating: '0.75 kW' },
  { code: 'M12', label: '12 mm', bore: 12, od: 32, w: 10, rating: '1.1 kW' },
  { code: 'M16', label: '16 mm', bore: 16, od: 35, w: 11, rating: '1.5 kW' },
  { code: '020', label: '20 mm', bore: 20, od: 47, w: 14, rating: '2.2 kW' },
  { code: '025', label: '25 mm', bore: 25, od: 52, w: 15, rating: '3.0 kW' },
  { code: '030', label: '30 mm', bore: 30, od: 62, w: 16, rating: '4.0 kW' },
  { code: '035', label: '35 mm', bore: 35, od: 72, w: 17, rating: '5.5 kW' },
  { code: '040', label: '40 mm', bore: 40, od: 80, w: 18, rating: '7.5 kW' },
  { code: '045', label: '45 mm', bore: 45, od: 85, w: 19, rating: '11 kW' },
  { code: '050', label: '50 mm', bore: 50, od: 90, w: 20, rating: '15 kW' },
  { code: '060', label: '60 mm', bore: 60, od: 110, w: 22, rating: '18.5 kW' },
  { code: '065', label: '65 mm', bore: 65, od: 120, w: 23, rating: '22 kW' },
  { code: '075', label: '75 mm', bore: 75, od: 130, w: 25, rating: '30 kW' },
  { code: '080', label: '80 mm', bore: 80, od: 140, w: 26, rating: '37 kW' },
  { code: '090', label: '90 mm', bore: 90, od: 160, w: 30, rating: '45 kW' },
  { code: '100', label: '100 mm', bore: 100, od: 180, w: 34, rating: '55 kW' },
  { code: '110', label: '110 mm', bore: 110, od: 200, w: 38, rating: '75 kW' },
  { code: '125', label: '125 mm', bore: 125, od: 230, w: 40, rating: '90 kW' },
  { code: '140', label: '140 mm', bore: 140, od: 250, w: 42, rating: '110 kW' },
  { code: '160', label: '160 mm', bore: 160, od: 290, w: 48, rating: '132 kW' },
  { code: '180', label: '180 mm', bore: 180, od: 320, w: 52, rating: '160 kW' },
  { code: '200', label: '200 mm', bore: 200, od: 360, w: 58, rating: '200 kW' },
  { code: '240', label: '240 mm', bore: 240, od: 440, w: 72, rating: '250 kW' },
];

const SERIES_TAGS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'K', 'M', 'P', 'R', 'S', 'T', 'X'];
const SEAL_VARIANTS = ['2RS', '2Z', 'C3', 'V', 'HD', 'HT', 'EP', 'XR', 'PRO', 'L', 'M', 'H', 'IP65', 'EX', 'SS', 'TI', 'CR', 'F'];

// 66 Distinct Factory Assembly Families — ordered so Page 1 immediately showcases
// completely different 3D hardware shapes: Bearing, Bolt, Gear, Nut, Chain, Shaft, Valve, Pump...
export const ASSEMBLY_FAMILIES = [
  // Row 1 — Instant diverse showcase!
  { id: 'hbolt', category: 'fasteners', name: 'Hex Flange Bolt 8.8', prefix: 'BLT-HX', heroShape: 'bolt', layers: ['bolt', 'ring', 'flange', 'nut'] },
  { id: 'hnut', category: 'fasteners', name: 'Heavy Hex Lock Nut', prefix: 'NUT-HX', heroShape: 'nut', layers: ['nut', 'ring', 'flange', 'nut'] },
  { id: 'dgb', category: 'bearings', name: 'Deep Groove Bearing 6205', prefix: '6200', heroShape: 'bearing', layers: ['flange', 'seal', 'bearing', 'ring', 'housing'] },
  { id: 'hgr', category: 'gearboxes', name: 'Helical Spur Gear Stage', prefix: 'GBX-HEL', heroShape: 'gear', layers: ['flange', 'bearing', 'gear', 'shaft', 'housing'] },
  { id: 'rchn', category: 'gearboxes', name: 'Duplex Roller Chain Drive', prefix: 'CHN-DPX', heroShape: 'chain', layers: ['chain', 'gear', 'bearing', 'shaft', 'housing'] },
  { id: 'shft', category: 'gearboxes', name: 'Stepped Drive Shaft', prefix: 'SHF-SPL', heroShape: 'shaft', layers: ['flange', 'bearing', 'shaft', 'seal', 'housing'] },
  { id: 'bvalve', category: 'pumps', name: 'Flanged Ball Valve', prefix: 'VLV-BL', heroShape: 'valve', layers: ['flange', 'valve', 'seal', 'nut', 'flange'] },
  { id: 'cpump', category: 'pumps', name: 'Centrifugal Impeller Pump', prefix: 'PMP-CF', heroShape: 'impeller', layers: ['flange', 'impeller', 'seal', 'bearing', 'housing'] },
  { id: 'msl', category: 'seals', name: 'Cartridge Mechanical Seal', prefix: 'SEL-CRT', heroShape: 'seal', layers: ['flange', 'seal', 'ring', 'bearing', 'housing'] },
  { id: 'ie3m', category: 'motors', name: 'IE3 Motor Drive End', prefix: 'MTR-IE3', heroShape: 'housing', layers: ['flange', 'impeller', 'bearing', 'shaft', 'housing'] },

  // Row 2 — More Fasteners, Bearings, Drives, Hydraulics
  { id: 'shcs', category: 'fasteners', name: 'Socket Head Cap Bolt', prefix: 'BLT-SK', heroShape: 'bolt', layers: ['bolt', 'ring', 'nut', 'flange'] },
  { id: 'wnut', category: 'fasteners', name: 'Nyloc Self-Locking Nut', prefix: 'NUT-NY', heroShape: 'nut', layers: ['nut', 'seal', 'ring', 'bolt'] },
  { id: 'stud', category: 'fasteners', name: 'B7 Threaded Flange Stud', prefix: 'STD-B7', heroShape: 'bolt', layers: ['nut', 'bolt', 'flange', 'nut'] },
  { id: 'cpln', category: 'fasteners', name: 'Slotted Castle Nut', prefix: 'NUT-CS', heroShape: 'nut', layers: ['nut', 'ring', 'shaft', 'bolt'] },
  { id: 'trb', category: 'bearings', name: 'Tapered Roller Bearing', prefix: '30200', heroShape: 'bearing', layers: ['flange', 'bearing', 'seal', 'bearing', 'housing'] },
  { id: 'srb', category: 'bearings', name: 'Spherical Pillow Block', prefix: '22200', heroShape: 'bearing', layers: ['flange', 'bolt', 'bearing', 'seal', 'housing'] },
  { id: 'pgr', category: 'gearboxes', name: 'Planetary Gear Reducer', prefix: 'GBX-PLN', heroShape: 'gear', layers: ['flange', 'gear', 'bearing', 'gear', 'housing'] },
  { id: 'spkt', category: 'conveyors', name: 'Chain Sprocket Hub', prefix: 'CNV-SPK', heroShape: 'chain', layers: ['chain', 'gear', 'shaft', 'bearing', 'housing'] },
  { id: 'spln', category: 'gearboxes', name: 'Splined Output Shaft', prefix: 'SHF-OUT', heroShape: 'shaft', layers: ['shaft', 'bearing', 'gear', 'seal', 'housing'] },
  { id: 'cvalve', category: 'pumps', name: 'Globe Control Valve', prefix: 'VLV-GL', heroShape: 'valve', layers: ['flange', 'valve', 'seal', 'bearing', 'flange'] },

  // Additional families across all 11 disciplines
  { id: 'acb', category: 'bearings', name: 'Angular Contact Spindle', prefix: '7200', heroShape: 'bearing', layers: ['flange', 'bearing', 'ring', 'bearing', 'seal', 'housing'] },
  { id: 'nrb', category: 'bearings', name: 'Needle Thrust Bearing', prefix: 'NK-80', heroShape: 'bearing', layers: ['flange', 'ring', 'bearing', 'ring', 'housing'] },
  { id: 'linb', category: 'bearings', name: 'Linear Ball Carriage', prefix: 'LMK-4', heroShape: 'shaft', layers: ['flange', 'seal', 'shaft', 'bearing', 'housing'] },
  { id: 'mpump', category: 'pumps', name: 'Multistage Feed Pump', prefix: 'PMP-MS', heroShape: 'impeller', layers: ['flange', 'impeller', 'impeller', 'seal', 'bearing', 'housing'] },
  { id: 'gpump', category: 'pumps', name: 'Gear Transfer Pump', prefix: 'PMP-GR', heroShape: 'gear', layers: ['flange', 'gear', 'seal', 'bearing', 'housing'] },
  { id: 'bfvalve', category: 'pumps', name: 'Butterfly Check Valve', prefix: 'VLV-BF', heroShape: 'valve', layers: ['flange', 'seal', 'valve', 'ring', 'flange'] },
  { id: 'servm', category: 'motors', name: 'AC Servo Brake Unit', prefix: 'MTR-SRV', heroShape: 'shaft', layers: ['flange', 'bearing', 'gear', 'shaft', 'housing'] },
  { id: 'vfdm', category: 'motors', name: 'VFD Cooling Fan Module', prefix: 'VFD-FAN', heroShape: 'impeller', layers: ['flange', 'impeller', 'bearing', 'ring', 'housing'] },
  { id: 'expm', category: 'motors', name: 'Flameproof Stator Core', prefix: 'MTR-FLP', heroShape: 'housing', layers: ['flange', 'gear', 'bearing', 'seal', 'housing'] },
  { id: 'bldc', category: 'motors', name: 'Brushless Torque Ring', prefix: 'MTR-BLD', heroShape: 'ring', layers: ['flange', 'gear', 'ring', 'bearing', 'housing'] },
  { id: 'slip', category: 'motors', name: 'Slip-Ring Collector', prefix: 'MTR-SLP', heroShape: 'ring', layers: ['flange', 'ring', 'shaft', 'ring', 'housing'] },
  { id: 'wgr', category: 'gearboxes', name: 'Worm Drive Reducer', prefix: 'GBX-WRM', heroShape: 'gear', layers: ['flange', 'seal', 'gear', 'bearing', 'housing'] },
  { id: 'bgr', category: 'gearboxes', name: 'Bevel Right-Angle Drive', prefix: 'GBX-BVL', heroShape: 'gear', layers: ['flange', 'gear', 'shaft', 'bearing', 'housing'] },
  { id: 'cpl', category: 'gearboxes', name: 'Jaw Shaft Coupling', prefix: 'CPL-JAW', heroShape: 'flange', layers: ['flange', 'ring', 'seal', 'flange', 'housing'] },
  { id: 'clt', category: 'gearboxes', name: 'Magnetic Disc Clutch', prefix: 'CLT-EMD', heroShape: 'ring', layers: ['flange', 'ring', 'gear', 'bearing', 'housing'] },
  { id: 'hcyl', category: 'hydraulics', name: 'Hydraulic Tie-Rod Cylinder', prefix: 'HYD-CYL', heroShape: 'shaft', layers: ['flange', 'seal', 'shaft', 'bearing', 'housing'] },
  { id: 'hpump', category: 'hydraulics', name: 'Axial Piston Pump', prefix: 'HYD-PMP', heroShape: 'impeller', layers: ['flange', 'impeller', 'bearing', 'seal', 'housing'] },
  { id: 'hvlv', category: 'hydraulics', name: 'Proportional Spool Valve', prefix: 'HYD-VLV', heroShape: 'valve', layers: ['flange', 'valve', 'seal', 'ring', 'housing'] },
  { id: 'pfrl', category: 'hydraulics', name: 'Pneumatic FRL Prep Unit', prefix: 'PNM-FRL', heroShape: 'valve', layers: ['flange', 'ring', 'seal', 'impeller', 'housing'] },
  { id: 'pcy', category: 'hydraulics', name: 'ISO Pneumatic Actuator', prefix: 'PNM-ACT', heroShape: 'shaft', layers: ['flange', 'seal', 'shaft', 'ring', 'housing'] },
  { id: 'hacc', category: 'hydraulics', name: 'Accumulator Valve Head', prefix: 'HYD-ACC', heroShape: 'flange', layers: ['flange', 'seal', 'nut', 'flange', 'housing'] },
  { id: 'ols', category: 'seals', name: 'Double-Lip Oil Seal', prefix: 'SEL-TC', heroShape: 'seal', layers: ['ring', 'seal', 'ring', 'flange'] },
  { id: 'gsk', category: 'seals', name: 'Spiral Wound Gasket', prefix: 'GSK-SW', heroShape: 'flange', layers: ['flange', 'ring', 'seal', 'flange'] },
  { id: 'exp', category: 'seals', name: 'PTFE Expansion Joint', prefix: 'JNT-PTF', heroShape: 'ring', layers: ['flange', 'seal', 'ring', 'seal', 'flange'] },
  { id: 'lab', category: 'seals', name: 'Labyrinth Bearing Isolator', prefix: 'SEL-LAB', heroShape: 'seal', layers: ['flange', 'ring', 'bearing', 'seal', 'housing'] },
  { id: 'ork', category: 'seals', name: 'High-Temp Viton O-Ring', prefix: 'ORK-FKM', heroShape: 'ring', layers: ['ring', 'seal', 'ring', 'seal'] },
  { id: 'idl', category: 'conveyors', name: 'Conveyor Idler Roller', prefix: 'CNV-IDL', heroShape: 'shaft', layers: ['flange', 'seal', 'shaft', 'bearing', 'housing'] },
  { id: 'drm', category: 'conveyors', name: 'Drive Pulley Drum', prefix: 'CNV-DRM', heroShape: 'chain', layers: ['flange', 'chain', 'bearing', 'seal', 'housing'] },
  { id: 'tkr', category: 'conveyors', name: 'Take-Up Bearing Frame', prefix: 'CNV-TKU', heroShape: 'bearing', layers: ['flange', 'bolt', 'bearing', 'ring', 'housing'] },
  { id: 'rbl', category: 'conveyors', name: 'Gravity Roller Cartridge', prefix: 'CNV-RLR', heroShape: 'shaft', layers: ['flange', 'bearing', 'shaft', 'bearing', 'housing'] },
  { id: 'brk', category: 'conveyors', name: 'Caliper Disc Brake', prefix: 'CNV-BRK', heroShape: 'flange', layers: ['flange', 'bolt', 'seal', 'gear', 'housing'] },
  { id: 'spnd', category: 'robotics', name: 'CNC Spindle Nose', prefix: 'CNC-SPD', heroShape: 'shaft', layers: ['flange', 'bearing', 'shaft', 'bearing', 'housing'] },
  { id: 'bscr', category: 'robotics', name: 'Ground Ball Screw Nut', prefix: 'CNC-BSC', heroShape: 'nut', layers: ['flange', 'nut', 'shaft', 'bearing', 'housing'] },
  { id: 'harm', category: 'robotics', name: 'Harmonic Robot Drive', prefix: 'ROB-HRM', heroShape: 'gear', layers: ['flange', 'gear', 'bearing', 'seal', 'housing'] },
  { id: 'grpr', category: 'robotics', name: 'Servo Parallel Gripper', prefix: 'ROB-GRP', heroShape: 'chain', layers: ['flange', 'chain', 'gear', 'ring', 'housing'] },
  { id: 'trrt', category: 'robotics', name: 'ATC Tool Changer Hub', prefix: 'CNC-ATC', heroShape: 'gear', layers: ['flange', 'gear', 'bearing', 'bolt', 'housing'] },
  { id: 'enc', category: 'robotics', name: 'Rotary Encoder Mount', prefix: 'ROB-ENC', heroShape: 'flange', layers: ['flange', 'ring', 'shaft', 'ring', 'housing'] },
  { id: 'cont', category: 'electrical', name: 'Vacuum Contactor Core', prefix: 'ELC-VCT', heroShape: 'housing', layers: ['flange', 'bolt', 'seal', 'ring', 'housing'] },
  { id: 'acb2', category: 'electrical', name: 'Circuit Breaker Chute', prefix: 'ELC-ACB', heroShape: 'housing', layers: ['flange', 'gear', 'ring', 'seal', 'housing'] },
  { id: 'busr', category: 'electrical', name: 'Busbar Insulator Clamp', prefix: 'ELC-BUS', heroShape: 'nut', layers: ['bolt', 'ring', 'nut', 'flange'] },
  { id: 'xfr', category: 'electrical', name: 'Current Transformer Ring', prefix: 'ELC-CT', heroShape: 'ring', layers: ['flange', 'ring', 'gear', 'ring', 'housing'] },
  { id: 'jbx', category: 'electrical', name: 'IP68 Cable Gland', prefix: 'ELC-GLD', heroShape: 'nut', layers: ['nut', 'seal', 'ring', 'seal', 'housing'] },
  { id: 'fanp', category: 'electrical', name: 'Panel Filter Blower', prefix: 'ELC-BLW', heroShape: 'impeller', layers: ['flange', 'impeller', 'bearing', 'ring', 'housing'] },
  { id: 'scrc', category: 'compressors', name: 'Rotary Screw Air-End', prefix: 'CMP-SCR', heroShape: 'shaft', layers: ['flange', 'shaft', 'bearing', 'seal', 'housing'] },
  { id: 'recc', category: 'compressors', name: 'Compressor Valve Plate', prefix: 'CMP-VLP', heroShape: 'valve', layers: ['flange', 'valve', 'seal', 'flange', 'housing'] },
  { id: 'centc', category: 'compressors', name: 'Turbo Blower Impeller', prefix: 'CMP-TRB', heroShape: 'impeller', layers: ['flange', 'impeller', 'seal', 'bearing', 'housing'] },
];

const STANDARDS = ['ISO', 'DIN', 'NEMA', 'ANSI', 'JIS'];
const FAMILY_COUNT = ASSEMBLY_FAMILIES.length; // 66
const SIZE_COUNT = SIZES.length; // 24
const STD_COUNT = STANDARDS.length; // 5
const SERIES_COUNT = SERIES_TAGS.length; // 15

export const TOTAL_PARTS = FAMILY_COUNT * SIZE_COUNT * STD_COUNT * SERIES_COUNT; // 118,800 SKUs

const LAYER_META = {
  bolt: { label: 'Hex Flange Bolt 8.8', cat: 'Fasteners', color: '#9EA8B3', accent: '#E8EEF5', weightF: 0.08 },
  nut: { label: 'Heavy Hex Lock Nut', cat: 'Fasteners', color: '#B4BCC6', accent: '#EEF3F8', weightF: 0.06 },
  chain: { label: 'Roller Chain Link Set', cat: 'Power Transmission', color: '#4B525A', accent: '#D8DEE6', weightF: 0.19 },
  shaft: { label: 'Stepped Spline Shaft', cat: 'Power Transmission', color: '#C2C9D2', accent: '#F5F8FC', weightF: 0.26 },
  valve: { label: 'Machined Valve Body', cat: 'Flow Control', color: '#C59A3D', accent: '#F6E2A2', weightF: 0.28 },
  flange: { label: 'Front Mounting Flange', cat: 'Flanges & Mounts', color: '#8C96A2', accent: '#DDE4EC', weightF: 0.24 },
  impeller: { label: 'Rotor Impeller Wheel', cat: 'Rotor Hydraulics', color: '#C87D3B', accent: '#F5CFA6', weightF: 0.18 },
  bearing: { label: 'Precision Ball Bearing', cat: 'Rolling Bearings', color: '#AEB7C2', accent: '#F4F7FA', weightF: 0.12 },
  gear: { label: 'Hardened Spur Gear', cat: 'Gears & Drives', color: '#5E6873', accent: '#CBD4DE', weightF: 0.22 },
  seal: { label: 'Primary Mechanical Seal', cat: 'Sealing System', color: '#2F343A', accent: '#C45A3B', weightF: 0.05 },
  ring: { label: 'Retaining Spacer Ring', cat: 'Hardware & Seals', color: '#394048', accent: '#B8C2CC', weightF: 0.04 },
  housing: { label: 'Rear Cast Housing', cat: 'Casing & Housing', color: '#2E526E', accent: '#B6C9DA', weightF: 0.31 },
};

function detHash(n) {
  let x = (n * 2654435761) >>> 0;
  x ^= x >>> 16;
  return x >>> 0;
}

// INTERLEAVED mapping: familyIdx cycles FASTEST so index 0, 1, 2, 3... are all different parts!
export function getPartByIndex(idx) {
  const safe = ((idx % TOTAL_PARTS) + TOTAL_PARTS) % TOTAL_PARTS;
  const familyIdx = safe % FAMILY_COUNT;
  const r1 = Math.floor(safe / FAMILY_COUNT);
  const sizeIdx = r1 % SIZE_COUNT;
  const r2 = Math.floor(r1 / SIZE_COUNT);
  const stdIdx = r2 % STD_COUNT;
  const seriesIdx = Math.floor(r2 / STD_COUNT) % SERIES_COUNT;

  const fam = ASSEMBLY_FAMILIES[familyIdx];
  const sz = SIZES[sizeIdx];
  const std = STANDARDS[stdIdx];
  const series = SERIES_TAGS[seriesIdx];
  const h = detHash(safe + 17);

  const variant = SEAL_VARIANTS[h % SEAL_VARIANTS.length];
  const material = MATERIALS[(h >>> 4) % MATERIALS.length];
  const supplier = SUPPLIERS[(h >>> 8) % SUPPLIERS.length];
  const stockQty = h % 11 === 0 ? 0 : (h % 48) + 1;
  const match = 84 + (h % 16);

  // Category-validated realistic engineering specs (no kW ratings or 3 kg M8 bolts!)
  const b = sz.bore;
  let weight = 0.25;
  let dims = `${sz.bore} × ${sz.od} × ${sz.w} mm`;
  let rating = sz.rating;
  let specLabel = 'Power Rating';

  if (fam.category === 'fasteners') {
    const lengthMm = Math.max(16, Math.round(b * 3.5));
    if (fam.heroShape === 'nut') {
      dims = `M${b} × ${Math.round(b * 0.8)} mm hex`;
      weight = Number(Math.max(0.004, (b ** 3) * 0.000018).toFixed(3));
      rating = `Class 8 · Proof ${Math.round(b * b * 0.65)} kN`;
      specLabel = 'Proof Load';
    } else {
      dims = `M${b} × ${lengthMm} mm`;
      weight = Number(Math.max(0.012, (b * b * lengthMm) * 0.0000085).toFixed(3));
      rating = `${Math.round(b * b * 0.38)} N·m · Grade 8.8`;
      specLabel = 'Torque Spec';
    }
  } else if (fam.category === 'bearings') {
    weight = Number(Math.max(0.02, ((sz.od ** 2 - sz.bore ** 2) * sz.w) * 0.0000042).toFixed(2));
    rating = `${(sz.bore * 0.56).toFixed(1)} kN dynamic (C)`;
    specLabel = 'Dynamic Load';
  } else if (fam.category === 'seals') {
    weight = Number(Math.max(0.01, (sz.od * sz.w) * 0.00012).toFixed(3));
    rating = `${10 + (b % 25)} bar · 200 °C`;
    specLabel = 'Pressure / Temp';
  } else if (fam.heroShape === 'valve') {
    dims = `DN${Math.max(15, b)} · PN${b >= 80 ? 40 : 16}`;
    weight = Number(Math.max(0.45, b * 0.085).toFixed(2));
    rating = `PN${b >= 80 ? 40 : 16} · ${b >= 80 ? 40 : 16} bar`;
    specLabel = 'Pressure Class';
  } else if (fam.heroShape === 'chain') {
    const pitch = b <= 16 ? 12.7 : b <= 40 ? 19.05 : 25.4;
    dims = `Pitch ${pitch} mm · Duplex`;
    weight = Number(Math.max(0.35, pitch * 0.095).toFixed(2));
    rating = `${Math.round(pitch * 2.8)} kN tensile`;
    specLabel = 'Tensile Load';
  } else if (fam.heroShape === 'shaft') {
    const lenMm = Math.max(120, Math.round(b * 6.5));
    dims = `Ø${b} × ${lenMm} mm`;
    weight = Number(Math.max(0.28, (b * b * lenMm) * 0.0000062).toFixed(2));
    rating = `${Math.round(b * b * 0.14)} N·m torque`;
    specLabel = 'Torque Rating';
  } else if (fam.category === 'gearboxes') {
    weight = Number(Math.max(0.4, (sz.od * sz.w) * 0.00085).toFixed(2));
    rating = `${Math.round(b * 8.5)} N·m output`;
    specLabel = 'Torque Rating';
  } else if (fam.category === 'hydraulics') {
    weight = Number(Math.max(0.6, b * 0.12).toFixed(2));
    rating = `250 bar max working`;
    specLabel = 'Working Pressure';
  } else if (fam.category === 'electrical') {
    weight = Number(Math.max(0.18, b * 0.045).toFixed(2));
    rating = `415 V AC · ${Math.min(630, Math.max(16, b * 4))} A`;
    specLabel = 'Electrical Rating';
  } else {
    weight = Number(Math.max(0.85, (sz.od * sz.w) * 0.0011).toFixed(2));
  }

  const mpn = `${fam.prefix}-${sz.code}-${std}-${series}${variant}`;
  const heroMeta = LAYER_META[fam.heroShape] || LAYER_META.bearing;

  return {
    id: `PB-${safe + 100000}`,
    index: safe,
    familyId: fam.id,
    familyName: fam.name,
    category: fam.category,
    heroShape: fam.heroShape,
    color: heroMeta.color,
    accent: heroMeta.accent,
    mpn,
    name: fam.name,
    fullName: `${fam.name} · ${sz.label}`,
    standard: std,
    series,
    sizeLabel: sz.label,
    dims,
    rating,
    specLabel,
    material,
    tolerance:
      fam.category === 'fasteners'
        ? `${std} 6g / 6H`
        : std === 'DIN'
        ? 'DIN 7 / ±0.03 mm'
        : std === 'ISO'
        ? 'ISO 492 P6'
        : `${std} Grade A`,
    weight: `${weight} kg`,
    weightNum: weight,
    stockQty,
    stock: stockQty > 0 ? `${stockQty} in stock` : 'Made to order',
    inStock: stockQty > 0,
    supplier: supplier.name,
    distance: supplier.distance,
    match,
    layers: fam.layers,
  };
}

// Fast interleaved filtered query across all 118,800 SKUs
export function queryCatalog({
  query = '',
  category = 'all',
  standard = 'All',
  inStockOnly = false,
  page = 1,
  pageSize = 10,
}) {
  const q = query.trim().toLowerCase();
  const stdIdxFilter = standard === 'All' ? -1 : STANDARDS.indexOf(standard);
  const matchingFamilies = [];
  for (let i = 0; i < FAMILY_COUNT; i++) {
    if (category === 'all' || ASSEMBLY_FAMILIES[i].category === category) {
      matchingFamilies.push(i);
    }
  }

  // O(pageSize) interleaved slice when browsing without free-text query
  if (!q && !inStockOnly) {
    const stdMult = stdIdxFilter === -1 ? STD_COUNT : 1;
    const famLen = matchingFamilies.length || 1;
    const total = famLen * SIZE_COUNT * stdMult * SERIES_COUNT;
    const start = Math.max(0, (page - 1) * pageSize);
    const items = [];
    for (let k = start; k < Math.min(total, start + pageSize); k++) {
      const famPos = k % famLen;
      const r1 = Math.floor(k / famLen);
      const szIdx = r1 % SIZE_COUNT;
      const r2 = Math.floor(r1 / SIZE_COUNT);
      const stIdx = stdIdxFilter === -1 ? r2 % STD_COUNT : stdIdxFilter;
      const sIdx = stdIdxFilter === -1 ? Math.floor(r2 / STD_COUNT) : r2;
      const fIdx = matchingFamilies[famPos];
      const globalIdx = ((sIdx * STD_COUNT + stIdx) * SIZE_COUNT + szIdx) * FAMILY_COUNT + fIdx;
      items.push(getPartByIndex(globalIdx));
    }
    return { items, total, page, pageSize };
  }

  const matchedFams = matchingFamilies.filter((fi) => {
    if (!q) return true;
    const f = ASSEMBLY_FAMILIES[fi];
    return (
      f.name.toLowerCase().includes(q) ||
      f.prefix.toLowerCase().includes(q) ||
      f.category.toLowerCase().includes(q) ||
      f.heroShape.toLowerCase().includes(q)
    );
  });

  const famsToScan = matchedFams.length > 0 ? matchedFams : matchingFamilies;
  const stdList = stdIdxFilter === -1 ? [0, 1, 2, 3, 4] : [stdIdxFilter];
  const isPureFamilyMatch = !q || matchedFams.length > 0;
  const start = Math.max(0, (page - 1) * pageSize);
  const items = [];
  let count = 0;

  // Iterate size/standard/series outside family so results stay diverse!
  for (let sIdx = 0; sIdx < SERIES_COUNT; sIdx++) {
    for (let sp = 0; sp < stdList.length; sp++) {
      const stIdx = stdList[sp];
      for (let szIdx = 0; szIdx < SIZE_COUNT; szIdx++) {
        for (let fp = 0; fp < famsToScan.length; fp++) {
          const fIdx = famsToScan[fp];
          const globalIdx = ((sIdx * STD_COUNT + stIdx) * SIZE_COUNT + szIdx) * FAMILY_COUNT + fIdx;
          const p = getPartByIndex(globalIdx);
          if (inStockOnly && !p.inStock) continue;
          if (!isPureFamilyMatch) {
            const hay = `${p.mpn} ${p.fullName} ${p.material} ${p.standard} ${p.dims} ${p.supplier} ${p.heroShape}`.toLowerCase();
            if (!hay.includes(q)) continue;
          }
          if (count >= start && items.length < pageSize) {
            items.push(p);
          }
          count++;
        }
      }
    }
  }

  return { items, total: count, page, pageSize };
}

export function buildAssemblyForPart(part) {
  const n = part.layers.length;
  const mid = (n - 1) / 2;

  return {
    id: part.id,
    name: part.fullName || part.name,
    code: part.mpn,
    subtitle: `${part.standard} · ${part.dims} · ${part.rating}`,
    defaultExplode: 74,
    parts: part.layers.map((shape, i) => {
      const meta = LAYER_META[shape] || LAYER_META.ring;
      const partNum = String(i + 1).padStart(2, '0');
      const subMatch = Math.max(82, Math.min(99, part.match - (i % 4)));
      const subQty = part.inStock ? Math.max(1, part.stockQty - i * 2) : 0;
      return {
        id: `${part.id}-l${i}`,
        num: partNum,
        name: shape === part.heroShape ? part.familyName : meta.label,
        mpn: `${part.mpn}-P${partNum}`,
        category: meta.cat,
        material: shape === part.heroShape ? part.material : MATERIALS[(part.index + i * 3) % MATERIALS.length],
        dims: part.dims,
        tolerance: part.tolerance,
        weight: `${Math.max(0.04, Number((part.weightNum * meta.weightF).toFixed(2)))} kg`,
        stock: subQty > 0 ? `${subQty} in stock` : 'Made to order',
        supplier: part.supplier,
        distance: part.distance,
        match: subMatch,
        status: 'Verified',
        color: meta.color,
        accent: meta.accent,
        shape,
        zBase: (mid - i) * 1.0,
      };
    }),
  };
}

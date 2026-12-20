import { api } from './api.js';
// Vision results and nearby seller matching.
// Image analysis and marking extraction use the Gemini vision endpoint.

import { PART_LABELS } from './visionLabels.js';
export { PART_LABELS };

// Plant locations buyers can select (P1 #15)
export const PLANT_LOCATIONS = [
  { id: 'hingna', label: 'Hingna MIDC Zone, Nagpur', cluster: 'MIDC Hingna', lat: 21.1162, lng: 78.9963 },
  { id: 'butibori', label: 'Butibori MIDC, Nagpur', cluster: 'MIDC Butibori', lat: 20.9288, lng: 78.9834 },
  { id: 'pune', label: 'Chakan MIDC, Pune', cluster: 'Pune Chakan MIDC', lat: 18.7606, lng: 73.8636 },
  { id: 'mumbai', label: 'Thane Industrial Estate, Mumbai', cluster: 'Mumbai Thane Estate', lat: 19.2183, lng: 72.9781 },
  { id: 'chennai', label: 'Sriperumbudur, Chennai', cluster: 'Chennai Sriperumbudur', lat: 12.9675, lng: 79.9419 },
  { id: 'ahmedabad', label: 'Sanand GIDC, Ahmedabad', cluster: 'Ahmedabad Sanand GIDC', lat: 22.9922, lng: 72.3812 },
  { id: 'bengaluru', label: 'Peenya Industrial Area, Bengaluru', cluster: 'Bengaluru Peenya', lat: 13.0285, lng: 77.5197 },
  { id: 'manesar', label: 'IMT Manesar, Delhi NCR', cluster: 'Delhi NCR Manesar', lat: 28.3596, lng: 76.9355 },
];

// Buyer's default plant location
export const DEFAULT_BUYER_LOCATION = PLANT_LOCATIONS[0];

// Verified nearby seller businesses (Nagpur MIDC cluster)
export const NEARBY_SELLERS = [
  {
    id: 'sel-1',
    name: 'Mahalaxmi Bearings & Spares',
    area: 'Hingna MIDC, Plot B-14',
    lat: 21.1142,
    lng: 79.0041,
    verified: true,
    responseScore: 0.96,
    phone: '+91 7104 234 810',
    specialties: ['bearing', 'seal', 'bolt', 'nut', 'shaft'],
    priceTier: '₹420 – ₹1,850',
    dispatch: '45 min',
  },
  {
    id: 'sel-2',
    name: 'Nagpur Industrial Seals Co.',
    area: 'MIDC Phase 2, Shed 9',
    lat: 21.1195,
    lng: 78.9912,
    verified: true,
    responseScore: 0.92,
    phone: '+91 7104 239 102',
    specialties: ['seal', 'valve', 'flange', 'impeller', 'nut'],
    priceTier: '₹380 – ₹2,400',
    dispatch: '60 min',
  },
  {
    id: 'sel-3',
    name: 'Deccan Precision Works',
    area: 'Hingna Road, Sector 4',
    lat: 21.1238,
    lng: 79.0185,
    verified: true,
    responseScore: 0.91,
    phone: '+91 7104 241 554',
    specialties: ['gear', 'shaft', 'chain', 'impeller', 'housing'],
    priceTier: '₹890 – ₹6,500',
    dispatch: '90 min',
  },
  {
    id: 'sel-4',
    name: 'Central Electromech Hub',
    area: 'Wadi MIDC, Gate 3',
    lat: 21.1489,
    lng: 79.0014,
    verified: true,
    responseScore: 0.89,
    phone: '+91 712 255 9910',
    specialties: ['housing', 'bearing', 'shaft', 'bolt', 'chain'],
    priceTier: '₹1,200 – ₹14,800',
    dispatch: '2 hrs',
  },
  {
    id: 'sel-5',
    name: 'Vidarbha Castings & Valves',
    area: 'Butibori MIDC, Plot D-22',
    lat: 20.9562,
    lng: 78.9721,
    verified: true,
    responseScore: 0.87,
    phone: '+91 7104 265 440',
    specialties: ['valve', 'flange', 'impeller', 'housing', 'gear'],
    priceTier: '₹950 – ₹11,200',
    dispatch: '2.5 hrs',
  },
  {
    id: 'sel-6',
    name: 'Kaveri Fasteners & Forgings',
    area: 'Butibori Industrial Area',
    lat: 20.9688,
    lng: 78.9894,
    verified: true,
    responseScore: 0.94,
    phone: '+91 7104 262 715',
    specialties: ['bolt', 'nut', 'flange', 'shaft', 'chain'],
    priceTier: '₹120 – ₹1,450',
    dispatch: '75 min',
  },
  {
    id: 'sel-7',
    name: 'Sahyadri Hydraulics & Drives',
    area: 'Kalmeshwar MIDC, Unit 7',
    lat: 21.2314,
    lng: 78.9225,
    verified: false,
    responseScore: 0.81,
    phone: '+91 7118 271 009',
    specialties: ['valve', 'seal', 'gear', 'chain', 'bolt'],
    priceTier: '₹650 – ₹5,200',
    dispatch: '3 hrs',
  },
];

// Haversine distance in kilometers
export function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(1));
}

// Extract stamped MPN / thread / size codes from OCR text
export function extractCodesFromText(text = '') {
  const clean = text.toUpperCase();
  const patterns = [
    /\b\d{4,5}(?:-\d?[A-Z]{1,3})?\b/g, // 6205-2RS, 30206, 6206
    /\bM\d{1,2}(?:X\d{1,3})?\b/g,      // M8, M12, M16x60
    /\bDN\d{2,3}\b/g,                  // DN50, DN125
    /\b(?:PN\d{2}|8\.8|10\.9|12\.9|316L|304|IP65|IE3)\b/g,
  ];
  const found = new Set();
  for (const re of patterns) {
    const matches = clean.match(re);
    if (matches) matches.forEach((m) => found.add(m));
  }
  return Array.from(found).slice(0, 6);
}

export async function runOCR(imageUrl, onProgress, scan = api.visionScan) {
  onProgress?.({ stage: 'ocr', pct: 60, text: 'Reading markings with Gemini...' });
  const result = await tryBackendGeminiScan(imageUrl, scan);
  const rawText = result?.raw_text || '';
  return { rawText, codes: result?.ocr_codes || extractCodesFromText(rawText) };
}

async function tryBackendGeminiScan(imageUrl, scan, onProgress) {
  try {
    const blob = await (await fetch(imageUrl)).blob();
    const base64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    const data = await scan({ image_base64: base64, mime_type: blob.type || 'image/jpeg' }, onProgress);
    return data || null;
  } catch (err) {
    const msg = String(err?.message || '').toLowerCase();
    let error = 'The scanner could not reach the backend. Use quick-pick parts below or retry.';
    if (msg.includes('timeout') || msg.includes('abort')) {
      error = 'Vision scan timed out. Please retry or select parts manually below.';
    } else if (msg.includes('429') || msg.includes('quota') || msg.includes('rate')) {
      error = 'Gemini quota/rate limit reached. Wait a moment or add parts manually below.';
    } else if (msg.includes('503') || msg.includes('unavailable') || msg.includes('model')) {
      error = 'Gemini Vision model is temporarily unavailable. Use quick-pick parts below.';
    }
    return { configured: false, error };
  }
}

export async function analyzePartImage({ imageUrl, onProgress, scan = api.visionScan }) {
  onProgress?.({ stage: 'classify', pct: 20, text: 'Analyzing photo...' });
  const result = await tryBackendGeminiScan(imageUrl, scan, onProgress);
  if (!result?.configured) {
    return { engine: 'Unavailable', fallbackReason: result?.error || 'Gemini Vision is unavailable.', ocrCodes: [], detectedParts: [] };
  }
  const detectedParts = (result.parts || []).map((part, index) => {
    const key = String(part.label_id || part.name || '').toLowerCase();
    const label = PART_LABELS.find((item) => key.includes(item.id) || item.name.toLowerCase().includes(key)) || PART_LABELS[0];
    const rawConf = Number(part.confidence);
    const normalizedConf = Number.isFinite(rawConf)
      ? Math.max(0, Math.min(100, Math.round(rawConf > 0 && rawConf <= 1 ? rawConf * 100 : rawConf)))
      : 0;
    const rawQty = Number(part.qty);
    return {
      id: label.id + '-' + index, labelId: label.id, name: part.name || label.name,
      mpn: part.mpn || '', category: label.category, shape: label.shape, color: label.color,
      accent: label.accent, material: part.material || '', confidence: normalizedConf,
      qty: Number.isFinite(rawQty) ? Math.max(1, Math.round(rawQty)) : 1, checked: true,
    };
  });
  onProgress?.({ stage: 'done', pct: 100, text: 'Analysis complete' });
  return {
    engine: result.model || 'Gemini Vision',
    fallbackReason: result.warning || null,
    ocrCodes: result.ocr_codes || [], ocrText: result.raw_text || '', detectedParts,
  };
}

function estimateEtaFromDistance(km) {
  if (km <= 8) return 'Est. 1–2 hrs (unconfirmed until quoted)';
  if (km <= 25) return 'Est. 2–4 hrs (unconfirmed until quoted)';
  if (km <= 80) return 'Est. 4–8 hrs (unconfirmed until quoted)';
  return 'Est. 1–3 days freight (unconfirmed until quoted)';
}

function listingMatchesPart(inv, part) {
  const hay = `${inv.title || ''} ${inv.canonical_name || ''} ${inv.mpn || ''} ${inv.category || ''} ${inv.description || ''}`.toLowerCase();
  const labelKey = String(part.labelId || '').toLowerCase();
  const partName = String(part.name || '').toLowerCase();
  const mpn = String(part.mpn || '').trim().toLowerCase();
  if (mpn.length >= 3 && hay.includes(mpn)) return true;
  if (labelKey && hay.includes(labelKey)) return true;
  const tokens = partName.split(/\s+/).filter((t) => t.length >= 4);
  return tokens.some((t) => hay.includes(t));
}

// Primary API (P0 #02, #03, P1 #16):
// Returns { inventoryMatches, specialtySuggestions } with inventory evidence strictly separated.
export function matchSellersDetailed({
  parts = [],
  backendInventory = [],
  maxRadiusKm = 30,
  buyerLoc = DEFAULT_BUYER_LOCATION,
}) {
  const activeParts = parts.filter((p) => p.checked !== false);
  if (activeParts.length === 0) {
    return { inventoryMatches: [], specialtySuggestions: [] };
  }

  // 1. Group actual inventory-backed suppliers from backendInventory
  const groups = new Map();
  for (const inv of backendInventory || []) {
    const qty = Number(inv.quantity || 0);
    if (qty <= 0 || inv.status === 'sold_out') continue;
    const hits = activeParts.filter((p) => listingMatchesPart(inv, p));
    if (hits.length === 0) continue;

    const orgId = inv.supplier_org_id || inv.supplier_name || 'unknown-supplier';
    if (!groups.has(orgId)) {
      const lat = Number(inv.lat ?? buyerLoc.lat);
      const lng = Number(inv.lon ?? inv.lng ?? buyerLoc.lng);
      const distanceKm = haversineKm(buyerLoc.lat, buyerLoc.lng, lat, lng);
      groups.set(orgId, {
        id: orgId,
        supplierOrgId: inv.supplier_org_id || null,
        name: inv.supplier_name || 'Verified Supplier',
        area: inv.cluster || 'Industrial Cluster',
        lat,
        lng,
        distanceKm,
        distanceLabel: `${distanceKm} km straight-line`,
        dispatch: estimateEtaFromDistance(distanceKm),
        verified: (inv.verification_status || '') === 'verified',
        verificationStatus: inv.verification_status || 'pending',
        responseScore: Number(inv.response_reliability ?? 0.85),
        evidenceType: 'inventory_backed',
        matchedListings: [],
        matchedPartIds: new Set(),
        matchedItemsMap: new Map(),
      });
    }
    const g = groups.get(orgId);
    g.matchedListings.push({
      listing_id: inv.id,
      mpn: inv.mpn,
      canonical_name: inv.canonical_name || inv.title,
      quantity: qty,
      unit_price: inv.unit_price,
      currency: inv.currency || 'INR',
      condition: inv.condition || 'new_oem',
      freshness_status: inv.freshness_status || 'recent',
    });
    for (const p of hits) {
      g.matchedPartIds.add(p.id);
      g.matchedItemsMap.set(p.id, p);
    }
  }

  const inventoryMatches = Array.from(groups.values())
    .filter((s) => s.distanceKm <= maxRadiusKm)
    .map((s) => {
      const matchedItems = Array.from(s.matchedItemsMap.values());
      const prices = s.matchedListings.map((l) => Number(l.unit_price || 0)).filter((n) => n > 0);
      const priceTier =
        prices.length > 0
          ? prices.length === 1
            ? `₹${Math.round(prices[0]).toLocaleString()}`
            : `₹${Math.round(Math.min(...prices)).toLocaleString()} – ₹${Math.round(Math.max(...prices)).toLocaleString()}`
          : 'Quote on enquiry';
      const attrMatch = matchedItems.length / activeParts.length;
      const stockConf = s.matchedListings.some((l) => l.freshness_status === 'fresh' || l.freshness_status === 'recent') ? 0.94 : 0.65;
      const verScore = s.verified ? 1.0 : 0.5;
      const proxScore = Math.max(0.1, 1 - s.distanceKm / Math.max(25, maxRadiusKm));
      const rankScore = Math.round(
        (0.4 * attrMatch + 0.2 * stockConf + 0.15 * verScore + 0.15 * proxScore + 0.1 * s.responseScore) * 100
      );
      return {
        ...s,
        matchedItems,
        priceTier,
        coverage: `${matchedItems.length}/${activeParts.length}`,
        primaryListingId: s.matchedListings[0]?.listing_id || null,
        rankScore,
      };
    })
    .sort((a, b) => b.rankScore - a.rankScore || a.distanceKm - b.distanceKm);

  const inventoryNames = new Set(inventoryMatches.map((s) => s.name.toLowerCase()));

  // 2. Specialty-only directory suggestions (NO confirmed matching inventory!)
  const specialtySuggestions = NEARBY_SELLERS.map((seller) => {
    if (inventoryNames.has(seller.name.toLowerCase())) return null;
    const distanceKm = haversineKm(buyerLoc.lat, buyerLoc.lng, seller.lat, seller.lng);
    if (distanceKm > maxRadiusKm) return null;
    const matchedItems = activeParts.filter((p) => seller.specialties.includes(p.labelId));
    if (matchedItems.length === 0) return null;
    return {
      ...seller,
      distanceKm,
      distanceLabel: `${distanceKm} km straight-line`,
      dispatch: estimateEtaFromDistance(distanceKm),
      evidenceType: 'specialty_only',
      matchedItems,
      matchedListings: [],
      coverage: `${matchedItems.length}/${activeParts.length}`,
      rankScore: null,
    };
  })
    .filter(Boolean)
    .sort((a, b) => a.distanceKm - b.distanceKm);

  return { inventoryMatches, specialtySuggestions };
}

export function matchSellersForParts(args) {
  return matchSellersDetailed(args).inventoryMatches;
}

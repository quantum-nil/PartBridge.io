import { api } from './api.js';
// Vision results and nearby seller matching.
// Image analysis and marking extraction use the Gemini vision endpoint.

import { PART_LABELS } from './visionLabels.js';
export { PART_LABELS };

// Buyer's default Nagpur MIDC Industrial Hub coordinates
export const DEFAULT_BUYER_LOCATION = {
  label: 'Hingna MIDC Zone, Nagpur',
  lat: 21.1066,
  lng: 78.9935,
};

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
  } catch {
    return { configured: false, error: 'The scanner could not reach the backend. Check the app connection.' };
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
    return {
      id: label.id + '-' + index, labelId: label.id, name: part.name || label.name,
      mpn: part.mpn || '', category: label.category, shape: label.shape, color: label.color,
      accent: label.accent, material: part.material || '', confidence: Number(part.confidence || 0),
      qty: Math.max(1, Number(part.qty || 1)), checked: true,
    };
  });
  onProgress?.({ stage: 'done', pct: 100, text: 'Analysis complete' });
  return {
    engine: result.model || 'Gemini Vision',
    fallbackReason: result.warning || null,
    ocrCodes: result.ocr_codes || [], ocrText: result.raw_text || '', detectedParts,
  };
}

export function matchSellersForParts({
  parts = [],
  backendInventory = [],
  maxRadiusKm = 30,
  buyerLoc = DEFAULT_BUYER_LOCATION,
}) {
  const activeParts = parts.filter((p) => p.checked !== false);
  if (activeParts.length === 0) return [];

  const sellerResults = NEARBY_SELLERS.map((seller) => {
    const distanceKm = haversineKm(buyerLoc.lat, buyerLoc.lng, seller.lat, seller.lng);
    if (distanceKm > maxRadiusKm) return null;

    // Check which detected parts this seller supplies
    const matchedItems = activeParts.filter((p) => {
      const hasSpecialty = seller.specialties.includes(p.labelId);
      const hasBackendHit = backendInventory.some((inv) => {
        const sellerName = String(inv.supplier_name || '').toLowerCase();
        if (sellerName !== seller.name.toLowerCase()) return false;
        const hay = `${inv.title || ''} ${inv.canonical_name || ''} ${inv.mpn || ''} ${inv.category || ''}`.toLowerCase();
        const mpn = String(p.mpn || '').trim().toLowerCase();
        return hay.includes(p.labelId) || (mpn.length > 0 && hay.includes(mpn));
      });
      return hasSpecialty || hasBackendHit;
    });

    if (matchedItems.length === 0) return null;

    // PartBridge Exact 5-Factor Ranking Formula:
    // 0.40 * attribute_match + 0.20 * stock_confidence + 0.15 * supplier_verification + 0.15 * proximity + 0.10 * response_reliability
    const attributeMatch = matchedItems.length / activeParts.length;
    const stockConfidence = seller.verified ? 0.92 : 0.72;
    const verificationScore = seller.verified ? 1.0 : 0.45;
    const proximityScore = Math.max(0.15, 1 - distanceKm / Math.max(25, maxRadiusKm));
    const responseScore = seller.responseScore;

    const rankScore = Math.round(
      (0.4 * attributeMatch +
        0.2 * stockConfidence +
        0.15 * verificationScore +
        0.15 * proximityScore +
        0.1 * responseScore) *
        100
    );

    return {
      ...seller,
      distanceKm,
      matchedItems,
      coverage: `${matchedItems.length}/${activeParts.length}`,
      rankScore,
    };
  }).filter(Boolean);

  return sellerResults.sort((a, b) => b.rankScore - a.rankScore || a.distanceKm - b.distanceKm);
}

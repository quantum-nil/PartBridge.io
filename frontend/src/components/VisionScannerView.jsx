import React, { useMemo, useRef, useState } from 'react';
import { useWorkspace } from '../lib/WorkspaceContext';
import {
  Camera, Upload, Sparkles, MapPin, ShieldCheck, CheckCircle2,
  Loader2, Plus, Minus, Trash2, Phone, Clock, Send, ScanLine,
  AlertCircle, Cpu, Box, RefreshCw
} from 'lucide-react';
import {
  PART_LABELS,
  PLANT_LOCATIONS,
  DEFAULT_BUYER_LOCATION,
  analyzePartImage,
  matchSellersDetailed,
} from '../lib/visionMatcher';
import { PartMini3D } from './PartsBreakdown3D';

const RADIUS_OPTIONS = [5, 15, 30, 50];

export default function VisionScannerView({
  inventory = [],
  onSendEnquiry,
  onInspect3D,
}) {
  const { api, demo } = useWorkspace();
  const fileInputRef = useRef(null);
  const [imageUrl, setImageUrl] = useState(null);
  const [fileName, setFileName] = useState('');
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState({ pct: 0, text: '' });
  const [engineInfo, setEngineInfo] = useState(null);
  const [ocrCodes, setOcrCodes] = useState([]);
  const [ocrText, setOcrText] = useState('');
  const [detectedParts, setDetectedParts] = useState([]);
  const [radiusKm, setRadiusKm] = useState(30);
  const [buyerLocId, setBuyerLocId] = useState(DEFAULT_BUYER_LOCATION.id);
  const [manualInput, setManualInput] = useState('');
  const [sentSellerIds, setSentSellerIds] = useState({});
  const [sendingSellerId, setSendingSellerId] = useState(null);
  const [rfqError, setRfqError] = useState('');
  const inFlightSellersRef = useRef(new Set());

  const buyerLoc = useMemo(
    () => PLANT_LOCATIONS.find((l) => l.id === buyerLocId) || DEFAULT_BUYER_LOCATION,
    [buyerLocId]
  );

  const { inventoryMatches, specialtySuggestions } = useMemo(
    () =>
      matchSellersDetailed({
        parts: detectedParts,
        backendInventory: inventory,
        maxRadiusKm: radiusKm,
        buyerLoc,
      }),
    [detectedParts, inventory, radiusKm, buyerLoc]
  );

  async function runScan(url, name, useLiveModel = false) {
    setImageUrl(url);
    setFileName(name);
    setScanning(true);
    setProgress({ pct: 15, text: 'Analyzing part image...' });
    setEngineInfo(null);

    try {
      const res = await analyzePartImage({
        imageUrl: url,
        scan: api.visionScan,
        fileName: name,
        useLiveModel,
        onProgress: setProgress,
      });
      setDetectedParts(res.detectedParts);
      setOcrCodes(res.ocrCodes || []);
      setOcrText(res.ocrText || '');
      setEngineInfo({
        engine: res.engine,
        fallbackReason: res.fallbackReason,
      });
    } finally {
      setScanning(false);
    }
  }

  function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    runScan(url, file.name, false);
    e.target.value = '';
  }

  function handleDrop(e) {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    runScan(url, file.name, false);
  }

  function handleQuickSample(labelObj) {
    setEngineInfo((prev) => prev || { engine: 'Manual Multi-Part List', fallbackReason: null });
    setDetectedParts((prev) => {
      const existing = prev.find((p) => p.labelId === labelObj.id);
      if (existing) {
        return prev.map((p) =>
          p.labelId === labelObj.id ? { ...p, qty: p.qty + 1, checked: true } : p
        );
      }
      return [
        ...prev,
        {
          id: `${labelObj.id}-${Date.now()}`,
          labelId: labelObj.id,
          name: labelObj.name,
          mpn: labelObj.mpnHint,
          category: labelObj.category,
          shape: labelObj.shape,
          color: labelObj.color,
          accent: labelObj.accent,
          material: labelObj.material,
          confidence: null,
          source: 'manual',
          qty: 1,
          checked: true,
        },
      ];
    });
  }

  function updatePart(id, patch) {
    setDetectedParts((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }

  function removePart(id) {
    setDetectedParts((prev) => prev.filter((p) => p.id !== id));
  }

  function addManualPart(e) {
    e.preventDefault();
    const q = manualInput.trim().toLowerCase();
    if (!q) return;
    const found =
      PART_LABELS.find((l) => l.name.toLowerCase().includes(q) || l.id.includes(q)) ||
      PART_LABELS[0];
    setDetectedParts((prev) => [
      ...prev,
      {
        id: `${found.id}-${Date.now()}`,
        labelId: found.id,
        name: found.name,
        mpn: found.mpnHint,
        category: found.category,
        shape: found.shape,
        color: found.color,
        accent: found.accent,
        material: found.material,
        confidence: null,
        source: 'manual',
        qty: 1,
        checked: true,
      },
    ]);
    setManualInput('');
  }

  async function handleRFQ(seller) {
    if (!onSendEnquiry || inFlightSellersRef.current.has(seller.id) || sentSellerIds[seller.id]) return;
    inFlightSellersRef.current.add(seller.id);
    setSendingSellerId(seller.id);
    setRfqError('');
    try {
      await onSendEnquiry(seller, seller.matchedItems, { buyerLoc });
      setSentSellerIds((prev) => ({ ...prev, [seller.id]: true }));
    } catch (err) {
      setRfqError(err?.message || `Failed to submit enquiry to ${seller.name}. Please try again.`);
    } finally {
      inFlightSellersRef.current.delete(seller.id);
      setSendingSellerId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Top Dedicated AI Vision Scanner Hero Strip */}
      <div className="luxury-dark-glass rounded-[28px] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[10px] font-bold uppercase tracking-[0.2em] text-[#D8CBB8]">
            <Cpu className="w-3 h-3 text-[#C7A27C]" />
            {demo ? 'Browser vision · Part suggestions + OCR' : 'Real Vision AI · Gemini Multi-Part'}
          </div>
          <h1 className="text-2xl sm:text-3xl font-light tracking-[-0.02em] text-[#F6F3EE]">
            Photo to <span className="font-bold text-[#D8CBB8]">Nearby Seller Match</span>
          </h1>
          <p className="text-xs text-[#B9AA96] max-w-2xl">
            Upload or capture an industrial spare part photo. Review suggested parts and visible markings, edit the list, and compare nearby seller matches.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label className="px-3 py-1.5 rounded-full bg-white/8 border border-white/12 text-[11px] text-[#E6D9C7] flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#C7A27C] shrink-0" />
            <span className="sr-only">Plant location</span>
            <select
              aria-label="Select plant location"
              value={buyerLocId}
              onChange={(e) => setBuyerLocId(e.target.value)}
              className="bg-transparent text-[#E6D9C7] text-[11px] focus:outline-none cursor-pointer"
            >
              {PLANT_LOCATIONS.map((loc) => (
                <option key={loc.id} value={loc.id} className="text-[#1D1B18] bg-[#F6F3EE]">
                  {loc.label}
                </option>
              ))}
            </select>
          </label>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="bg-[#F6F3EE] text-[#1D1B18] px-4 py-2 rounded-full text-xs font-bold flex items-center gap-2 hover:bg-[#D8CBB8] transition cursor-pointer shadow-lg"
          >
            <Camera className="w-4 h-4" />
            Scan Part Photo
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>
      </div>

      {/* Main Two-Column Scanner Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT: Upload Zone + Detected Parts List */}
        <div className="xl:col-span-5 space-y-4">
          {/* Dropzone Card */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            onClick={() => !scanning && fileInputRef.current?.click()}
            className="luxury-glass-strong rounded-[26px] p-5 border-2 border-dashed border-[#7D5A3B]/35 hover:border-[#7D5A3B] transition cursor-pointer text-center space-y-3"
          >
            {imageUrl ? (
              <div className="relative rounded-2xl overflow-hidden bg-[#1D1B18] max-h-[220px] flex items-center justify-center">
                <img
                  src={imageUrl}
                  alt="Uploaded industrial part"
                  className="max-h-[220px] w-full object-contain"
                />
                {scanning && (
                  <div className="absolute inset-0 bg-[#1D1B18]/75 backdrop-blur-sm flex flex-col items-center justify-center gap-2 p-4 text-[#F6F3EE]">
                    <ScanLine className="w-7 h-7 text-[#C7A27C] animate-pulse" />
                    <div className="text-xs font-bold">{progress.text}</div>
                    <div className="w-48 h-1.5 rounded-full bg-white/15 overflow-hidden">
                      <div
                        className="h-full bg-[#C7A27C] transition-all duration-300"
                        style={{ width: `${progress.pct}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="py-5 flex flex-col items-center gap-2.5">
                <span className="w-12 h-12 rounded-2xl bg-[#24211D] text-[#D8CBB8] flex items-center justify-center shadow-md">
                  <Upload className="w-5 h-5" />
                </span>
                <div className="text-sm font-bold text-[#1D1B18]">
                  Drop part photo here or click to upload
                </div>
                <div className="text-[11px] text-[#6E6254]">
                  {demo
                    ? 'Demo scans run in your browser. The first scan downloads vision and text models.'
                    : 'Supports JPG, PNG, WebP · Camera capture on mobile · Live scans use Gemini'}
                </div>
              </div>
            )}

            {engineInfo && !scanning && (
              <div className="flex flex-wrap items-center justify-center gap-2 text-[10.5px]">
                <span className="px-2.5 py-1 rounded-full bg-[#24211D] text-[#F6F3EE] font-bold flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-[#C7A27C]" />
                  {engineInfo.engine}
                </span>
                {ocrCodes.map((c) => (
                  <span
                    key={c}
                    className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 font-bold"
                  >
                    OCR: {c}
                  </span>
                ))}
                {engineInfo.fallbackReason && (
                  <div className="w-full text-[10.5px] text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 flex items-start gap-1.5 text-left">
                    <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    <span>{engineInfo.fallbackReason}</span>
                  </div>
                )}
              </div>
            )}
            {ocrText && !scanning && (
              <div className="text-left rounded-xl bg-white/80 border border-[#1D1B18]/10 px-3 py-2 text-[10.5px] text-[#4C443A]">
                <div className="font-bold uppercase tracking-wider text-[9px] text-[#7D5A3B] mb-0.5">
                  Extracted OCR Text (Review)
                </div>
                <div className="font-mono whitespace-pre-wrap break-words max-h-20 overflow-y-auto">{ocrText}</div>
              </div>
            )}
          </div>

          {/* One-Click Industrial Part Selector (All 11 hardware types) */}
          <div className="luxury-glass rounded-[22px] p-3.5 space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#6E6254] px-1">
              Quick-Pick Real Parts (Click to Add)
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-6 xl:grid-cols-4 gap-2">
              {PART_LABELS.map((lbl) => (
                <button
                  key={lbl.id}
                  onClick={() => handleQuickSample(lbl)}
                  className="group rounded-2xl bg-[#201C18] p-2 flex flex-col items-center gap-1 hover:scale-[1.03] transition cursor-pointer border border-white/10"
                >
                  <PartMini3D shape={lbl.shape} color={lbl.color} accent={lbl.accent} size={42} />
                  <span className="text-[9.5px] font-bold text-[#F6F3EE] capitalize">{lbl.id}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Editable Detected Parts List */}
          <div className="luxury-glass-strong rounded-[26px] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold uppercase tracking-[0.16em] text-[#1D1B18]">
                Detected Parts List ({detectedParts.filter((p) => p.checked !== false).length})
              </div>
              {detectedParts.length > 0 && (
                <button
                  onClick={() => setDetectedParts([])}
                  className="text-[10px] font-bold text-[#7D5A3B] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> Clear
                </button>
              )}
            </div>

            {detectedParts.length === 0 ? (
              <div className="p-4 rounded-2xl bg-white/55 text-center text-xs text-[#6E6254]">
                Upload a photo or tap a quick sample above to generate your parts list.
              </div>
            ) : (
              <div className="space-y-2">
                {detectedParts.map((part) => (
                  <div
                    key={part.id}
                    className={`p-3 rounded-2xl border flex items-center justify-between gap-2 transition ${
                      part.checked !== false
                        ? 'bg-white/90 border-[#7D5A3B]/30'
                        : 'bg-white/40 border-[#1D1B18]/8 opacity-65'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={part.checked !== false}
                        onChange={(e) => updatePart(part.id, { checked: e.target.checked })}
                        className="accent-[#7D5A3B] cursor-pointer"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-[#1D1B18] truncate">{part.name}</div>
                        <div className="text-[10px] text-[#6E6254] flex flex-wrap items-center gap-1.5 mt-0.5">
                          <input
                            type="text"
                            aria-label={`Edit MPN for ${part.name}`}
                            value={part.mpn || ''}
                            onChange={(e) => updatePart(part.id, { mpn: e.target.value })}
                            placeholder="MPN required"
                            className="w-24 bg-white/80 border border-[#1D1B18]/15 rounded px-1.5 py-0.5 text-[10px] font-bold text-[#7D5A3B] focus:outline-none focus:border-[#7D5A3B]"
                          />
                          {(!part.mpn || !part.mpn.trim()) && (
                            <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold text-[9px]">
                              Review specs
                            </span>
                          )}
                          {part.source === 'manual' ? (
                            <span className="px-1.5 py-0.5 rounded-full bg-[#24211D]/8 text-[#1D1B18] font-bold text-[9px]">
                              Manual
                            </span>
                          ) : (
                            <span title="Uncalibrated model score — verify part compatibility before ordering">
                              Est. score {part.confidence} (uncalibrated)
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => updatePart(part.id, { qty: Math.max(1, part.qty - 1) })}
                        aria-label={`Decrease quantity for ${part.name}`}
                        className="w-6 h-6 rounded-full bg-[#1D1B18]/8 flex items-center justify-center hover:bg-[#1D1B18]/15 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="text-xs font-bold w-5 text-center tabular-nums">{part.qty}</span>
                      <button
                        onClick={() => updatePart(part.id, { qty: part.qty + 1 })}
                        aria-label={`Increase quantity for ${part.name}`}
                        className="w-6 h-6 rounded-full bg-[#1D1B18]/8 flex items-center justify-center hover:bg-[#1D1B18]/15 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => onInspect3D?.(part)}
                        aria-label={`View ${part.name} in 3D`}
                        title="View in 3D"
                        className="w-6 h-6 rounded-full bg-[#24211D] text-[#D8CBB8] flex items-center justify-center hover:opacity-90 cursor-pointer ml-1"
                      >
                        <Box className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => removePart(part.id)}
                        aria-label={`Remove ${part.name}`}
                        title="Remove"
                        className="w-6 h-6 rounded-full text-rose-700 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Quick Add Manual Item */}
            <form onSubmit={addManualPart} className="flex gap-2 pt-1">
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="Add part manually (e.g. valve, bolt, chain)..."
                className="flex-1 bg-white/80 border border-[#1D1B18]/12 rounded-full px-3.5 py-2 text-xs text-[#1D1B18] focus:outline-none focus:border-[#7D5A3B]"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-full bg-[#24211D] text-[#F6F3EE] text-xs font-bold hover:opacity-90 cursor-pointer"
              >
                Add
              </button>
            </form>
          </div>
        </div>

        {/* RIGHT: Ranked Nearby Seller Businesses (Inventory-backed first, specialty-only separated) */}
        <div className="xl:col-span-7 luxury-glass-strong rounded-[26px] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#1D1B18]">
                Inventory-Backed Sellers ({inventoryMatches.length})
              </h2>
              <div className="text-[11px] text-[#6E6254]">
                Matched against live supplier stock · Straight-line distance shown separately from road ETA
              </div>
            </div>

            <div className="flex items-center gap-1 bg-white/75 border border-[#1D1B18]/10 rounded-full p-1">
              <MapPin className="w-3 h-3 text-[#7D5A3B] ml-2 mr-0.5" />
              {RADIUS_OPTIONS.map((km) => (
                <button
                  key={km}
                  onClick={() => setRadiusKm(km)}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition cursor-pointer ${
                    radiusKm === km
                      ? 'bg-[#24211D] text-[#F6F3EE]'
                      : 'text-[#5C5246] hover:text-[#1D1B18]'
                  }`}
                >
                  {km} km
                </button>
              ))}
            </div>
          </div>

          {rfqError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 px-3.5 py-2.5 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{rfqError}</span>
            </div>
          )}

          {scanning ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-xs text-[#6E6254]">
              <Loader2 className="w-7 h-7 text-[#7D5A3B] animate-spin" />
              <span>Scanning image & matching live supplier inventory...</span>
            </div>
          ) : inventoryMatches.length === 0 && specialtySuggestions.length === 0 ? (
            <div className="py-14 px-6 rounded-2xl bg-white/55 border border-[#1D1B18]/8 text-center space-y-1.5">
              <div className="text-sm font-bold text-[#1D1B18]">No matching sellers within {radiusKm} km</div>
              <div className="text-xs text-[#6E6254]">
                Upload a part photo or select a part on the left — or widen the search radius.
              </div>
            </div>
          ) : (
            <div className="space-y-4 max-h-[640px] overflow-y-auto pr-0.5">
              {inventoryMatches.length === 0 ? (
                <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-4 text-xs text-amber-900">
                  <strong>No confirmed stock listings matched inside {radiusKm} km.</strong> Directory suggestions below carry related categories but have no verified listing evidence yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {inventoryMatches.map((seller, idx) => {
                    const sent = !!sentSellerIds[seller.id];
                    const sending = sendingSellerId === seller.id;
                    return (
                      <div
                        key={seller.id}
                        className="rounded-2xl bg-white/85 border border-[#1D1B18]/10 hover:border-[#7D5A3B]/45 p-4 transition flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
                      >
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="w-6 h-6 rounded-full bg-[#24211D] text-[#F6F3EE] text-[10px] font-bold flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <span className="text-sm font-bold text-[#1D1B18]">{seller.name}</span>
                            <span className="px-2 py-0.5 rounded-full bg-[#24211D]/8 text-[#1D1B18] text-[9.5px] font-bold">
                              Stock Evidence ({seller.matchedListings.length})
                            </span>
                            {seller.verified && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-[9.5px] font-bold">
                                <ShieldCheck className="w-3 h-3" /> KYB Verified
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#6E6254]">
                            <span className="flex items-center gap-1"><MapPin className="w-3 h-3 text-[#7D5A3B]" /> {seller.area} · <strong className="text-[#1D1B18]">{seller.distanceLabel}</strong></span>
                            <span className="flex items-center gap-1"><Clock className="w-3 h-3 text-[#7D5A3B]" /> {seller.dispatch}</span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            {seller.matchedListings.slice(0, 3).map((lst) => (
                              <span
                                key={lst.listing_id}
                                className="px-2 py-0.5 rounded-full bg-[#24211D]/7 border border-[#1D1B18]/10 text-[10px] font-bold text-[#1D1B18]"
                              >
                                {lst.mpn} · {lst.quantity} in stock
                              </span>
                            ))}
                            <span className="text-[10px] text-[#6E6254] ml-1">{seller.priceTier}</span>
                          </div>
                        </div>

                        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-bold text-[#6E6254]">{seller.coverage} match</span>
                            <span className="px-3 py-1 rounded-full bg-[#24211D] text-[#D8CBB8] text-xs font-bold tabular-nums">
                              {seller.rankScore}%
                            </span>
                          </div>

                          <button
                            onClick={() => handleRFQ(seller)}
                            disabled={sent || sending}
                            className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-75 ${
                              sent
                                ? 'bg-emerald-800 text-white'
                                : 'luxury-dark-glass hover:scale-[1.03]'
                            }`}
                          >
                            {sending ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving...
                              </>
                            ) : sent ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5" /> RFQ Saved
                              </>
                            ) : (
                              <>
                                <Send className="w-3.5 h-3.5" /> Send Enquiry
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {specialtySuggestions.length > 0 && (
                <div className="pt-3 border-t border-[#1D1B18]/10 space-y-2.5">
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.16em] text-[#7D5A3B]">
                    <span>Specialty Directory Suggestions (No Confirmed Stock)</span>
                    <span>{specialtySuggestions.length}</span>
                  </div>
                  {specialtySuggestions.map((seller) => {
                    const sent = !!sentSellerIds[seller.id];
                    const sending = sendingSellerId === seller.id;
                    return (
                      <div
                        key={seller.id}
                        className="rounded-2xl bg-white/55 border border-dashed border-[#1D1B18]/18 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-[#1D1B18]">{seller.name}</span>
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[9px] font-bold">
                              Specialty Only
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-[10.5px] text-[#6E6254]">
                            <span>{seller.area} · {seller.distanceLabel}</span>
                            <span>{seller.dispatch}</span>
                            <span className="flex items-center gap-1"><Phone className="w-3 h-3" /> {seller.phone}</span>
                          </div>
                        </div>
                        <button
                          onClick={() => handleRFQ(seller)}
                          disabled={sent || sending}
                          className={`px-3.5 py-1.5 rounded-full text-[11px] font-bold flex items-center gap-1.5 shrink-0 cursor-pointer border ${
                            sent
                              ? 'bg-emerald-800 text-white border-emerald-900'
                              : 'bg-white/80 text-[#1D1B18] border-[#1D1B18]/15 hover:bg-white'
                          }`}
                        >
                          {sending ? 'Saving...' : sent ? 'Request Logged' : 'Request Availability'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

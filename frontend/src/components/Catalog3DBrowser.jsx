import React, { lazy, Suspense, useMemo, useState, useRef, useEffect } from 'react';
import {
  CATALOG_CATEGORIES,
  CATALOG_STANDARDS,
  TOTAL_PARTS,
  queryCatalog,
  getPartByIndex,
  buildAssemblyForPart,
} from '../data/factoryCatalog';
import { PartMini3D } from './PartsBreakdown3D';
const CadViewer3D = lazy(() => import('./CadViewer3D'));
import {
  Search, ChevronLeft, ChevronRight, CheckCircle2,
  X, Database, Filter, Sparkles, Box, ShieldCheck, MapPin, ArrowUpRight
} from 'lucide-react';

export default function Catalog3DBrowser({
  onSourcePart,
  initialPart = null,
  liveListingCount = null,
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [standard, setStandard] = useState('All');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 10; // 2 clean rows of 5 square 3D part cards

  const [selectedPart, setSelectedPart] = useState(() => getPartByIndex(0)); // Hex Flange Bolt 8.8
  const studioRef = useRef(null);

  // Sync directly when user clicks "View in 3D" from AI Scan or elsewhere
  useEffect(() => {
    if (!initialPart) return;
    const shapeKey = initialPart.shape || initialPart.labelId;
    const matchRes = queryCatalog({ query: shapeKey || '', page: 1, pageSize: 1 });
    if (matchRes.items.length > 0) {
      setSelectedPart(matchRes.items[0]);
    } else {
      setSelectedPart({
        ...getPartByIndex(0),
        id: initialPart.id || 'custom-3d',
        name: initialPart.name || 'Selected Part',
        fullName: initialPart.name || 'Selected Part',
        mpn: initialPart.mpn || 'PART-3D',
        heroShape: shapeKey || 'bearing',
        shape: shapeKey || 'bearing',
        color: initialPart.color || '#AEB7C2',
        accent: initialPart.accent || '#F4F7FA',
        material: initialPart.material || 'Industrial Alloy',
      });
    }
    setTimeout(() => {
      studioRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 180);
  }, [initialPart]);

  const result = useMemo(
    () => queryCatalog({ query, category, standard, inStockOnly, page, pageSize }),
    [query, category, standard, inStockOnly, page]
  );

  const totalPages = Math.max(1, Math.ceil(result.total / pageSize));
  void buildAssemblyForPart;

  function handleFilterChange(fn) {
    fn();
    setPage(1);
  }

  function handleSelectCard(part) {
    setSelectedPart(part);
    studioRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  return (
    <div className="space-y-6">
      {/* Search & Filter Glass Control Bar */}
      <div className="luxury-glass-strong rounded-[26px] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="flex-1 flex items-center gap-2.5 bg-white/85 border border-[#1D1B18]/12 rounded-full px-4 py-2.5 focus-within:border-[#7D5A3B] focus-within:bg-white transition">
            <Search className="w-4 h-4 text-[#7D5A3B] shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => handleFilterChange(() => setQuery(e.target.value))}
              placeholder="Search nut, bolt, gear, bearing, chain, shaft, valve, pump, seal..."
              className="w-full bg-transparent text-xs text-[#1D1B18] placeholder:text-[#8E8274] focus:outline-none"
            />
            {query && (
              <button
                onClick={() => handleFilterChange(() => setQuery(''))}
                className="text-[#6E6254] hover:text-[#1D1B18] cursor-pointer"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-white/70 border border-[#1D1B18]/10 rounded-full p-1">
              <Filter className="w-3 h-3 text-[#7D5A3B] ml-2 mr-0.5" />
              {CATALOG_STANDARDS.map((std) => (
                <button
                  key={std}
                  onClick={() => handleFilterChange(() => setStandard(std))}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition cursor-pointer ${
                    standard === std
                      ? 'bg-[#24211D] text-[#F6F3EE]'
                      : 'text-[#5C5246] hover:text-[#1D1B18]'
                  }`}
                >
                  {std}
                </button>
              ))}
            </div>

            <button
              onClick={() => handleFilterChange(() => setInStockOnly((v) => !v))}
              className={`px-3.5 py-2 rounded-full text-[11px] font-bold border transition flex items-center gap-1.5 cursor-pointer ${
                inStockOnly
                  ? 'bg-emerald-800 text-white border-emerald-900'
                  : 'bg-white/70 text-[#4C443A] border-[#1D1B18]/12 hover:bg-white'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              In Stock Only
            </button>
          </div>
        </div>

        {/* Category Discipline Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {CATALOG_CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => handleFilterChange(() => setCategory(cat.id))}
                className={`px-3.5 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap transition cursor-pointer border ${
                  active
                    ? 'bg-[#24211D] text-[#F6F3EE] border-[#24211D] shadow-sm'
                    : 'bg-white/60 text-[#4C443A] border-[#1D1B18]/10 hover:bg-white'
                }`}
              >
                {cat.short}
              </button>
            );
          })}
        </div>

        {/* Live Count & Pagination Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#1D1B18]/8 text-[11px] text-[#5C5246]">
          <div className="flex items-center gap-2">
            <Database className="w-3.5 h-3.5 text-[#7D5A3B]" />
            <span>
              <strong className="text-[#1D1B18] tabular-nums">{result.total.toLocaleString()}</strong> matching reference CAD models
              {' '}out of <strong className="text-[#1D1B18] tabular-nums">{TOTAL_PARTS.toLocaleString()}+</strong>
              {liveListingCount != null && (
                <> · <strong className="text-emerald-800 tabular-nums">{liveListingCount} live verified supplier listings</strong> in Inventory Hub</>
              )}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden sm:flex items-center gap-1 text-[#7D5A3B] font-bold mr-2">
              <Sparkles className="w-3 h-3" /> Click any square 3D tile to explode assembly
            </span>
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="px-3 py-1 rounded-full text-[11px] font-bold bg-white/75 border border-[#1D1B18]/10 text-[#1D1B18] disabled:opacity-40 hover:bg-white transition flex items-center gap-1 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Prev
            </button>
            <span className="text-[11px] font-bold text-[#1D1B18] tabular-nums px-1">
              {page.toLocaleString()} / {totalPages.toLocaleString()}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="px-3 py-1 rounded-full text-[11px] font-bold bg-[#24211D] text-[#F6F3EE] disabled:opacity-40 hover:opacity-90 transition flex items-center gap-1 cursor-pointer"
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* SQUARE 3D PART FAMILY CARDS GRID */}
      {result.items.length === 0 ? (
        <div className="luxury-glass rounded-[26px] p-10 text-center text-xs text-[#6E6254]">
          No matching parts found. Try searching <strong>nut</strong>, <strong>bolt</strong>, <strong>gear</strong>, <strong>bearing</strong>, <strong>chain</strong>, <strong>shaft</strong>, or <strong>valve</strong>.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
          {result.items.map((part) => {
            const active = selectedPart.id === part.id;
            return (
              <button
                key={part.id}
                onClick={() => handleSelectCard(part)}
                className={`group relative aspect-square rounded-[24px] p-3.5 flex flex-col justify-between text-left transition duration-200 cursor-pointer overflow-hidden border ${
                  active
                    ? 'luxury-dark-glass border-[#D8CBB8]/60 shadow-2xl scale-[1.02]'
                    : 'bg-gradient-to-br from-[#2B2621] via-[#201C18] to-[#171411] text-[#F6F3EE] border-white/10 hover:border-[#C7A27C]/60 hover:-translate-y-1 shadow-lg'
                }`}
              >
                {/* Warm radial studio spotlight inside each square tile */}
                <div
                  className="absolute inset-0 pointer-events-none opacity-65 group-hover:opacity-95 transition"
                  style={{
                    background:
                      'radial-gradient(circle at 50% 44%, rgba(199,162,124,0.28) 0%, transparent 66%)',
                  }}
                />
                {/* Subtle blueprint dot grid */}
                <div
                  className="absolute inset-0 pointer-events-none opacity-15"
                  style={{
                    backgroundImage: 'radial-gradient(rgba(216,203,184,0.6) 1px, transparent 1px)',
                    backgroundSize: '18px 18px',
                  }}
                />

                {/* Top row: MPN + Match badge */}
                <div className="relative z-10 flex items-center justify-between gap-1.5">
                  <span className="text-[9.5px] font-bold uppercase tracking-wider text-[#D8CBB8] truncate">
                    {part.mpn.split('-').slice(0, 2).join('-')}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold tabular-nums shrink-0 ${
                      active ? 'bg-[#C7A27C] text-[#1D1B18]' : 'bg-white/12 text-[#F6F3EE]'
                    }`}
                  >
                    {part.match}%
                  </span>
                </div>

                {/* Center: True 3D Extruded Part Preview */}
                <div className="relative z-10 flex-1 flex items-center justify-center my-0.5">
                  <PartMini3D
                    shape={part.heroShape}
                    color={part.color}
                    accent={part.accent}
                    size={98}
                    active={active}
                  />
                </div>

                {/* Bottom row: Name, Size & Stock */}
                <div className="relative z-10 space-y-0.5">
                  <div className="text-[11.5px] font-bold text-[#F6F3EE] leading-tight truncate">
                    {part.name}
                  </div>
                  <div className="flex items-center justify-between gap-1 text-[9.5px] text-[#B9AA96]">
                    <span className="truncate">{part.standard} · {part.sizeLabel}</span>
                    <span className={`font-bold shrink-0 ${part.inStock ? 'text-emerald-300' : 'text-amber-300'}`}>
                      {part.inStock ? `${part.stockQty} qty` : 'MTO'}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Selected Item Real WebGL 3D CAD Studio */}
      <div ref={studioRef} className="pt-2 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-[#7D5A3B]">
            <Box className="w-3.5 h-3.5" />
            Selected 3D CAD Part: <span className="text-[#1D1B18]">{selectedPart.fullName}</span>
          </div>
          <span className="text-[11px] text-[#6E6254]">
            Real-time WebGL Three.js · Drag 360° · Scroll to zoom
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left: Pure Single-Item WebGL 3D CAD Viewport */}
          <div className="lg:col-span-7">
            <Suspense fallback={<div className="h-[440px] rounded-2xl bg-black/10 animate-pulse" aria-label="Loading 3D model" />}><CadViewer3D part={selectedPart} heightClass="h-[440px] sm:h-[520px]" /></Suspense>
          </div>

          {/* Right: Clean Spec Card for Selected Item Only */}
          <div className="lg:col-span-5 luxury-glass-strong rounded-[28px] p-6 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-[#7D5A3B]">
                    <Sparkles className="w-3 h-3" /> {selectedPart.category}
                  </div>
                  <h3 className="text-2xl font-bold text-[#1D1B18] mt-1">{selectedPart.fullName}</h3>
                  <div className="text-xs text-[#6E6254] mt-0.5">
                    MPN <span className="font-bold text-[#1D1B18]">{selectedPart.mpn}</span>
                  </div>
                </div>
                <span className="px-3 py-1.5 rounded-full bg-[#24211D] text-[#F6F3EE] text-[11px] font-bold tabular-nums shrink-0">
                  {selectedPart.match}% Match
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-2xl bg-white/70 border border-[#1D1B18]/8 p-3.5">
                  <div className="text-[10px] uppercase tracking-wider text-[#7E7366]">Material Grade</div>
                  <div className="font-bold text-[#1D1B18] mt-1">{selectedPart.material}</div>
                </div>
                <div className="rounded-2xl bg-white/70 border border-[#1D1B18]/8 p-3.5">
                  <div className="text-[10px] uppercase tracking-wider text-[#7E7366]">Dimensions</div>
                  <div className="font-bold text-[#1D1B18] mt-1">{selectedPart.dims}</div>
                </div>
                <div className="rounded-2xl bg-white/70 border border-[#1D1B18]/8 p-3.5">
                  <div className="text-[10px] uppercase tracking-wider text-[#7E7366]">Standard / Tolerance</div>
                  <div className="font-bold text-[#1D1B18] mt-1">{selectedPart.tolerance}</div>
                </div>
                <div className="rounded-2xl bg-white/70 border border-[#1D1B18]/8 p-3.5">
                  <div className="text-[10px] uppercase tracking-wider text-[#7E7366]">Unit Weight</div>
                  <div className="font-bold text-[#1D1B18] mt-1 tabular-nums">{selectedPart.weight}</div>
                </div>
                <div className="rounded-2xl bg-white/70 border border-[#1D1B18]/8 p-3.5">
                  <div className="text-[10px] uppercase tracking-wider text-[#7E7366]">{selectedPart.specLabel || 'Rating'}</div>
                  <div className="font-bold text-[#1D1B18] mt-1">{selectedPart.rating}</div>
                </div>
                <div className="rounded-2xl bg-white/70 border border-[#1D1B18]/8 p-3.5">
                  <div className="text-[10px] uppercase tracking-wider text-[#7E7366]">Availability</div>
                  <div className={`font-bold mt-1 ${selectedPart.inStock ? 'text-emerald-700' : 'text-amber-700'}`}>
                    {selectedPart.stock}
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-[#24211D]/6 border border-[#1D1B18]/10 p-4 flex items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#1D1B18] truncate">
                  <ShieldCheck className="w-4 h-4 text-[#7D5A3B] shrink-0" />
                  <span className="truncate">{selectedPart.supplier}</span>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-[#6E6254]">
                  <span className="flex items-center gap-1"><MapPin className="w-3 h-3" /> {selectedPart.distance}</span>
                  <span>KYB Verified Supplier</span>
                </div>
              </div>
              <button
                onClick={() => onSourcePart?.(selectedPart)}
                className="luxury-dark-glass px-4 py-2.5 rounded-full text-xs font-bold flex items-center gap-1.5 shrink-0 hover:scale-[1.03] transition cursor-pointer"
              >
                Source SKU <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

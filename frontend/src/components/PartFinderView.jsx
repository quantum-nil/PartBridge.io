import { useWorkspace } from '../lib/WorkspaceContext';
import React, { useEffect, useState } from 'react';
import {
  Sparkles, Mic, MicOff, AlertTriangle, Info, ArrowRight,
  ShieldAlert, Cpu, Loader2, Camera, FileSpreadsheet, UploadCloud, CheckCircle2
} from 'lucide-react';

import { readRequestDraft, clearRequestDraft } from '../lib/requestDraft';

const PRESETS = [
  'Conveyor Line 2 stopped. Need 4 pcs SKF 6205-2RS deep groove ball bearing 25x52x15 mm urgently today.',
  'Pump seal leaking on boiler feed pump. Looking for mechanical shaft seal 28mm rated 25 bar.',
  'Need 1 Siemens 5.5 kW 415V 1450 RPM 3-phase induction motor for cooling tower.',
  'Looking for 6205 bearing with bore 30mm (test critical dimension conflict guardrail).',
];

const OCR_SAMPLE = `SKF 6204-2RS deep groove ball bearing qty 12 Rs 320
Timken 30205 tapered roller bearing qty 6 INR 950
Grundfos mechanical seal 28mm qty 3 Rs 6200`;

const CLUSTERS = [
  'MIDC Hingna', 'MIDC Butibori', 'Wadi Estate', 'Kalmeshwar MIDC', 'Kamptee Road', 'Sitabuldi',
  'Pune Chakan MIDC', 'Mumbai Thane Estate', 'Chennai Sriperumbudur', 'Ahmedabad Sanand GIDC',
  'Bengaluru Peenya', 'Delhi NCR Manesar',
];

function _simTokens(text = '') {
  const stop = new Set(['need', 'urgently', 'today', 'line', 'from', 'with', 'that', 'this', 'have', 'looking', 'for', 'and', 'the', 'pcs']);
  return new Set(
    String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(/\s+/).filter((t) => t.length >= 3 && !stop.has(t))
  );
}

function descriptionSimilarity(a, b) {
  const sa = _simTokens(a);
  const sb = _simTokens(b);
  if (!sa.size || !sb.size) return 0;
  let inter = 0;
  for (const t of sa) if (sb.has(t)) inter += 1;
  return inter / (sa.size + sb.size - inter);
}

function formatPct(raw) {
  const num = Number(raw);
  if (!Number.isFinite(num)) return null;
  const pct = num <= 1 ? num * 100 : num;
  return `${Math.round(Math.max(0, Math.min(100, pct)))}%`;
}

export default function PartFinderView({ existingRequests = [], onRequestCreatedAndMatch }) {
  const { api, session, demo } = useWorkspace();
  const [mode, setMode] = useState('text'); // text | image | ocr

  const [draft] = useState(()=>readRequestDraft(session));
  useEffect(()=>{clearRequestDraft(session);},[session]);

  // Natural Language State
  const [title, setTitle] = useState('');
  const [freeText, setFreeText] = useState(draft?.text || PRESETS[0]);
  const [mpn, setMpn] = useState(draft?.mpn || '');
  const [category, setCategory] = useState('');
  const [quantity, setQuantity] = useState(draft?.quantity || 4);
  const [urgency, setUrgency] = useState(draft?.urgency || 'production_stopped');
  const [conditionPref, setConditionPref] = useState('any');
  const [cluster, setCluster] = useState('MIDC Hingna');
  const [boreMm, setBoreMm] = useState('');
  const [parsed, setParsed] = useState(null);
  const [parsing, setParsing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');

  // Live instant AI typeahead (fires from 1st character: d, g, dee, 62, 620)
  const [liveQuery, setLiveQuery] = useState('');
  const [liveField, setLiveField] = useState(''); // 'mpn' | 'text'
  const [liveSuggestions, setLiveSuggestions] = useState([]);
  const [liveLoading, setLiveLoading] = useState(false);

  useEffect(() => {
    const q = liveQuery.trim();
    if (!q || !liveField) {
      setLiveSuggestions([]);
      setLiveLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    setLiveLoading(true);
    const t = setTimeout(async () => {
      try {
        const res = await api.aiSuggest(q, { limit: 6, useAi: false, signal: controller.signal });
        if (!controller.signal.aborted) {
          setLiveSuggestions((res.results || []).filter((r) => r.type === 'part'));
        }
      } catch {
        // Ignore abort errors during rapid typing
      } finally {
        if (!controller.signal.aborted) setLiveLoading(false);
      }
    }, 60);
    return () => {
      clearTimeout(t);
      controller.abort();
    };
  }, [liveQuery, liveField]);

  function applySuggestion(s) {
    if (s.mpn) setMpn(s.mpn);
    if (s.category) setCategory(s.category);
    if (s.title) setTitle(s.title);
    if (!freeText.trim() || liveField === 'text' || freeText.length < 40) {
      setFreeText(`${s.manufacturer ? s.manufacturer + ' ' : ''}${s.mpn ? s.mpn + ' ' : ''}${s.title || ''}`.trim());
    }
    setLiveQuery('');
    setLiveField('');
    setLiveSuggestions([]);
  }

  // Image-Assisted Discovery State
  const [imgFile, setImgFile] = useState(null);
  const [imgHint, setImgHint] = useState('SKF deep groove ball bearing 6205');
  const [imgResult, setImgResult] = useState(null);
  const [imgLoading, setImgLoading] = useState(false);

  // OCR Catalogue State
  const [ocrText, setOcrText] = useState(OCR_SAMPLE);
  const [ocrResult, setOcrResult] = useState(null);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [publishedMsg, setPublishedMsg] = useState('');

  async function handleParse() {
    if (!freeText.trim()) return;
    setParsing(true);
    setError('');
    try {
      const specs = {};
      if (boreMm) specs.bore_mm = Number(boreMm);
      if (category) specs.category = category;
      if (mpn) specs.mpn = mpn;
      specs.quantity = Number(quantity) || 1;
      const res = await api.parseText(freeText, specs);
      setParsed(res);
      if (!mpn && res.fields?.mpn?.value) setMpn(res.fields.mpn.value);
      if (!category && res.fields?.category?.value) setCategory(res.fields.category.value);
      if (res.fields?.urgency?.value) setUrgency(res.fields.urgency.value);
      if (!title && res.fields?.mpn?.value) {
        setTitle(`${res.fields?.manufacturer?.value || ''} ${res.fields.mpn.value} Urgent Request`.trim());
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setParsing(false);
    }
  }

  function handleVoice() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError('Voice recognition is not supported in this browser. Please type your request.');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    setListening(true);
    setError('');
    rec.onresult = (evt) => {
      const transcript = evt.results?.[0]?.[0]?.transcript || '';
      setFreeText((prev) => (prev ? `${prev} ${transcript}` : transcript));
      setListening(false);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!freeText.trim()) {
      setError('Please describe the required spare part.');
      return;
    }

    // Duplicate detection guardrail (MPN, title, OR similar description Jaccard >= 0.55)
    const normMpn = (mpn || '').trim().toLowerCase();
    const normTitle = (title.trim() || freeText.slice(0, 52)).trim().toLowerCase();
    const duplicate = (existingRequests || []).find((r) => {
      const rMpn = (r.mpn || '').trim().toLowerCase();
      const rTitle = (r.title || '').trim().toLowerCase();
      if (normMpn && rMpn === normMpn) return true;
      if (normTitle.length >= 8 && rTitle === normTitle) return true;
      return descriptionSimilarity(freeText, `${r.title || ''} ${r.free_text || ''}`) >= 0.55;
    });
    if (duplicate) {
      const proceed = window.confirm(
        `Possible duplicate detected:\n"${duplicate.title}" (${duplicate.mpn || 'No MPN'}) — ${duplicate.status || 'open'} is already in the queue.\n\nCreate a new request anyway?`
      );
      if (!proceed) return;
    }

    setSubmitting(true);
    setError('');
    try {
      const specs = {};
      if (boreMm) specs.bore_mm = Number(boreMm);
      const resolvedOrgId = session?.org_id || (demo ? 'org-buyer-1' : '');
      if (!resolvedOrgId) {
        setError('Missing buyer organisation. Please sign in with a buyer organisation before creating a request.');
        setSubmitting(false);
        return;
      }
      const req = await api.createRequest({
        buyer_org_id: resolvedOrgId,
        title: title.trim() || freeText.slice(0, 52),
        free_text: freeText,
        category,
        mpn,
        quantity: Number(quantity) || 1,
        urgency,
        condition_pref: conditionPref,
        delivery_cluster: cluster,
        needed_by_hours: urgency === 'production_stopped' ? 8 : 48,
        specs,
      });
      await onRequestCreatedAndMatch(req);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleImageDiscover() {
    if (!imgFile) {
      setError('Please select a component image file (.png, .jpg, .webp).');
      return;
    }
    setImgLoading(true);
    setError('');
    try {
      const res = await api.imageDiscover(imgFile, imgHint);
      setImgResult(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setImgLoading(false);
    }
  }

  async function handleOCRExtract() {
    setOcrLoading(true);
    setError('');
    setPublishedMsg('');
    try {
      const res = await api.ocrExtract(ocrText);
      setOcrResult(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setOcrLoading(false);
    }
  }

  async function handlePublishOCRDrafts() {
    if (!ocrResult?.drafts?.length) return;
    const valid = ocrResult.drafts.filter((d) => d.mpn && d.quantity > 0);
    if (!valid.length) {
      setError('No rows with verified MPN and quantity > 0 to publish.');
      return;
    }
    const header = 'mpn,canonical_name,category,manufacturer,quantity,unit_price,condition';
    const rows = valid.map((d) =>
      `${d.mpn},"${d.canonical_name.replace(/"/g, '')}",${d.category},${d.manufacturer},${d.quantity},${d.unit_price || ''},${d.condition}`
    );
    const res = await api.importInventoryCSV([header, ...rows].join('\n'));
    setPublishedMsg(`Published ${res.imported_count} reviewed OCR draft(s) into live inventory.`);
  }

  return (
    <div className="space-y-5">
      {/* Safety Banner */}
      <div className="luxury-dark-glass rounded-[24px] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-[#D8CBB8]">
            <Cpu className="w-3.5 h-3.5" /> 7-Stage Hybrid Matching Engine + P1/P2 Discovery
          </div>
          <h2 className="text-xl font-bold text-[#F6F3EE]">Multi-modal spare-part discovery</h2>
          <p className="text-xs text-[#D8CBB8]/85">
            Supports LLM-validated extraction (with deterministic fallback), image-assisted suggestions, and OCR supplier catalogue review.
          </p>
        </div>
        <div className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-white/10 border border-white/15 text-[11px] text-[#E9DFCE] shrink-0">
          <ShieldAlert className="w-4 h-4 shrink-0 text-[#D8CBB8]" />
          <span>Discovery ≠ Engineering Approval</span>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="luxury-nav-pill inline-flex p-1 rounded-full gap-1">
          {[
            { id: 'text', label: 'Natural Language AI', icon: Sparkles },
            { id: 'image', label: 'Image Discovery (P2)', icon: Camera },
            { id: 'ocr', label: 'OCR Catalogue Review (P2)', icon: FileSpreadsheet },
          ].map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                onClick={() => { setMode(m.id); setError(''); }}
                className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                  mode === m.id ? 'bg-[#24211D] text-[#F6F3EE] shadow-sm' : 'text-[#4C453C] hover:text-[#1D1B18]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {m.label}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-2xl bg-[#7A2E2E]/10 border border-[#7A2E2E]/25 text-[#6B2323] text-xs font-bold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" /> {error}
        </div>
      )}

      {/* MODE 1: Natural Language */}
      {mode === 'text' && (
        <>
          <div className="flex flex-wrap gap-2">
            <span className="text-[11px] font-bold text-[#6E6254] self-center mr-1">Try Sample:</span>
            {PRESETS.map((p, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => { setFreeText(p); setParsed(null); setMpn(''); setCategory(''); setTitle(''); setBoreMm(''); }}
                className="text-[11px] px-3 py-1.5 rounded-full bg-white/75 border border-[#1D1B18]/12 hover:border-[#7D5A3B] text-[#2E2923] transition truncate max-w-[260px] cursor-pointer"
              >
                {idx === 3 ? 'Test Bore Conflict' : `Sample ${idx + 1}: ${p.slice(0, 26)}...`}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 items-stretch">
            <form onSubmit={handleSubmit} className="lg:col-span-3 surface-card p-5 space-y-4 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#1D1B18] flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#24211D] text-[#F6F3EE] text-[10px] font-bold flex items-center justify-center">1</span>
                  Natural-Language Request & Specs
                </h3>
                <button
                  type="button"
                  onClick={handleVoice}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                    listening ? 'bg-[#7A2E2E]/15 text-[#6B2323] border-[#7A2E2E]/35 animate-pulse' : 'bg-white/75 text-[#24211D] border-[#1D1B18]/15 hover:bg-white'
                  }`}
                >
                  {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  {listening ? 'Listening...' : 'Voice Input'}
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#5C5347] mb-1">Plain-Language Description *</label>
                <textarea
                  rows={4}
                  value={freeText}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFreeText(val);
                    setLiveField('text');
                    setLiveQuery(val.trim().split(/\s+/).slice(-3).join(' '));
                  }}
                  placeholder="Start typing even 1 letter (e.g. d, dee, 620, g) to see live part suggestions..."
                  className="w-full rounded-2xl border border-[#1D1B18]/15 bg-white/80 p-3 text-sm focus:outline-none focus:border-[#7D5A3B]"
                />
                {liveField === 'text' && liveQuery.trim() && (liveSuggestions.length > 0 || liveLoading) && (
                  <div className="mt-1.5 rounded-xl border border-[#7D5A3B]/25 bg-white shadow-sm p-2 space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-bold text-[#6E6254] px-1">
                      <span className="inline-flex items-center gap-1"><Sparkles className="w-3 h-3 text-[#7D5A3B]" /> Live matches for &ldquo;{liveQuery.trim()}&rdquo;</span>
                      <button type="button" onClick={() => { setLiveQuery(''); setLiveSuggestions([]); }} className="hover:text-[#1D1B18] cursor-pointer">Hide</button>
                    </div>
                    {liveSuggestions.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => applySuggestion(s)}
                        className="w-full text-left flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-[#7D5A3B]/10 transition cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-[#1D1B18] truncate">{s.title}</div>
                          <div className="text-[10px] text-[#6E6254] truncate">{s.subtitle}</div>
                        </div>
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-[#24211D]/8 text-[#24211D] shrink-0">
                          {s.quantity > 0 ? `${s.quantity} qty` : s.match_reason}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleParse}
                    disabled={parsing}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#7D5A3B] hover:bg-[#24211D] text-[#F6F3EE] text-xs font-bold transition disabled:opacity-60 cursor-pointer"
                  >
                    {parsing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    Extract Structured Fields
                  </button>
                  <span className="text-[11px] text-[#6E6254]">Logged with model version (Sec. 5.6)</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#1D1B18]/8">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-[#5C5347] mb-1">Request Title</label>
                  <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Auto-filled from extraction if left blank" className="w-full rounded-xl border border-[#1D1B18]/15 bg-white/80 px-3 py-2 text-xs focus:outline-none focus:border-[#7D5A3B]" />
                </div>
                <div className="relative">
                  <label className="block text-[11px] font-bold text-[#5C5347] mb-1">MPN / Part Number</label>
                  <input
                    value={mpn}
                    onChange={(e) => {
                      const val = e.target.value;
                      setMpn(val);
                      setLiveField('mpn');
                      setLiveQuery(val);
                    }}
                    placeholder="e.g., 62, 620, 6205-2RS"
                    className="w-full rounded-xl border border-[#1D1B18]/15 bg-white/80 px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#7D5A3B]"
                  />
                  {liveField === 'mpn' && liveQuery.trim() && liveSuggestions.length > 0 && (
                    <div className="absolute z-20 left-0 right-0 mt-1 rounded-xl border border-[#7D5A3B]/25 bg-white shadow-lg p-1.5 space-y-1 max-h-52 overflow-y-auto">
                      {liveSuggestions.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => applySuggestion(s)}
                          className="w-full text-left flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-[#7D5A3B]/10 transition cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-[#1D1B18] font-mono truncate">{s.mpn}</div>
                            <div className="text-[10px] text-[#6E6254] truncate">{s.title}</div>
                          </div>
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#2F5D4A]/12 text-[#234A3A] shrink-0">
                            {s.quantity > 0 ? `${s.quantity}` : 'Cat'}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#5C5347] mb-1">Category</label>
                  <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-xl border border-[#1D1B18]/15 bg-white/80 px-3 py-2 text-xs">
                    <option value="">Auto-detect</option>
                    <option>Bearings</option><option>Seals & Gaskets</option><option>Motors & Drives</option>
                    <option>Electrical & Automation</option><option>Belts & Transmission</option><option>Pneumatics & Valves</option>
                    <option>Hydraulics</option><option>Pumps & Impellers</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#5C5347] mb-1">Quantity Needed</label>
                  <input type="number" min={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} className="w-full rounded-xl border border-[#1D1B18]/15 bg-white/80 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#5C5347] mb-1">Critical Bore Override (mm)</label>
                  <input type="number" step="0.1" value={boreMm} onChange={(e) => setBoreMm(e.target.value)} placeholder="Optional hard filter" className="w-full rounded-xl border border-[#1D1B18]/15 bg-white/80 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#5C5347] mb-1">Urgency Level</label>
                  <select value={urgency} onChange={(e) => setUrgency(e.target.value)} className="w-full rounded-xl border border-[#1D1B18]/15 bg-white/80 px-3 py-2 text-xs">
                    <option value="production_stopped">Production Stopped (Critical)</option>
                    <option value="high">High Priority</option><option value="medium">Medium</option><option value="low">Low / Preventive</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#5C5347] mb-1">Delivery Cluster</label>
                  <select value={cluster} onChange={(e) => setCluster(e.target.value)} className="w-full rounded-xl border border-[#1D1B18]/15 bg-white/80 px-3 py-2 text-xs">
                    {CLUSTERS.map((c) => <option key={c}>{c}</option>)}
                  </select>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button type="submit" disabled={submitting} className="luxury-dark-glass inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-sm font-bold hover:scale-[1.02] transition disabled:opacity-60 cursor-pointer">
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4 text-[#D8CBB8]" />}
                  Submit & Run Matching Engine
                </button>
              </div>
            </form>

            <div className="lg:col-span-2 surface-card p-5 space-y-4 flex flex-col">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#1D1B18] flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#7D5A3B] text-[#F6F3EE] text-[10px] font-bold flex items-center justify-center">2</span>
                  Structured Extraction Preview
                </h3>
                {parsed && formatPct(parsed.overall_confidence) && (
                  <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#24211D] text-[#F6F3EE] tabular-nums">
                    {formatPct(parsed.overall_confidence)} est.
                  </span>
                )}
              </div>

              {!parsed ? (
                <div className="rounded-2xl border border-dashed border-[#1D1B18]/20 bg-white/45 p-6 text-center space-y-2 flex-1 flex flex-col justify-center">
                  <Sparkles className="w-6 h-6 text-[#7D5A3B] mx-auto" />
                  <div className="text-xs font-bold text-[#1D1B18]">Click "Extract Structured Fields"</div>
                  <p className="text-[11px] text-[#6E6254]">Sanitizes untrusted input, calls LLM if configured, else deterministic local parser.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="text-[11px] px-3 py-2 rounded-xl bg-white/65 border border-[#1D1B18]/10 flex items-center justify-between">
                    <span className="text-[#6E6254] font-bold">Model / Engine</span>
                    <span className="font-mono text-[#7D5A3B] font-bold">{parsed.model_version || parsed.engine}</span>
                  </div>
                  <div className="space-y-1.5">
                    {Object.entries(parsed.fields || {}).map(([key, meta]) => (
                      <div key={key} className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/75 border border-white text-xs">
                        <div>
                          <span className="font-bold text-[#1D1B18]">{key}</span>
                          <span className="ml-2 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#1D1B18]/[0.06] text-[#5C5347]">
                            {meta.source.replace('_', ' ')}
                          </span>
                        </div>
                        <span className="font-mono font-bold text-[#1D1B18]">{meta.value}{meta.unit ? ` ${meta.unit}` : ''}</span>
                      </div>
                    ))}
                  </div>
                  {parsed.missing_critical_fields?.length > 0 && (
                    <div className="p-3 rounded-xl bg-[#7D5A3B]/10 border border-[#7D5A3B]/25 text-xs text-[#5E4126]">
                      <strong>Missing critical specs:</strong> {parsed.missing_critical_fields.join(', ')}
                    </div>
                  )}
                  <div className="p-2.5 rounded-xl bg-white/60 border border-[#1D1B18]/10 text-[11px] text-[#5C5347] flex items-start gap-2">
                    <Info className="w-3.5 h-3.5 text-[#7D5A3B] shrink-0 mt-0.5" />
                    <span>{parsed.safety_notice}</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* MODE 2: Image-Assisted Discovery */}
      {mode === 'image' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="surface-card p-6 space-y-4">
            <h3 className="text-sm font-bold text-[#1D1B18] flex items-center gap-2"><Camera className="w-4 h-4 text-[#7D5A3B]" /> Upload Damaged Spare Part Photo</h3>
            <label className="block border-2 border-dashed border-[#1D1B18]/20 rounded-2xl p-6 text-center bg-white/50 hover:bg-white/80 cursor-pointer transition">
              <UploadCloud className="w-7 h-7 text-[#7D5A3B] mx-auto mb-2" />
              <div className="text-xs font-bold text-[#1D1B18]">{imgFile ? imgFile.name : 'Click to select image (.jpg, .png, .webp)'}</div>
              <div className="text-[10.5px] text-[#6E6254] mt-1">Stored securely via local attachments API (max 10 MB)</div>
              <input type="file" accept="image/*" className="hidden" onChange={(e) => setImgFile(e.target.files?.[0] || null)} />
            </label>
            <div>
              <label className="block text-[11px] font-bold text-[#5C5347] mb-1">Optional visual hint / stamped markings</label>
              <input value={imgHint} onChange={(e) => setImgHint(e.target.value)} className="w-full rounded-xl border border-[#1D1B18]/15 bg-white/80 px-3 py-2 text-xs" />
            </div>
            <button onClick={handleImageDiscover} disabled={imgLoading} className="luxury-dark-glass px-5 py-2.5 rounded-full text-xs font-bold inline-flex items-center gap-2 cursor-pointer">
              {imgLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5 text-[#D8CBB8]" />} Suggest Candidate Parts
            </button>
          </div>
          <div className="surface-card p-6 space-y-3">
            <h3 className="text-sm font-bold text-[#1D1B18]">Candidate Suggestions</h3>
            {!imgResult ? (
              <div className="text-xs text-[#6E6254] py-8 text-center">Upload a photo to surface possible category & inventory candidates.</div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between p-3 rounded-xl bg-white/75 border border-white text-xs">
                  <span className="font-bold text-[#1D1B18]">Detected Category: {imgResult.detected_category}</span>
                  <span className="font-bold text-[#7D5A3B] tabular-nums">{formatPct(imgResult.confidence) || '—'}</span>
                </div>
                <div className="space-y-2">
                  {imgResult.candidates.map((c) => (
                    <div key={c.listing_id} className="p-3 rounded-xl bg-white/75 border border-[#1D1B18]/8 text-xs flex items-center justify-between">
                      <div>
                        <div className="font-bold text-[#1D1B18]">{c.canonical_name}</div>
                        <div className="text-[10.5px] text-[#6E6254]">{c.mpn} • {c.supplier_name}</div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-[#24211D] text-[#F6F3EE] text-[10px] font-bold tabular-nums">{formatPct(c.visual_similarity_score) || '—'}</span>
                    </div>
                  ))}
                </div>
                <div className="p-2.5 rounded-xl bg-[#7D5A3B]/10 border border-[#7D5A3B]/25 text-[11px] text-[#5E4126]">{imgResult.safety_disclaimer}</div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODE 3: OCR Catalogue Upload */}
      {mode === 'ocr' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="surface-card p-6 space-y-4">
            <h3 className="text-sm font-bold text-[#1D1B18] flex items-center gap-2"><FileSpreadsheet className="w-4 h-4 text-[#7D5A3B]" /> Paste OCR / Scanned Catalogue Text</h3>
            <textarea rows={7} value={ocrText} onChange={(e) => setOcrText(e.target.value)} className="w-full rounded-2xl border border-[#1D1B18]/15 bg-white/80 p-3 font-mono text-[11px]" />
            <button onClick={handleOCRExtract} disabled={ocrLoading} className="luxury-dark-glass px-5 py-2.5 rounded-full text-xs font-bold inline-flex items-center gap-2 cursor-pointer">
              {ocrLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5 text-[#D8CBB8]" />} Extract Draft Listings
            </button>
          </div>
          <div className="surface-card p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#1D1B18]">Human-Review Draft Table</h3>
              {ocrResult?.drafts?.length > 0 && (
                <button onClick={handlePublishOCRDrafts} className="px-3.5 py-1.5 rounded-full bg-[#7D5A3B] hover:bg-[#24211D] text-white text-[11px] font-bold cursor-pointer">
                  Approve & Publish All
                </button>
              )}
            </div>
            {publishedMsg && (
              <div className="p-2.5 rounded-xl bg-[#24211D] text-[#F6F3EE] text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#D8CBB8]" /> {publishedMsg}
              </div>
            )}
            {!ocrResult ? (
              <div className="text-xs text-[#6E6254] py-8 text-center">Extract text to inspect draft inventory rows before publishing.</div>
            ) : (
              <div className="space-y-2 max-h-[280px] overflow-y-auto">
                {ocrResult.drafts.map((d) => (
                  <div key={d.row} className="p-3 rounded-xl bg-white/75 border border-[#1D1B18]/8 text-xs flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-[#1D1B18] truncate">{d.mpn} — {d.manufacturer}</div>
                      <div className="text-[10.5px] text-[#6E6254]">{d.category} • Qty: {d.quantity} • ₹{d.unit_price || '—'}</div>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold ${d.needs_human_review ? 'bg-[#7D5A3B]/15 text-[#5E4126]' : 'bg-[#24211D] text-[#F6F3EE]'}`}>
                      {d.needs_human_review ? 'Review' : 'Ready'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

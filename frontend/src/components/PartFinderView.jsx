import React, { useState } from 'react';
import {
  Sparkles, Mic, MicOff, AlertTriangle, CheckCircle2, Info,
  ArrowRight, ShieldAlert, Cpu, Loader2
} from 'lucide-react';
import { api } from '../lib/api';

const PRESETS = [
  'Conveyor Line 2 stopped. Need 4 pcs SKF 6205-2RS deep groove ball bearing 25x52x15 mm urgently today.',
  'Pump seal leaking on boiler feed pump. Looking for mechanical shaft seal 28mm rated 25 bar.',
  'Need 1 Siemens 5.5 kW 415V 1450 RPM 3-phase induction motor for cooling tower.',
  'Looking for 6205 bearing with bore 30mm (test critical dimension conflict guardrail).',
];

const CLUSTERS = ['MIDC Hingna', 'MIDC Butibori', 'Wadi Estate', 'Kalmeshwar MIDC', 'Kamptee Road', 'Sitabuldi'];

export default function PartFinderView({ existingRequests = [], onRequestCreatedAndMatch }) {
  const [title, setTitle] = useState('');
  const [freeText, setFreeText] = useState(PRESETS[0]);
  const [mpn, setMpn] = useState('');
  const [category, setCategory] = useState('');
  const [quantity, setQuantity] = useState(4);
  const [urgency, setUrgency] = useState('production_stopped');
  const [conditionPref, setConditionPref] = useState('any');
  const [cluster, setCluster] = useState('MIDC Hingna');
  const [boreMm, setBoreMm] = useState('');
  const [parsed, setParsed] = useState(null);
  const [parsing, setParsing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');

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

    // Duplicate detection guardrail before creating urgent/new requests
    const normMpn = (mpn || '').trim().toLowerCase();
    const normTitle = (title.trim() || freeText.slice(0, 52)).trim().toLowerCase();
    const duplicate = (existingRequests || []).find((r) => {
      const rMpn = (r.mpn || '').trim().toLowerCase();
      const rTitle = (r.title || '').trim().toLowerCase();
      return (normMpn && rMpn === normMpn) || (normTitle.length >= 8 && rTitle === normTitle);
    });
    if (duplicate) {
      const proceed = window.confirm(
        `Possible duplicate detected:\n"${duplicate.title}" (${duplicate.mpn || 'No MPN'}) is already in the queue.\n\nCreate a new request anyway?`
      );
      if (!proceed) return;
    }

    setSubmitting(true);
    setError('');
    try {
      const specs = {};
      if (boreMm) specs.bore_mm = Number(boreMm);
      const req = await api.createRequest({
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

  return (
    <div className="space-y-5">
      {/* Safety Principle Banner */}
      <div className="luxury-dark-glass rounded-[24px] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-[#D8CBB8]">
            <Cpu className="w-3.5 h-3.5" /> 7-Stage Hybrid Matching Engine
          </div>
          <h2 className="text-xl font-bold text-[#F6F3EE]">Describe your spare part in plain language or MPN</h2>
          <p className="text-xs text-[#D8CBB8]/85">
            AI extracts structured attributes with provenance tracking and deterministic unit normalization. Core search always works even without an external LLM.
          </p>
        </div>
        <div className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-white/10 border border-white/15 text-[11px] text-[#E9DFCE] shrink-0">
          <ShieldAlert className="w-4 h-4 shrink-0 text-[#D8CBB8]" />
          <span>Discovery ≠ Engineering Approval</span>
        </div>
      </div>

      {/* Quick Presets */}
      <div className="flex flex-wrap gap-2">
        <span className="text-[11px] font-bold text-slate-500 self-center mr-1">Try Sample:</span>
        {PRESETS.map((p, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => { setFreeText(p); setParsed(null); setMpn(''); setCategory(''); setTitle(''); setBoreMm(''); }}
            className="text-[11px] px-3 py-1.5 rounded-full bg-white border border-slate-200 hover:border-emerald-400 text-slate-700 hover:text-emerald-800 transition truncate max-w-[260px]"
          >
            {idx === 3 ? 'Test Bore Conflict' : `Sample ${idx + 1}: ${p.slice(0, 26)}...`}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" /> {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 items-stretch">
        {/* Left: Request Form */}
        <form onSubmit={handleSubmit} className="lg:col-span-3 surface-card p-5 space-y-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-violet-600 text-white text-[10px] font-bold flex items-center justify-center">1</span>
              Natural-Language Request & Specs
            </h3>
            <button
              type="button"
              onClick={handleVoice}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                listening
                  ? 'bg-rose-50 text-rose-700 border-rose-300 animate-pulse'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
              }`}
            >
              {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              {listening ? 'Listening...' : 'Voice Input'}
            </button>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              Plain-Language Description *
            </label>
            <textarea
              rows={4}
              value={freeText}
              onChange={(e) => setFreeText(e.target.value)}
              placeholder="e.g., Conveyor line stopped. Need 4 pcs SKF 6205-2RS 25x52x15mm deep groove ball bearing urgently..."
              className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
            />
            <div className="mt-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleParse}
                disabled={parsing}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#7D5A3B] hover:bg-[#24211D] text-[#F6F3EE] text-xs font-bold transition disabled:opacity-60 cursor-pointer"
              >
                {parsing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                Extract Structured Fields
              </button>
              <span className="text-[11px] text-slate-400">Preview parsed JSON & missing critical fields</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Request Title</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Auto-filled from extraction if left blank"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">MPN / Part Number</label>
              <input
                value={mpn}
                onChange={(e) => setMpn(e.target.value)}
                placeholder="e.g., 6205-2RS"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white focus:outline-none focus:border-emerald-500"
              >
                <option value="">Auto-detect</option>
                <option>Bearings</option>
                <option>Seals & Gaskets</option>
                <option>Motors & Drives</option>
                <option>Electrical & Automation</option>
                <option>Belts & Transmission</option>
                <option>Pneumatics & Valves</option>
                <option>Hydraulics</option>
                <option>Pumps & Impellers</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Quantity Needed</label>
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Critical Bore Override (mm)</label>
              <input
                type="number"
                step="0.1"
                value={boreMm}
                onChange={(e) => setBoreMm(e.target.value)}
                placeholder="Optional hard filter"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Urgency Level</label>
              <select
                value={urgency}
                onChange={(e) => setUrgency(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white focus:outline-none focus:border-emerald-500"
              >
                <option value="production_stopped">Production Stopped (Critical)</option>
                <option value="high">High Priority</option>
                <option value="medium">Medium</option>
                <option value="low">Low / Preventive</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Delivery Cluster</label>
              <select
                value={cluster}
                onChange={(e) => setCluster(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white focus:outline-none focus:border-emerald-500"
              >
                {CLUSTERS.map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="submit"
              disabled={submitting}
              className="luxury-dark-glass inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-sm font-bold transition hover:scale-[1.02] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4 text-[#D8CBB8]" />}
              Submit & Run Matching Engine
            </button>
          </div>
        </form>

        {/* Right: AI Extraction Preview Panel */}
        <div className="lg:col-span-2 surface-card p-5 space-y-4 flex flex-col">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-emerald-700 text-white text-[10px] font-bold flex items-center justify-center">2</span>
              Structured Extraction Preview
            </h3>
            {parsed && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                {Math.round(parsed.overall_confidence * 100)}% conf
              </span>
            )}
          </div>

          {!parsed ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center space-y-2">
              <Sparkles className="w-6 h-6 text-violet-500 mx-auto" />
              <div className="text-xs font-bold text-slate-700">Click "Extract Structured Fields"</div>
              <p className="text-[11px] text-slate-500">
                We normalize dimensions (mm/cm/in), power (kW/HP), pressure (bar/psi), detect MPNs, expand aliases, and flag missing critical specs before ranking.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="text-[11px] px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                <span className="text-slate-500 font-bold">Parser Engine</span>
                <span className="font-mono text-emerald-700 font-bold">{parsed.engine}</span>
              </div>

              <div className="space-y-1.5">
                {Object.entries(parsed.fields || {}).map(([key, meta]) => (
                  <div key={key} className="flex items-center justify-between px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs">
                    <div>
                      <span className="font-bold text-slate-700">{key}</span>
                      <span className={`ml-2 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${
                        meta.source === 'user_provided'
                          ? 'bg-sky-50 text-sky-700'
                          : meta.source === 'extracted'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}>
                        {meta.source.replace('_', ' ')}
                      </span>
                    </div>
                    <span className="font-mono font-bold text-slate-900">
                      {meta.value}{meta.unit ? ` ${meta.unit}` : ''}
                    </span>
                  </div>
                ))}
              </div>

              {parsed.missing_critical_fields?.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs space-y-1">
                  <div className="font-bold text-amber-900 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" /> Missing Critical Specifications
                  </div>
                  <div className="text-amber-800 text-[11px]">
                    {parsed.missing_critical_fields.join(', ')}
                  </div>
                </div>
              )}

              {parsed.alias_expansions?.length > 0 && (
                <div className="p-3 rounded-xl bg-violet-50 border border-violet-200 text-xs">
                  <div className="font-bold text-violet-900 mb-1">Alias Expansions Applied</div>
                  <div className="flex flex-wrap gap-1">
                    {parsed.alias_expansions.map((a) => (
                      <span key={a} className="text-[10px] px-2 py-0.5 rounded-full bg-white text-violet-700 border border-violet-200">
                        {a}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-start gap-2">
                <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                <span>{parsed.safety_notice}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

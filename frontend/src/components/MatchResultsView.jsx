import { useWorkspace } from '../lib/WorkspaceContext';
import React, { useState } from 'react';
import {
  GitCompare, MapPin, ShieldCheck, AlertTriangle, CheckCircle2,
  XCircle, Send, ChevronDown, ChevronUp, ShieldAlert, Clock, Package, Download
} from 'lucide-react';
import { formatINR, CONDITION_LABELS } from '../lib/api';

const MATCH_BADGES = {
  exact_match: { label: 'Exact Match', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  possible_alternative: { label: 'Possible Alternative (Review)', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  requires_engineer_review: { label: 'Engineer Review Required', cls: 'bg-violet-50 text-violet-700 border-violet-200' },
  excluded_hard_filter: { label: 'Excluded (Hard Filter)', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export default function MatchResultsView({
  requests,
  selectedRequest,
  onSelectRequest,
  matchData,
  loading,
  onEnquirySent,
}) {
  const { api } = useWorkspace();
  const [expandedId, setExpandedId] = useState(null);
  const [showExcluded, setShowExcluded] = useState(true);
  const [enquiryTarget, setEnquiryTarget] = useState(null);
  const [enqQty, setEnqQty] = useState(1);
  const [enqMsg, setEnqMsg] = useState('');
  const [sending, setSending] = useState(false);

  function handleExportReport() {
    if (!selectedRequest || !matchData) return;
    const report = {
      generated_at: new Date().toISOString(),
      platform: 'PartBridge.io',
      safety_disclaimer: 'AI assists discovery only. Engineering compatibility requires verified specifications and qualified human approval.',
      request: {
        id: selectedRequest.id,
        title: selectedRequest.title,
        mpn: selectedRequest.mpn,
        category: selectedRequest.category,
        quantity: selectedRequest.quantity,
        urgency: selectedRequest.urgency,
        delivery_cluster: selectedRequest.delivery_cluster,
      },
      summary: {
        total_evaluated: matchData.total_evaluated,
        eligible_count: matchData.eligible_count,
        excluded_count: matchData.excluded_count,
      },
      ranked_candidates: matchData.ranked || [],
      excluded_or_review: matchData.excluded_or_review || [],
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `partbridge-match-report-${selectedRequest.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleSendEnquiry(e) {
    e.preventDefault();
    if (!selectedRequest || !enquiryTarget) return;
    setSending(true);
    try {
      await api.createOffer(selectedRequest.id, {
        listing_id: enquiryTarget.listing_id,
        quantity_offered: Number(enqQty) || selectedRequest.quantity || 1,
        price_optional: enquiryTarget.unit_price,
        lead_time_hours: enquiryTarget.distance_km < 10 ? 4 : 24,
        message: enqMsg || `Enquiry for ${selectedRequest.quantity} pcs ${enquiryTarget.mpn} (${selectedRequest.urgency}).`,
        status: 'enquiry_sent',
      });
      setEnquiryTarget(null);
      setEnqMsg('');
      onEnquirySent?.();
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Request Selector Bar */}
      <div className="surface-card p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="w-10 h-10 rounded-full bg-[#24211D] text-[#D8CBB8] flex items-center justify-center shrink-0">
            <GitCompare className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#6E6254]">Active Matching Request</div>
            <select
              value={selectedRequest?.id || ''}
              onChange={(e) => {
                const found = requests.find((r) => r.id === e.target.value);
                if (found) onSelectRequest(found);
              }}
              className="w-full md:w-auto font-bold text-sm text-[#1D1B18] bg-transparent focus:outline-none truncate cursor-pointer"
            >
              {requests.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title} ({r.mpn || 'No MPN'}) — {r.urgency.replace('_', ' ')}
                </option>
              ))}
            </select>
          </div>
        </div>
        {matchData && (
          <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs font-bold tabular-nums">
            <span className="px-3.5 py-1.5 rounded-full bg-[#24211D] text-[#F6F3EE]">
              {matchData.eligible_count} Eligible
            </span>
            <span className="px-3.5 py-1.5 rounded-full bg-[#7A2E2E]/10 text-[#6B2323] border border-[#7A2E2E]/25">
              {matchData.excluded_count} Blocked / Review
            </span>
            <button
              onClick={handleExportReport}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#1D1B18]/15 bg-white/80 hover:bg-white text-[#24211D] cursor-pointer"
              title="Download explainable match report (JSON)"
            >
              <Download className="w-3.5 h-3.5 text-[#7D5A3B]" /> Report
            </button>
          </div>
        )}
      </div>

      {/* Formula & Safety Strip */}
      <div className="luxury-dark-glass rounded-full px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="font-mono text-[#F6F3EE]">
          <span className="text-[#D8CBB8] font-bold">RankScore</span> = 0.40·attr + 0.20·stock + 0.15·verify + 0.15·prox + 0.10·resp
        </div>
        <div className="flex items-center gap-1.5 text-[#D8CBB8] font-bold">
          <ShieldAlert className="w-3.5 h-3.5" />
          Human engineer approval required for non-exact or critical replacements
        </div>
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
          Running 7-stage hybrid matching pipeline...
        </div>
      ) : (
        <div className="space-y-4">
          {/* Eligible Ranked Candidates */}
          <div className="space-y-3">
            {(matchData?.ranked || []).map((item, idx) => {
              const badge = MATCH_BADGES[item.match_type] || MATCH_BADGES.possible_alternative;
              const isOpen = expandedId === item.listing_id;
              return (
                <div
                  key={item.listing_id}
                  className="kpi-card p-5 transition"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-slate-900 text-white font-bold text-sm flex items-center justify-center shrink-0">
                        #{idx + 1}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm font-bold text-slate-900">{item.canonical_name}</h4>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badge.cls}`}>
                            {badge.label}
                          </span>
                          {item.freshness_status === 'stale' && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" /> Stale ({Math.round(item.age_days)}d)
                            </span>
                          )}
                          {item.quantity_status === 'partial_stock' && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                              Partial stock: {item.quantity}/{item.requested_quantity}
                            </span>
                          )}
                        </div>
                        {item.dimensions && (
                          <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-[10px]">
                            <span className="px-2 py-0.5 rounded-full bg-white/80 border border-[#1D1B18]/10 text-[#3F3931]">
                              <strong>Identity:</strong> {item.dimensions.identity?.status?.replace(/_/g, ' ')}
                              {item.dimensions.identity?.manufacturer_match === 'mismatch' ? ' (mfg diff)' : ''}
                            </span>
                            <span className={`px-2 py-0.5 rounded-full border ${
                              item.dimensions.compatibility?.status === 'verified_specs'
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : 'bg-amber-50 border-amber-200 text-amber-900'
                            }`}>
                              <strong>Compat:</strong> {item.dimensions.compatibility?.status?.replace(/_/g, ' ')}
                            </span>
                            <span className={`px-2 py-0.5 rounded-full border ${
                              item.dimensions.condition?.status === 'mismatch'
                                ? 'bg-rose-50 border-rose-200 text-rose-800'
                                : 'bg-white/80 border-[#1D1B18]/10 text-[#3F3931]'
                            }`}>
                              <strong>Cond:</strong> {item.dimensions.condition?.offered}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-white/80 border border-[#1D1B18]/10 text-[#3F3931]">
                              <strong>Qty:</strong> {item.dimensions.quantity?.available}/{item.dimensions.quantity?.requested}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-white/80 border border-[#1D1B18]/10 text-[#3F3931]">
                              <strong>Freshness:</strong> {item.dimensions.freshness?.status}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-white/80 border border-[#1D1B18]/10 text-[#3F3931]">
                              <strong>Supplier:</strong> {item.dimensions.supplier_confirmation?.confirmed ? 'confirmed' : item.dimensions.supplier_confirmation?.verification_status}
                            </span>
                          </div>
                        )}
                        {item.match_type !== 'exact_match' && (
                          <div className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-900 bg-amber-50 border border-amber-300 rounded-lg px-2.5 py-1">
                            <ShieldAlert className="w-3.5 h-3.5 shrink-0 text-amber-700" />
                            Alternative candidate — engineer compatibility sign-off required before ordering
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-xs text-slate-500">
                          <span className="font-mono font-bold text-slate-700">{item.mpn}</span>
                          <span>{item.supplier_name}</span>
                          <span className="inline-flex items-center gap-1 text-slate-600">
                            <MapPin className="w-3 h-3 text-emerald-600" /> {item.distance_km} km ({item.supplier_cluster})
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <ShieldCheck className={`w-3.5 h-3.5 ${item.verification_status === 'verified' ? 'text-emerald-600' : 'text-amber-500'}`} />
                            {item.verification_status}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 shrink-0">
                      <div className="text-right">
                        <div className="text-[10px] uppercase font-bold text-[#6E6254]">RankScore</div>
                        <div className="text-2xl font-bold text-[#7D5A3B] leading-none tabular-nums">
                          {(item.rank_score * 100).toFixed(0)}<span className="text-xs text-[#8E8070]">/100</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] uppercase font-bold text-slate-400">Stock / Price</div>
                        <div className="text-sm font-bold text-slate-900">{item.quantity} pcs • {formatINR(item.unit_price)}</div>
                        <div className="text-[10px] text-slate-500">{CONDITION_LABELS[item.condition] || item.condition}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setExpandedId(isOpen ? null : item.listing_id)}
                          className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 transition"
                          title="Inspect match explanation"
                        >
                          {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </button>
                        <button
                          onClick={() => {
                            setEnquiryTarget(item);
                            setEnqQty(selectedRequest?.quantity || 1);
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#24211D] hover:bg-[#7D5A3B] text-[#F6F3EE] text-xs font-bold transition shadow-sm cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" /> Send Enquiry
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Expanded Explainability Panel */}
                  {isOpen && (
                    <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                      <div className="space-y-1.5">
                        <div className="font-bold text-slate-700">Score Components (0–100%)</div>
                        {Object.entries(item.explanation?.components || {}).map(([k, v]) => (
                          <div key={k} className="space-y-0.5">
                            <div className="flex justify-between text-[11px]">
                              <span className="text-slate-500 capitalize">{k.replace(/_/g, ' ')}</span>
                              <span className="font-bold text-slate-800">{Math.round(v * 100)}%</span>
                            </div>
                            <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                              <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${Math.round(v * 100)}%` }} />
                            </div>
                          </div>
                        ))}
                      </div>
                      <div className="space-y-2">
                        <div className="font-bold text-emerald-800 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Matched Evidence
                        </div>
                        <ul className="space-y-1 text-[11px] text-slate-600">
                          {(item.explanation?.matched_fields || []).map((m, i) => (
                            <li key={i} className="px-2 py-1 rounded bg-emerald-50 border border-emerald-100">{m}</li>
                          ))}
                        </ul>
                        {item.explanation?.missing_fields?.length > 0 && (
                          <div className="text-[11px] text-amber-700">
                            <strong>Missing:</strong> {item.explanation.missing_fields.join(', ')}
                          </div>
                        )}
                      </div>
                      <div className="space-y-2">
                        <div className="font-bold text-slate-700 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-amber-500" /> Freshness & Warnings
                        </div>
                        {(item.explanation?.warnings || []).length === 0 ? (
                          <div className="px-2.5 py-2 rounded-lg bg-emerald-50 text-emerald-700 text-[11px]">
                            No warnings — recently confirmed stock ({item.age_days}d ago).
                          </div>
                        ) : (
                          <ul className="space-y-1 text-[11px]">
                            {item.explanation.warnings.map((w, i) => (
                              <li key={i} className="px-2.5 py-1.5 rounded bg-amber-50 border border-amber-200 text-amber-800">{w}</li>
                            ))}
                          </ul>
                        )}
                        <div className="text-[10px] text-slate-400">
                          Bin: <span className="font-mono font-bold text-slate-600">{item.bin_location}</span> • Warranty: {item.warranty_months}m
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {(matchData?.ranked || []).length === 0 && (
              <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-8 text-center text-sm text-slate-500">
                No eligible compatible stock passed hard filters. Check excluded items below or submit more specs.
              </div>
            )}
          </div>

          {/* Excluded / Hard-Filter Blocked Candidates */}
          {(matchData?.excluded_or_review || []).length > 0 && (
            <div className="pt-2">
              <button
                onClick={() => setShowExcluded((v) => !v)}
                className="flex items-center gap-2 text-xs font-bold text-rose-700 mb-2"
              >
                <XCircle className="w-4 h-4" />
                {showExcluded ? 'Hide' : 'Show'} Excluded / Hard-Filter Blocked ({matchData.excluded_or_review.length})
              </button>
              {showExcluded && (
                <div className="space-y-2">
                  {matchData.excluded_or_review.map((ex) => (
                    <div key={ex.listing_id} className="bg-rose-50/60 border border-rose-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-rose-900 flex items-center gap-2">
                          <Package className="w-3.5 h-3.5" /> {ex.canonical_name} <span className="font-mono">({ex.mpn})</span>
                        </div>
                        <div className="text-[11px] text-rose-700 mt-0.5">
                          {(ex.explanation?.conflicts || []).join(' • ')}
                        </div>
                      </div>
                      <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-white text-rose-700 border border-rose-300 shrink-0">
                        {ex.match_type.replace(/_/g, ' ')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Send Enquiry Modal */}
      {enquiryTarget && (
        <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSendEnquiry} className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Send Procurement Enquiry</h3>
              <button type="button" onClick={() => setEnquiryTarget(null)} className="text-xs text-slate-400 hover:text-slate-700">Close</button>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <div className="font-bold text-slate-800">{enquiryTarget.canonical_name}</div>
              <div className="text-slate-500 mt-0.5">Supplier: {enquiryTarget.supplier_name} • {enquiryTarget.distance_km} km</div>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Quantity Required</label>
              <input
                type="number"
                min={1}
                max={Math.max(1, enquiryTarget.quantity)}
                value={enqQty}
                onChange={(e) => setEnqQty(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Message / Delivery Note</label>
              <textarea
                rows={3}
                value={enqMsg}
                onChange={(e) => setEnqMsg(e.target.value)}
                placeholder="Confirm current shelf stock, batch warranty, and earliest dispatch window..."
                className="w-full rounded-xl border border-slate-200 p-2.5 text-xs focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEnquiryTarget(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600">
                Cancel
              </button>
              <button type="submit" disabled={sending} className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition">
                {sending ? 'Sending...' : 'Send Enquiry'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

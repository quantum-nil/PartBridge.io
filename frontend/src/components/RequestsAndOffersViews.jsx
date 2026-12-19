import React from 'react';
import {
  ClipboardList, MessageSquare, CheckCircle2, XCircle, ArrowRight, Clock, MapPin
} from 'lucide-react';
import { api, formatINR, URGENCY_STYLES, formatDateShort } from '../lib/api';

export function RequestsView({ requests, onSelectRequest, onRefresh }) {
  async function updateStatus(id, status) {
    await api.updateRequestStatus(id, status);
    onRefresh();
  }

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <ClipboardList className="w-5 h-5 text-emerald-700" />
          <div>
            <h3 className="text-sm font-bold text-slate-900">Buyer Request Queue</h3>
            <p className="text-[11px] text-slate-500">Ordered by urgency (production-stopped first)</p>
          </div>
        </div>
        <span className="text-xs font-bold text-slate-500">{requests.length} total requests</span>
      </div>

      <div className="space-y-3">
        {requests.map((r) => {
          const u = URGENCY_STYLES[r.urgency] || URGENCY_STYLES.medium;
          return (
            <div key={r.id} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${u.cls}`}>{u.label}</span>
                  <span className="text-[10px] font-mono font-bold text-slate-500">{r.id}</span>
                  <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">{r.status}</span>
                </div>
                <h4 className="text-sm font-bold text-slate-900">{r.title}</h4>
                <p className="text-xs text-slate-500 line-clamp-2">{r.free_text}</p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 pt-1">
                  <span className="font-mono font-bold text-slate-700">MPN: {r.mpn || 'Unknown'}</span>
                  <span>Qty: <strong>{r.quantity}</strong></span>
                  <span className="inline-flex items-center gap-1"><MapPin className="w-3 h-3 text-emerald-600" /> {r.delivery_cluster}</span>
                  <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" /> Needed: {formatDateShort(r.needed_by)}</span>
                  <span className="text-violet-700 font-bold">{r.offer_count || 0} offer(s)</span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <select
                  value={r.status}
                  onChange={(e) => updateStatus(r.id, e.target.value)}
                  className="text-xs font-bold border border-slate-200 rounded-xl px-2.5 py-2 bg-slate-50"
                >
                  <option value="open">Open</option>
                  <option value="matched">Matched</option>
                  <option value="enquired">Enquired</option>
                  <option value="progressing">Progressing</option>
                  <option value="fulfilled">Fulfilled</option>
                  <option value="closed">Closed</option>
                </select>
                <button
                  onClick={() => onSelectRequest(r)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition"
                >
                  Match Engine <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function OffersView({ offers, role, onRefresh }) {
  async function handleAction(id, status) {
    await api.updateOffer(id, {
      status,
      actor_role: role,
      message: status === 'quoted' ? 'Stock confirmed on shelf. Ready for dispatch.' : undefined,
      buyer_note: status === 'accepted' ? 'Accepted for procurement PO.' : undefined,
    });
    onRefresh();
  }

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <MessageSquare className="w-5 h-5 text-violet-600" />
          <div>
            <h3 className="text-sm font-bold text-slate-900">Enquiries & Supplier Quotes</h3>
            <p className="text-[11px] text-slate-500">End-to-end offer lifecycle from enquiry to dispatch completion</p>
          </div>
        </div>
        <span className="text-xs font-bold text-slate-500">{offers.length} records</span>
      </div>

      <div className="grid grid-cols-1 gap-3">
        {offers.map((o) => (
          <div key={o.id} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-mono font-bold text-slate-400">{o.id}</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                  o.status === 'accepted' || o.status === 'completed'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : o.status === 'rejected'
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : o.status === 'quoted'
                    ? 'bg-sky-50 text-sky-700 border-sky-200'
                    : 'bg-amber-50 text-amber-700 border-amber-200'
                }`}>
                  {o.status.replace('_', ' ')}
                </span>
              </div>
              <div className="text-sm font-bold text-slate-900">{o.canonical_name} <span className="font-mono text-xs text-slate-500">({o.mpn})</span></div>
              <div className="text-xs text-slate-500">
                Request: <strong>{o.request_title}</strong> • Supplier: <strong>{o.supplier_name}</strong> ({o.cluster})
              </div>
              <div className="text-xs text-slate-700 pt-1">
                Qty: <strong>{o.quantity_offered}</strong> • Quote: <strong>{formatINR(o.price_optional)}/unit</strong> • Lead time: <strong>{o.lead_time_hours}h</strong>
              </div>
              {o.message && <div className="text-[11px] text-slate-500 italic">"{o.message}"</div>}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {o.status === 'enquiry_sent' && (
                <>
                  <button onClick={() => handleAction(o.id, 'quoted')} className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Confirm & Quote
                  </button>
                  <button onClick={() => handleAction(o.id, 'rejected')} className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-bold">
                    <XCircle className="w-3.5 h-3.5" /> Reject
                  </button>
                </>
              )}
              {o.status === 'quoted' && (
                <button onClick={() => handleAction(o.id, 'accepted')} className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Accept Offer
                </button>
              )}
              {o.status === 'accepted' && (
                <button onClick={() => handleAction(o.id, 'completed')} className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold">
                  Mark Fulfilled
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

import { useWorkspace } from '../lib/WorkspaceContext';
import React from 'react';
import SmartSearchInput from './SmartSearchInput';
import {
  ClipboardList, MessageSquare, CheckCircle2, XCircle, ArrowRight, Clock, MapPin, Download, Search
} from 'lucide-react';
import { formatINR, formatDateShort } from '../lib/api';

const URGENCY_LUXURY = {
  production_stopped: { label: 'Production Stopped', cls: 'bg-[#7A2E2E]/10 text-[#6B2323] border-[#7A2E2E]/25' },
  high: { label: 'High Priority', cls: 'bg-[#7D5A3B]/12 text-[#6B4A2E] border-[#7D5A3B]/30' },
  medium: { label: 'Medium', cls: 'bg-[#1D1B18]/[0.06] text-[#3A352E] border-[#1D1B18]/12' },
  low: { label: 'Low', cls: 'bg-white/60 text-[#6E6254] border-[#1D1B18]/10' },
};

export function RequestsView({ requests, role, onSelectRequest, onRefresh }) {
  const { api } = useWorkspace();
  const [reviews, setReviews] = React.useState([]);
  const [reviewError, setReviewError] = React.useState('');
  React.useEffect(() => {
    if (role !== 'admin') return;
    let active = true;
    api.getRequestReviews().then((rows) => { if (active) { setReviews(rows); setReviewError(''); } })
      .catch((error) => { if (active) setReviewError(error.message); });
    return () => { active = false; };
  }, [api, role, requests]);
  const [search, setSearch] = React.useState('');
  const [urgencyFilter, setUrgencyFilter] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('');
  async function updateStatus(id, status) {
    await api.updateRequestStatus(id, status);
    onRefresh();
  }

  const filteredRequests = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return (requests || []).filter((r) => {
      if (urgencyFilter && r.urgency !== urgencyFilter) return false;
      if (statusFilter && r.status !== statusFilter) return false;
      if (q) {
        const hay = `${r.title} ${r.mpn || ''} ${r.free_text || ''} ${r.delivery_cluster || ''} ${r.buyer_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [requests, search, urgencyFilter, statusFilter]);

  return (
    <div className="space-y-5">
      <div className="surface-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#24211D] text-[#D8CBB8] flex items-center justify-center shrink-0">
            <ClipboardList className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-[15px] font-bold text-[#1D1B18]">Buyer Request Queue</h3>
            <p className="text-xs text-[#6E6254]">Ordered by operational urgency (production-stopped prioritized)</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <a
            href={api.requestsExportUrl()}
            download
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#1D1B18]/15 bg-white/75 hover:bg-white text-[11px] font-bold text-[#24211D]"
          >
            <Download className="w-3.5 h-3.5 text-[#7D5A3B]" /> Export CSV
          </a>
          <span className="text-[11px] font-bold px-3.5 py-1.5 rounded-full bg-[#1D1B18]/[0.06] text-[#24211D] tabular-nums">
            {filteredRequests.length} / {requests.length} requests
          </span>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="surface-card p-3.5 flex flex-wrap items-center gap-2.5">
        <SmartSearchInput
          value={search}
          onChange={setSearch}
          entityType="request"
          placeholder="Smart search request, MPN, cluster..."
          className="flex-1 min-w-[220px] max-w-sm"
        />
        <select
          value={urgencyFilter}
          onChange={(e) => setUrgencyFilter(e.target.value)}
          className="px-3 py-2 rounded-full border border-[#1D1B18]/12 text-xs bg-white/75 font-bold text-[#2E2923]"
        >
          <option value="">All Urgencies</option>
          <option value="production_stopped">Production Stopped</option>
          <option value="high">High Priority</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-full border border-[#1D1B18]/12 text-xs bg-white/75 font-bold text-[#2E2923]"
        >
          <option value="">All Statuses</option>
          <option value="open">Open</option>
          <option value="matched">Matched</option>
          <option value="enquired">Enquired</option>
          <option value="progressing">Progressing</option>
          <option value="fulfilled">Fulfilled</option>
          <option value="closed">Closed</option>
        </select>
      </div>

      {reviewError && <p role="alert" className="text-xs text-red-700">Could not load seller reviews: {reviewError}</p>}
      <div className="space-y-3.5">
        {filteredRequests.map((r) => {
          const u = URGENCY_LUXURY[r.urgency] || URGENCY_LUXURY.medium;
          return (
            <div key={r.id} className="kpi-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${u.cls}`}>{u.label}</span>
                  <span className="text-[10px] font-mono font-bold text-[#6E6254]">{r.id}</span>
                  <span className="text-[10px] uppercase font-bold px-2.5 py-0.5 rounded-full bg-[#1D1B18]/[0.06] text-[#2E2923]">{r.status}</span>
                </div>
                <h4 className="text-[15px] font-bold text-[#1D1B18]">{r.title}</h4>
                <p className="text-xs text-[#5C5347] line-clamp-2 leading-relaxed">{r.free_text}</p>
                {role === 'admin' && reviews.filter((v) => v.request_id === r.id).map((v) => (
                  <div key={v.supplier_org_id} className="rounded-xl bg-white/60 px-3 py-2 text-xs text-[#5C5347]">
                    <strong>{v.supplier_name}</strong>  {v.status}
                    {v.note && <p>{v.note}</p>}
                  </div>
                ))}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#6E6254] pt-1">
                  <span>Buyer: <strong>{r.buyer_name || "Unknown"}</strong></span>
                  <span className="font-mono font-bold text-[#24211D]">MPN: {r.mpn || 'Unknown'}</span>
                  <span>Qty: <strong className="text-[#1D1B18] tabular-nums">{r.quantity}</strong></span>
                  <span className="inline-flex items-center gap-1"><MapPin className="w-3 h-3 text-[#7D5A3B]" /> {r.delivery_cluster}</span>
                  <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3 text-[#7D5A3B]" /> Needed: {formatDateShort(r.needed_by)}</span>
                  <span className="text-[#7D5A3B] font-bold">{r.offer_count || 0} offer(s)</span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <select
                  value={r.status}
                  onChange={(e) => updateStatus(r.id, e.target.value)}
                  className="text-xs font-bold border border-[#1D1B18]/15 rounded-full px-3.5 py-2 bg-white/75 text-[#24211D] focus:outline-none focus:border-[#7D5A3B] cursor-pointer"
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
                  className="luxury-dark-glass inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold hover:scale-[1.02] transition cursor-pointer"
                >
                  Match Engine <ArrowRight className="w-3.5 h-3.5 text-[#D8CBB8]" />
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
  const { api } = useWorkspace();
  const [shipments, setShipments] = React.useState([]);
  const [statusFilter, setStatusFilter] = React.useState('');

  React.useEffect(() => {
    api.getShipments().then(setShipments).catch(() => {});
  }, [offers]);

  const filteredOffers = React.useMemo(() => {
    if (!statusFilter) return offers || [];
    return (offers || []).filter((o) => o.status === statusFilter);
  }, [offers, statusFilter]);

  async function handleAction(id, status) {
    await api.updateOffer(id, {
      status,
      actor_role: role,
      message: status === 'quoted' ? 'Stock confirmed on shelf. Ready for dispatch.' : undefined,
      buyer_note: status === 'accepted' ? 'Accepted for procurement PO.' : undefined,
    });
    onRefresh();
  }

  async function handleCreateShipment(offerId) {
    await api.createShipment(offerId, { carrier: 'MIDC Express Cargo', eta_hours: 6, notes: 'Dispatched from verified warehouse bay.' });
    setShipments(await api.getShipments());
    onRefresh();
  }

  async function handleAdvanceShipment(shpId, status) {
    await api.updateShipment(shpId, { status });
    setShipments(await api.getShipments());
    onRefresh();
  }

  return (
    <div className="space-y-5">
      <div className="surface-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#24211D] text-[#D8CBB8] flex items-center justify-center shrink-0">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-[15px] font-bold text-[#1D1B18]">Enquiries & Supplier Quotes</h3>
            <p className="text-xs text-[#6E6254]">End-to-end offer lifecycle from enquiry to dispatch completion</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 rounded-full border border-[#1D1B18]/15 bg-white/75 text-[11px] font-bold text-[#24211D]"
          >
            <option value="">All Stages</option>
            <option value="enquiry_sent">Enquiry Sent</option>
            <option value="quoted">Quoted</option>
            <option value="accepted">Accepted</option>
            <option value="completed">Completed</option>
            <option value="rejected">Rejected</option>
          </select>
          <a
            href={api.offersExportUrl()}
            download
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#1D1B18]/15 bg-white/75 hover:bg-white text-[11px] font-bold text-[#24211D]"
          >
            <Download className="w-3.5 h-3.5 text-[#7D5A3B]" /> Export CSV
          </a>
          <span className="text-[11px] font-bold px-3.5 py-1.5 rounded-full bg-[#1D1B18]/[0.06] text-[#24211D] tabular-nums">
            {filteredOffers.length} / {offers.length}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3.5">
        {filteredOffers.map((o) => (
          <div key={o.id} className="kpi-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-mono font-bold text-[#6E6254]">{o.id}</span>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                  o.status === 'accepted' || o.status === 'completed'
                    ? 'bg-[#24211D] text-[#F6F3EE] border-[#24211D]'
                    : o.status === 'rejected'
                    ? 'bg-[#7A2E2E]/10 text-[#6B2323] border-[#7A2E2E]/25'
                    : o.status === 'quoted'
                    ? 'bg-[#7D5A3B]/15 text-[#5E4126] border-[#7D5A3B]/30'
                    : 'bg-white/75 text-[#3A352E] border-[#1D1B18]/15'
                }`}>
                  {o.status.replace('_', ' ')}
                </span>
              </div>
              <div className="text-[15px] font-bold text-[#1D1B18]">
                {o.canonical_name} <span className="font-mono text-xs text-[#6E6254]">({o.mpn})</span>
              </div>
              <div className="text-xs text-[#5C5347]">
                Request: <strong className="text-[#1D1B18]">{o.request_title}</strong> • Supplier: <strong className="text-[#1D1B18]">{o.supplier_name}</strong> ({o.cluster})
              </div>
              <div className="text-xs text-[#3D372F] pt-0.5 tabular-nums">
                Qty: <strong>{o.quantity_offered}</strong> • Quote: <strong>{formatINR(o.price_optional)}/unit</strong> • Lead time: <strong>{o.lead_time_hours}h</strong>
              </div>
              {o.message && <div className="text-[11px] text-[#6E6254] italic">"{o.message}"</div>}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {o.status === 'enquiry_sent' && (role === 'supplier' || role === 'admin') ? (
                <>
                  <button onClick={() => handleAction(o.id, 'quoted')} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#24211D] hover:bg-[#7D5A3B] text-[#F6F3EE] text-xs font-bold transition cursor-pointer">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Confirm & Quote
                  </button>
                  <button onClick={() => handleAction(o.id, 'rejected')} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#7A2E2E]/30 text-[#6B2323] hover:bg-[#7A2E2E]/10 text-xs font-bold transition cursor-pointer">
                    <XCircle className="w-3.5 h-3.5" /> Reject
                  </button>
                </>
              ) : o.status === 'enquiry_sent' ? (
                <span className="px-3 py-1.5 rounded-full bg-white/70 border border-[#1D1B18]/12 text-[11px] font-bold text-[#6E6254]">
                  Awaiting supplier quote
                </span>
              ) : null}

              {o.status === 'quoted' && (role === 'buyer' || role === 'admin') ? (
                <>
                  <button onClick={() => handleAction(o.id, 'accepted')} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#24211D] hover:bg-[#7D5A3B] text-[#F6F3EE] text-xs font-bold transition cursor-pointer">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Accept Offer
                  </button>
                  <button onClick={() => handleAction(o.id, 'rejected')} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#7A2E2E]/30 text-[#6B2323] hover:bg-[#7A2E2E]/10 text-xs font-bold transition cursor-pointer">
                    <XCircle className="w-3.5 h-3.5" /> Decline
                  </button>
                </>
              ) : o.status === 'quoted' ? (
                <span className="px-3 py-1.5 rounded-full bg-white/70 border border-[#1D1B18]/12 text-[11px] font-bold text-[#6E6254]">
                  Awaiting buyer acceptance
                </span>
              ) : null}

              {o.status === 'accepted' && (
                <>
                  {(role === 'supplier' || role === 'admin') && (
                    <button onClick={() => handleCreateShipment(o.id)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#24211D] hover:bg-[#7D5A3B] text-[#F6F3EE] text-xs font-bold transition cursor-pointer">
                      Dispatch Shipment
                    </button>
                  )}
                  {(role === 'buyer' || role === 'admin') && (
                    <button onClick={() => handleAction(o.id, 'completed')} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#7D5A3B] hover:bg-[#24211D] text-[#F6F3EE] text-xs font-bold transition cursor-pointer">
                      Mark Fulfilled
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        ))}
        {filteredOffers.length === 0 && (
          <div className="surface-card p-8 text-center text-xs text-[#6E6254]">
            No enquiries or quotes match this stage filter. Run a match or send an enquiry from AI Scan to start a quote lifecycle.
          </div>
        )}
      </div>

      {/* Logistics & Shipment Tracking (P2) */}
      {shipments.length > 0 && (
        <div className="surface-card p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#1D1B18]">Active Logistics & Dispatch Tracking</h3>
          <div className="space-y-2.5">
            {shipments.map((s) => (
              <div key={s.id} className="p-3.5 rounded-2xl bg-white/75 border border-white flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-bold text-[#1D1B18]">{s.tracking_code} • {s.carrier}</div>
                  <div className="text-[11px] text-[#6E6254]">{s.request_title} → {s.delivery_cluster} (ETA {s.eta_hours}h)</div>
                </div>
                <select
                  value={s.status}
                  onChange={(e) => handleAdvanceShipment(s.id, e.target.value)}
                  className="rounded-full border border-[#1D1B18]/15 bg-white px-3 py-1 font-bold text-[11px]"
                >
                  <option value="label_created">label_created</option>
                  <option value="picked_up">picked_up</option>
                  <option value="in_transit">in_transit</option>
                  <option value="out_for_delivery">out_for_delivery</option>
                  <option value="delivered">delivered</option>
                </select>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

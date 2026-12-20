import React, { useEffect, useState } from 'react';
import { ClipboardList, ArrowRight } from 'lucide-react';
import { useWorkspace } from '../lib/WorkspaceContext';
import { formatDateShort } from '../lib/api';

const inputClass = 'rounded-xl border border-[#1D1B18]/15 bg-white/80 px-3 py-2 text-xs text-[#24211D]';
const buttonClass = 'luxury-dark-glass rounded-full px-4 py-2 text-xs font-bold';

export default function SellerRequestQueue({ requests, inventory, organisations, offers, demo, session, onRefresh }) {
  const { api } = useWorkspace();
  const suppliers = organisations.filter((o) => ['supplier_dealer', 'repair_shop'].includes(o.type));
  const [supplierId, setSupplierId] = useState('');
  const [reviews, setReviews] = useState([]);
  const [selected, setSelected] = useState('');
  const [note, setNote] = useState('');
  const [listingId, setListingId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [price, setPrice] = useState('');
  const [hours, setHours] = useState(24);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showClosed, setShowClosed] = useState(false);

  useEffect(() => {
    if (!supplierId && suppliers.length) {
      const match = session && suppliers.find((o) =>
        o.id === session.org_id || o.legal_name === session.org ||
        (o.contact_email && o.contact_email.toLowerCase() === session.email?.toLowerCase()));
      setSupplierId((match || suppliers[0]).id);
    }
  }, [supplierId, suppliers, session]);

  useEffect(() => {
    let active = true;
    api.getRequestReviews().then((rows) => { if (active) setReviews(rows); })
      .catch((e) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [api, requests]);

  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  function matchingListings(request) {
    const reqMpn = norm(request.mpn);
    const reqCat = String(request.category || '').toLowerCase();
    const enquiryListingIds = new Set(
      (offers || [])
        .filter((o) => o.request_id === request.id && o.supplier_org_id === supplierId)
        .map((o) => o.listing_id)
    );
    return inventory.filter((l) => {
      if (l.supplier_org_id !== supplierId || Number(l.quantity) <= 0) return false;
      if (enquiryListingIds.has(l.id)) return true;
      if (request.part_id && l.part_id === request.part_id) return true;
      if (reqMpn && norm(l.mpn) === reqMpn) return true;
      return Boolean(reqCat && String(l.category || '').toLowerCase() === reqCat && !reqMpn);
    });
  }

  function openReview(request) {
    const existing = reviews.find((v) => v.request_id === request.id && v.supplier_org_id === supplierId);
    const listing = matchingListings(request)[0];
    setSelected(request.id);
    setNote(existing?.note || '');
    setListingId(listing?.id || '');
    setQuantity(Math.max(1, Math.min(request.quantity || 1, listing?.quantity || 1)));
    setPrice(listing?.unit_price ?? '');
    setHours(24);
    setError('');
  }

  async function save(request, status) {
    setError('');
    setBusy(true);
    try {
      let offerId = null;
      if (status === 'quoted') {
        const listing = matchingListings(request).find((l) => l.id === listingId);
        if (!listing || !Number.isInteger(Number(quantity)) || Number(quantity) < 1 ||
            Number(quantity) > Number(listing.quantity) || price === '' || Number(price) < 0 ||
            !Number.isInteger(Number(hours)) || Number(hours) < 0) {
          throw new Error('Choose a matching listing and enter a valid quantity, price and lead time.');
        }
        const existing = offers.find((o) => o.request_id === request.id && o.supplier_org_id === supplierId && o.listing_id === listingId && ['enquiry_sent', 'quoted'].includes(o.status));
        if (existing) {
          const updated = await api.updateOffer(existing.id, { status: 'quoted', quantity_offered: Number(quantity), price_optional: Number(price),
            lead_time_hours: Number(hours), message: note, actor_role: 'supplier' });
          offerId = updated.id;
        } else {
          const offer = await api.createOffer(request.id, { listing_id: listingId, quantity_offered: Number(quantity),
            price_optional: Number(price), lead_time_hours: Number(hours), message: note, status: 'quoted' });
          offerId = offer.id;
        }
      }
      await api.saveRequestReview(request.id, supplierId, { status, note, offer_id: offerId });
      setReviews(await api.getRequestReviews());
      await onRefresh();
      setSelected('');
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  const visible = requests.filter((r) => showClosed || !['fulfilled', 'closed'].includes(r.status));
  return (
    <div className="space-y-4">
      <div className="surface-card p-5 space-y-3">
        <div className="flex items-center gap-3">
          <ClipboardList className="w-5 h-5 text-[#7D5A3B]" />
          <div><h3 className="font-bold text-[#1D1B18]">Buyer Request Queue</h3>
            <p className="text-xs text-[#6E6254]">Review buyer requirements, record a response or send a quote.</p></div>
        </div>
        <label className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#5C5347]">
          Supplier workspace
          <select className={inputClass} value={supplierId} onChange={(e) => { setSupplierId(e.target.value); setSelected(''); setError(''); }}>
            {!supplierId && <option value="">Select supplier workspace</option>}
            {suppliers.map((o) => <option key={o.id} value={o.id}>{o.legal_name}</option>)}
          </select>
        </label>
        <button className={inputClass} onClick={onRefresh}>Refresh requests</button>
        <label className="text-xs text-[#5C5347]"><input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} /> Include closed requests</label>
      </div>
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
      {!visible.length && <div className="surface-card p-5 text-xs">No buyer requests available.</div>}
      {visible.map((r) => {
        const review = reviews.find((v) => v.request_id === r.id && v.supplier_org_id === supplierId);
        const listings = matchingListings(r);
        return <div key={r.id} className="kpi-card p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><p className="text-[10px] font-bold text-[#7D5A3B]">{r.id} · {r.urgency} · {r.status}</p>
              <h4 className="font-bold text-[#1D1B18]">{r.title}</h4></div>
            <button className={buttonClass} disabled={!supplierId} onClick={() => openReview(r)}>Review request <ArrowRight className="inline w-3 h-3" /></button>
          </div>
          <p className="text-xs text-[#5C5347]">{r.free_text}</p>
          <p className="text-xs text-[#6E6254]">{r.buyer_name} · MPN {r.mpn || 'Unspecified'} · Qty {r.quantity} · {r.delivery_cluster} · Needed {formatDateShort(r.needed_by)}</p>
          {review && <p className="text-xs font-bold text-[#7D5A3B]">Your review · {review.status}{review.note ? ' · ' + review.note : ''}</p>}
          {selected === r.id && <div className="border-t border-[#1D1B18]/10 pt-3 space-y-3">
            <label className="block text-xs font-bold">Review note
              <textarea className={inputClass + ' block w-full mt-1'} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
            {listings.length ? <div className="flex flex-wrap gap-2">
              <label className="text-xs">Listing
                <select className={inputClass + ' block'} value={listingId} onChange={(e) => {
                  const l = listings.find((item) => item.id === e.target.value);
                  setListingId(e.target.value); setPrice(l?.unit_price ?? '');
                  setQuantity(Math.max(1, Math.min(r.quantity || 1, l?.quantity || 1)));
                }}>{listings.map((l) => <option key={l.id} value={l.id}>{l.canonical_name} ({l.quantity} available)</option>)}</select>
              </label>
              <label className="text-xs">Quantity<input type="number" min="1" className={inputClass + ' block w-20'} value={quantity} onChange={(e) => setQuantity(e.target.value)} /></label>
              <label className="text-xs">Unit price (INR)<input type="number" min="0" className={inputClass + ' block w-28'} value={price} onChange={(e) => setPrice(e.target.value)} /></label>
              <label className="text-xs">Lead hours<input type="number" min="0" className={inputClass + ' block w-20'} value={hours} onChange={(e) => setHours(e.target.value)} /></label>
            </div> : <p className="text-xs text-[#6E6254]">No matching in-stock listing for this supplier.</p>}
            <div className="flex flex-wrap gap-2">
              <button disabled={busy} className={buttonClass} onClick={() => save(r, 'reviewing')}>Save review</button>
              <button disabled={busy} className={buttonClass} onClick={() => save(r, 'declined')}>Decline</button>
              <button disabled={busy || !listings.length} className={buttonClass + ' disabled:opacity-50'} onClick={() => save(r, 'quoted')}>Send quote</button>
              <button className={inputClass} onClick={() => setSelected('')}>Cancel</button>
            </div>
          </div>}
        </div>;
      })}
    </div>
  );
}

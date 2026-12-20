import { useWorkspace } from '../lib/WorkspaceContext';
import React, { useState, useMemo } from 'react';
import SmartSearchInput from './SmartSearchInput';
import {
  Package, Plus, UploadCloud, CheckCircle2, AlertTriangle, Search,
  Download, X, QrCode, RefreshCw
} from 'lucide-react';
import { formatINR, CONDITION_LABELS } from '../lib/api';

const CSV_SAMPLE = `mpn,canonical_name,category,manufacturer,quantity,unit_price,condition,bin_location
6204-2RS,Deep Groove Ball Bearing 6204-2RS,Bearings,SKF,12,310,new_oem,R1-B09
30205,Tapered Roller Bearing 30205,Bearings,Timken,6,940,new_oem,R2-A08`;

export default function InventoryView({ inventory, globalSearch, onRefresh }) {
  const { api, session, demo } = useWorkspace();
  const [search, setSearch] = useState(globalSearch || '');
  const [catFilter, setCatFilter] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [showCSV, setShowCSV] = useState(false);
  const [csvText, setCsvText] = useState(CSV_SAMPLE);
  const [csvResult, setCsvResult] = useState(null);
  const [qrItem, setQrItem] = useState(null);
  const [form, setForm] = useState({
    mpn: '', canonical_name: '', category: 'Bearings', manufacturer: 'SKF',
    quantity: 5, unit_price: 550, condition: 'new_oem', bin_location: 'R3-B02',
    bore_mm: '', outer_diameter_mm: '', width_mm: '', is_private: false,
  });

  const categories = useMemo(() => [...new Set((inventory || []).map((i) => i.category))], [inventory]);

  const filtered = useMemo(() => {
    const q = (search || globalSearch || '').toLowerCase();
    return (inventory || []).filter((item) => {
      if (catFilter && item.category !== catFilter) return false;
      if (q) {
        const hay = `${item.canonical_name} ${item.mpn} ${item.manufacturer} ${item.supplier_name} ${item.cluster}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [inventory, search, globalSearch, catFilter]);

  async function handleConfirm(id) {
    await api.confirmInventory(id);
    onRefresh();
  }

  async function handleConfirmAllStale() {
    await api.confirmAllStale(14);
    onRefresh();
  }

  async function handleQtyDelta(item, delta) {
    const next = Math.max(0, item.quantity + delta);
    await api.updateInventory(item.id, { quantity: next });
    onRefresh();
  }

  async function handleAdd(e) {
    e.preventDefault();
    const attrs = {};
    if (form.bore_mm) attrs.bore_mm = form.bore_mm;
    if (form.outer_diameter_mm) attrs.outer_diameter_mm = form.outer_diameter_mm;
    if (form.width_mm) attrs.width_mm = form.width_mm;
    await api.createInventory({
      ...form,
      quantity: Number(form.quantity),
      unit_price: Number(form.unit_price),
      attributes: attrs,
    });
    setShowAdd(false);
    setForm({ mpn: '', canonical_name: '', category: 'Bearings', manufacturer: 'SKF', quantity: 5, unit_price: 550, condition: 'new_oem', bin_location: 'R3-B02', bore_mm: '', outer_diameter_mm: '', width_mm: '', is_private: false });
    onRefresh();
  }

  async function handleCSVImport() {
    const supplierOrgId = session?.org_id || (demo ? 'org-sup-1' : '');
    if (!supplierOrgId) {
      setCsvResult({ imported: 0, errors: ['Missing supplier organisation. Please sign in with a supplier account before importing CSV stock.'] });
      return;
    }
    const res = await api.importInventoryCSV(csvText, supplierOrgId);
    setCsvResult(res);
    onRefresh();
  }

  function downloadTemplate() {
    const blob = new Blob([CSV_SAMPLE], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'partbridge-inventory-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  const totalUnits = useMemo(() => (inventory || []).reduce((acc, i) => acc + (Number(i.quantity) || 0), 0), [inventory]);
  const freshCount = useMemo(() => (inventory || []).filter((i) => i.freshness_status === 'fresh' || i.freshness_status === 'recent').length, [inventory]);
  const staleCount = useMemo(() => (inventory || []).filter((i) => i.freshness_status === 'stale').length, [inventory]);
  const outCount = useMemo(() => (inventory || []).filter((i) => i.quantity === 0 || i.status === 'sold_out').length, [inventory]);

  return (
    <div className="space-y-5">
      {/* Inventory Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="kpi-card border-t-[3px] border-t-violet-500 px-4 py-3.5">
          <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Catalogued SKUs</div>
          <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{(inventory || []).length}</div>
          <div className="text-[11px] text-slate-500">{categories.length} industrial categories</div>
        </div>
        <div className="kpi-card border-t-[3px] border-t-emerald-500 px-4 py-3.5">
          <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Available Units</div>
          <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{totalUnits}</div>
          <div className="text-[11px] text-emerald-700 font-bold">{freshCount} fresh/recent listings</div>
        </div>
        <div className="kpi-card border-t-[3px] border-t-amber-500 px-4 py-3.5">
          <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Stale Listings</div>
          <div className="text-2xl font-bold text-amber-700 mt-1 tabular-nums">{staleCount}</div>
          <div className="text-[11px] text-slate-500">Older than 14 days</div>
        </div>
        <div className="kpi-card border-t-[3px] border-t-rose-500 px-4 py-3.5">
          <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Zero Stock</div>
          <div className="text-2xl font-bold text-rose-600 mt-1 tabular-nums">{outCount}</div>
          <div className="text-[11px] text-slate-500">Auto-excluded from matching</div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="surface-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <SmartSearchInput
            value={search}
            onChange={setSearch}
            entityType="part"
            placeholder="Smart search: d, g, dee, 620, MPN, bin..."
            className="flex-1 min-w-[220px] max-w-sm"
            inputClassName="rounded-xl border-slate-200 bg-white focus:border-emerald-500"
          />
          <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white font-bold text-slate-600">
            <option value="">All Categories</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {staleCount > 0 && (
            <button
              onClick={handleConfirmAllStale}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#7D5A3B] hover:bg-[#24211D] text-[#F6F3EE] text-xs font-bold transition cursor-pointer"
              title="Re-confirm all listings older than 14 days"
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> Confirm Stale ({staleCount})
            </button>
          )}
          <a
            href={api.inventoryExportUrl()}
            download
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#1D1B18]/15 bg-white/75 hover:bg-white text-[#24211D] text-xs font-bold"
          >
            <Download className="w-4 h-4 text-[#7D5A3B]" /> Export CSV
          </a>
          <button onClick={() => { setShowCSV(true); setCsvResult(null); }} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#1D1B18]/15 bg-white/75 hover:bg-white text-[#24211D] text-xs font-bold cursor-pointer">
            <UploadCloud className="w-4 h-4 text-[#7D5A3B]" /> Bulk CSV Import
          </button>
          <button onClick={() => setShowAdd(true)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#24211D] hover:bg-[#7D5A3B] text-[#F6F3EE] text-xs font-bold shadow-sm transition cursor-pointer">
            <Plus className="w-4 h-4" /> Add Listing
          </button>
        </div>
      </div>

      {/* Inventory Table */}
      <div className="surface-card overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
              <th className="p-3.5 font-bold">Part / MPN</th>
              <th className="p-3.5 font-bold">Supplier & Cluster</th>
              <th className="p-3.5 font-bold">Condition</th>
              <th className="p-3.5 font-bold">Qty</th>
              <th className="p-3.5 font-bold">Unit Price</th>
              <th className="p-3.5 font-bold">Freshness</th>
              <th className="p-3.5 font-bold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((item) => {
              const stale = item.freshness_status === 'stale';
              return (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="p-3.5">
                    <div className="font-bold text-slate-900 flex items-center gap-2">
                      <span>{item.canonical_name}</span>
                      {item.is_private && (
                        <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase bg-[#24211D] text-[#D8CBB8]">
                          Private
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono flex items-center gap-2 mt-0.5">
                      <span>{item.mpn}</span>
                      <span className="text-slate-300">•</span>
                      <span>Bin {item.bin_location}</span>
                    </div>
                  </td>
                  <td className="p-3.5">
                    <div className="font-bold text-slate-800">{item.supplier_name}</div>
                    <div className="text-[10px] text-slate-500">{item.cluster} • {item.verification_status}</div>
                  </td>
                  <td className="p-3.5">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                      {CONDITION_LABELS[item.condition] || item.condition}
                    </span>
                  </td>
                  <td className="p-3.5">
                    <div className="inline-flex items-center gap-1.5">
                      <button onClick={() => handleQtyDelta(item, -1)} className="w-5 h-5 rounded bg-slate-100 hover:bg-slate-200 font-bold">-</button>
                      <span className={`font-bold min-w-[24px] text-center ${item.quantity === 0 ? 'text-rose-600' : 'text-slate-900'}`}>{item.quantity}</span>
                      <button onClick={() => handleQtyDelta(item, 1)} className="w-5 h-5 rounded bg-slate-100 hover:bg-slate-200 font-bold">+</button>
                    </div>
                  </td>
                  <td className="p-3.5 font-bold text-slate-800">{formatINR(item.unit_price)}</td>
                  <td className="p-3.5">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      stale
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : item.freshness_status === 'aging'
                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    }`}>
                      {stale ? <AlertTriangle className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />}
                      {item.freshness_status} ({item.age_days}d)
                    </span>
                  </td>
                  <td className="p-3.5 text-right whitespace-nowrap space-x-1.5">
                    <button onClick={() => setQrItem(item)} title="Bin Tag / QR" className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600">
                      <QrCode className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => handleConfirm(item.id)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold">
                      <RefreshCw className="w-3 h-3" /> Confirm
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Add Listing Modal */}
      {showAdd && (
        <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form onSubmit={handleAdd} className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2"><Package className="w-4 h-4 text-emerald-700" /> Add Inventory Listing</h3>
              <button type="button" onClick={() => setShowAdd(false)} className="text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-600 mb-1">MPN *</label>
                <input required value={form.mpn} onChange={(e) => setForm({ ...form, mpn: e.target.value })} placeholder="6206-2RS" className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Manufacturer *</label>
                <input required value={form.manufacturer} onChange={(e) => setForm({ ...form, manufacturer: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
              </div>
              <div className="col-span-2">
                <label className="block font-bold text-slate-600 mb-1">Part Name *</label>
                <input required value={form.canonical_name} onChange={(e) => setForm({ ...form, canonical_name: e.target.value })} placeholder="Deep Groove Ball Bearing 6206-2RS" className="w-full rounded-xl border border-slate-200 px-3 py-2" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Category</label>
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full rounded-xl border border-slate-200 px-2.5 py-2 bg-white">
                  <option>Bearings</option><option>Seals & Gaskets</option><option>Motors & Drives</option>
                  <option>Electrical & Automation</option><option>Belts & Transmission</option><option>Hydraulics</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Condition</label>
                <select value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value })} className="w-full rounded-xl border border-slate-200 px-2.5 py-2 bg-white">
                  <option value="new_oem">New OEM</option><option value="new_aftermarket">Aftermarket</option>
                  <option value="refurbished">Refurbished</option><option value="reusable_inspected">Inspected Reusable</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Quantity</label>
                <input type="number" min={0} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Unit Price (INR)</label>
                <input type="number" value={form.unit_price} onChange={(e) => setForm({ ...form, unit_price: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Bin Location</label>
                <input value={form.bin_location} onChange={(e) => setForm({ ...form, bin_location: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Bore (mm, opt.)</label>
                <input value={form.bore_mm} onChange={(e) => setForm({ ...form, bore_mm: e.target.value })} placeholder="30" className="w-full rounded-xl border border-slate-200 px-3 py-2" />
              </div>
              <label className="col-span-2 flex items-center gap-2 pt-1 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={form.is_private}
                  onChange={(e) => setForm({ ...form, is_private: e.target.checked })}
                />
                <span><strong>Private Listing</strong> — Hide supplier identity & address until enquiry acceptance</span>
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold">Cancel</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold">Publish Listing</button>
            </div>
          </form>
        </div>
      )}

      {/* Bulk CSV Import Modal */}
      {showCSV && (
        <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-xl w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Bulk CSV Inventory Import</h3>
              <button onClick={() => setShowCSV(false)} className="text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
            </div>
            <button onClick={downloadTemplate} className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:underline">
              <Download className="w-3.5 h-3.5" /> Download CSV Template
            </button>
            <textarea rows={7} value={csvText} onChange={(e) => setCsvText(e.target.value)} className="w-full rounded-xl border border-slate-200 p-3 font-mono text-[11px]" />
            {csvResult && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                Imported <strong>{csvResult.imported_count}</strong> listing(s). Validation errors: <strong>{csvResult.error_count}</strong>.
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowCSV(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold">Close</button>
              <button onClick={handleCSVImport} className="px-5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold">Validate & Import</button>
            </div>
          </div>
        </div>
      )}

      {/* Bin / QR Preview Modal */}
      {qrItem && (
        <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-xs w-full p-5 text-center space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">PartBridge Rack Label</div>
            <div className="w-32 h-32 mx-auto rounded-xl bg-slate-900 text-white flex flex-col items-center justify-center p-3">
              <QrCode className="w-20 h-20" />
              <span className="text-[9px] font-mono mt-1">{qrItem.bin_location}</span>
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">{qrItem.mpn}</div>
              <div className="text-xs text-slate-500">{qrItem.canonical_name}</div>
              <div className="text-[11px] font-bold text-emerald-700 mt-1">{qrItem.quantity} pcs • {qrItem.cluster}</div>
            </div>
            <button onClick={() => setQrItem(null)} className="w-full py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold">Close</button>
          </div>
        </div>
      )}
    </div>
  );
}

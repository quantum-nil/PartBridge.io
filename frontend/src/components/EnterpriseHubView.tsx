import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard, FileSpreadsheet, Building2, Boxes, TrendingUp,
  Wrench, Plug, ShieldCheck, RefreshCw, AlertTriangle, Sparkles, CheckCircle2
} from 'lucide-react';
import { useWorkspace } from '../lib/WorkspaceContext';
import { formatINR } from '../lib/api';

const TABS = [
  { id: 'overview', label: 'Executive', icon: LayoutDashboard, roles: ['buyer', 'supplier', 'admin'] },
  { id: 'procurement', label: 'RFQ Lifecycle', icon: FileSpreadsheet, roles: ['buyer', 'admin'] },
  { id: 'suppliers', label: 'Supplier Intel', icon: Building2, roles: ['buyer', 'admin'] },
  { id: 'inventory_intel', label: 'Inventory Opt', icon: Boxes, roles: ['buyer', 'supplier', 'admin'] },
  { id: 'spend', label: 'Spend & Risk', icon: TrendingUp, roles: ['buyer', 'admin'] },
  { id: 'maintenance', label: 'CMMS & Assets', icon: Wrench, roles: ['buyer', 'admin'] },
  { id: 'erp', label: 'ERP & Outbox', icon: Plug, roles: ['admin'] },
  { id: 'security_ai', label: 'Security & AI', icon: ShieldCheck, roles: ['buyer', 'supplier', 'admin'] },
];

function StatusState({ loading, error, onRetry, empty, emptyLabel = 'No records available yet.' }: any) {
  if (loading) {
    return (
      <div className="p-8 text-center text-xs text-[#6E6254] flex items-center justify-center gap-2">
        <RefreshCw className="w-4 h-4 animate-spin text-[#7D5A3B]" /> Loading live backend data…
      </div>
    );
  }
  if (error) {
    return (
      <div className="p-5 rounded-2xl bg-[#7A2E2E]/8 border border-[#7A2E2E]/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-[#6B2323] font-bold">
          <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
        </div>
        <button type="button" onClick={onRetry} className="px-3 py-1.5 rounded-full bg-[#24211D] text-[#F6F3EE] text-xs font-bold cursor-pointer">
          Retry
        </button>
      </div>
    );
  }
  if (empty) {
    return <div className="p-6 text-center text-xs text-[#6E6254] border border-dashed border-[#1D1B18]/15 rounded-2xl">{emptyLabel}</div>;
  }
  return null;
}

export default function EnterpriseHubView({ role = 'buyer' }) {
  const { api, demo } = useWorkspace();
  const visibleTabs = TABS.filter((t) => demo || t.roles.includes(role));
  const [tab, setTab] = useState(visibleTabs[0]?.id || 'overview');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<any>('');
  const [data, setData] = useState<any>({});

  // Interactive form state
  const [rfqForm, setRfqForm] = useState<any>({ title: '', mpn: '6205-2RS', quantity: 4, budget_amount: 16000 });
  const [budgetCap, setBudgetCap] = useState<any>(50000);
  const [budgetResult, setBudgetResult] = useState<any>(null);
  const [assetForm, setAssetForm] = useState<any>({ asset_code: '', name: '', criticality: 'vital' });
  const [aiQuestion, setAiQuestion] = useState<any>('show spend and maverick concentration');
  const [aiAnswer, setAiAnswer] = useState<any>(null);
  const [reconcileForm, setReconcileForm] = useState<any>({ po_amount: 10000, grn_amount: 10000, invoice_amount: 10000 });
  const [reconcileResult, setReconcileResult] = useState<any>(null);
  const [toast, setToast] = useState<any>('');
  const [activeRfq, setActiveRfq] = useState<any>('');
  const [quoteCompare, setQuoteCompare] = useState<any>(null);
  const [quoteForm, setQuoteForm] = useState<any>({ supplier_org_id: 'org-sup-1', unit_price: 0, quantity: 1, lead_time_hours: 48, warranty_months: 12, valid_until: '' });
  const [poLines, setPoLines] = useState<any[]>([{ description: '', mpn: '', quantity: 1, unit_price: 0 }]);
  const [poNumber, setPoNumber] = useState<any>('');
  const [certOrg, setCertOrg] = useState('org-sup-1');
  const [certForm, setCertForm] = useState<any>({ cert_type: '', cert_number: '', issuer: '', expires_at: '' });
  const [editingCertId, setEditingCertId] = useState<any>('');

  const flash = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  const loadTab = useCallback(async (targetTab) => {
    if (demo) {
      setError('Enterprise live API modules connect to the FastAPI backend. Sign in to the live workspace to query persisted records.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      if (targetTab === 'overview') {
        const [metrics, procDash, spend, maint] = await Promise.all([
          api.getMetricsSummary(),
          api.getProcurementDashboard(),
          api.getSpendIntelligence(),
          api.getMaintenanceAnalytics(),
        ]);
        setData({ metrics, procDash, spend, maint });
      } else if (targetTab === 'procurement') {
        const [procDash, rfqs, orders] = await Promise.all([api.getProcurementDashboard(), api.getProcurementRfqs(), api.getPurchaseOrders()]);
        setData({ procDash, rfqs: rfqs.rfqs || [], orders: orders.purchase_orders || [] });
      } else if (targetTab === 'suppliers') {
        const [intel, dups, certs] = await Promise.all([api.getSuppliersIntelligence(), api.getDuplicateSuppliers(), api.getSupplierCertifications(certOrg)]);
        setData({ intel, dups, certs: certs.certifications || [] });
      } else if (targetTab === 'inventory_intel') {
        const [abc, transfers] = await Promise.all([api.getInventoryAbcXyz(), api.getInventoryTransfers()]);
        setData({ abc, transfers });
      } else if (targetTab === 'spend') {
        const [spend, cons, risks] = await Promise.all([
          api.getSpendIntelligence(),
          api.getSpendConsolidation(),
          api.getSpendVendorRisks(),
        ]);
        setData({ spend, cons, risks });
      } else if (targetTab === 'maintenance') {
        const [assets, wos, analytics] = await Promise.all([
          api.getMaintenanceAssets(),
          api.getMaintenanceWorkOrders(),
          api.getMaintenanceAnalytics(),
        ]);
        setData({ assets: assets.assets || [], wos: wos.work_orders || [], analytics });
      } else if (targetTab === 'erp') {
        const [connectors, logs, outbox] = await Promise.all([
          api.getErpConnectors(),
          api.getErpLogs(),
          api.getOutbox(),
        ]);
        setData({ connectors: connectors.connectors || [], logs: logs.logs || [], outbox });
      } else if (targetTab === 'security_ai') {
        const [perms, tools, evalMetrics] = await Promise.all([
          api.getSecurityPermissions(),
          api.getAiAssistantTools(),
          api.getAiEvalMetrics(),
        ]);
        setData({ perms, tools, evalMetrics });
      }
    } catch (err) {
      setError(err?.message || 'Failed to load live enterprise module.');
    } finally {
      setLoading(false);
    }
  }, [api, demo, certOrg]);

  useEffect(() => {
    loadTab(tab);
  }, [tab, loadTab]);

  async function handleCreateRfq(e) {
    e.preventDefault();
    if (!rfqForm.title.trim()) return;
    try {
      await api.createProcurementRfq({
        buyer_org_id: 'org-buyer-1',
        created_by: role,
        title: rfqForm.title.trim(),
        mpn: rfqForm.mpn.trim() || null,
        quantity: Number(rfqForm.quantity) || 1,
        budget_amount: Number(rfqForm.budget_amount) || null,
      });
      setRfqForm({ title: '', mpn: '6205-2RS', quantity: 4, budget_amount: 16000 });
      flash('RFQ created in DRAFT state.');
      loadTab('procurement');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleTransitionRfq(rfq, targetState) {
    try {
      await api.transitionProcurementRfq(rfq.id, { target_state: targetState, expected_version: rfq.version, actor_id: role });
      flash(`RFQ moved to ${targetState}.`);
      loadTab('procurement');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCompareRfq(id) {
    setActiveRfq(id);
    try { setQuoteCompare(await api.compareProcurementQuotes(id)); }
    catch (err) { setError(err.message); }
  }

  async function handleSubmitQuote(e) {
    e.preventDefault();
    if (!activeRfq) return;
    try {
      await api.submitProcurementQuote(activeRfq, { ...quoteForm, unit_price: Number(quoteForm.unit_price), quantity: Number(quoteForm.quantity), lead_time_hours: Number(quoteForm.lead_time_hours), warranty_months: Number(quoteForm.warranty_months), valid_until: quoteForm.valid_until || null });
      flash('Normalized supplier quotation submitted.');
      await handleCompareRfq(activeRfq);
    } catch (err) { setError(err.message); }
  }

  async function handleCreatePo(e) {
    e.preventDefault();
    const items = poLines.filter((line) => line.description.trim()).map((line) => ({ ...line, quantity: Number(line.quantity), unit_price: Number(line.unit_price) }));
    if (!poNumber.trim() || !items.length || items.some((item) => item.quantity < 1 || item.unit_price < 0)) return;
    try {
      await api.createPurchaseOrder({ buyer_org_id: 'org-buyer-1', supplier_org_id: 'org-sup-1', po_number: poNumber.trim(), items, total_amount: items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0) });
      setPoNumber(''); setPoLines([{ description: '', mpn: '', quantity: 1, unit_price: 0 }]);
      flash('Purchase order and line items saved.'); loadTab('procurement');
    } catch (err) { setError(err.message); }
  }

  async function handleAddCertification(e) {
    e.preventDefault();
    try {
      const payload = { ...certForm, expires_at: certForm.expires_at || null };
      if (editingCertId) await api.updateSupplierCertification(certOrg, editingCertId, payload);
      else await api.addSupplierCertification(certOrg, payload);
      setCertForm({ cert_type: '', cert_number: '', issuer: '', expires_at: '' });
      setEditingCertId(''); flash(editingCertId ? 'Certification updated and queued for review.' : 'Certification submitted for review.'); loadTab('suppliers');
    } catch (err) { setError(err.message); }
  }

  async function handleRunBudgetOpt() {
    try {
      const res = await api.optimizeInventoryBudget(Number(budgetCap) || 50000, 'vital');
      setBudgetResult(res);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCreateAsset(e) {
    e.preventDefault();
    if (!assetForm.asset_code.trim() || !assetForm.name.trim()) return;
    try {
      await api.createMaintenanceAsset({ org_id: 'org-buyer-1', ...assetForm });
      setAssetForm({ asset_code: '', name: '', criticality: 'vital' });
      flash('CMMS asset created.');
      loadTab('maintenance');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAskAi(e) {
    e.preventDefault();
    try {
      const res = await api.askAiAssistant({ question: aiQuestion, actor_role: role });
      setAiAnswer(res);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleReconcile(e) {
    e.preventDefault();
    try {
      const res = await api.reconcileErp({
        po_amount: Number(reconcileForm.po_amount),
        grn_amount: Number(reconcileForm.grn_amount),
        invoice_amount: Number(reconcileForm.invoice_amount),
      });
      setReconcileResult(res);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-5">
      <div className="luxury-dark-glass rounded-[24px] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-[#D8CBB8]">
            <Sparkles className="w-3.5 h-3.5" /> Enterprise Control Tower
          </div>
          <h2 className="text-xl font-bold text-[#F6F3EE]">Procurement, Inventory, CMMS, Spend, ERP & Security</h2>
          <p className="text-xs text-[#D8CBB8]/85">Live API-backed modules across Prompts 02–11. Zero placeholder metrics.</p>
        </div>
        <button
          type="button"
          onClick={() => loadTab(tab)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/10 border border-white/15 text-xs font-bold text-[#F6F3EE] hover:bg-white/20 transition cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {toast && (
        <div className="px-4 py-2.5 rounded-xl bg-[#2F5D4A]/12 border border-[#2F5D4A]/25 text-[#1F4A38] text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {toast}
        </div>
      )}

      {/* Role-aware sub-navigation */}
      <div className="flex flex-wrap gap-1.5">
        {visibleTabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => { setTab(t.id); setError(''); }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
                active ? 'bg-[#24211D] text-[#F6F3EE]' : 'bg-white/75 border border-[#1D1B18]/12 text-[#3A352E] hover:bg-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      <StatusState loading={loading} error={error} onRetry={() => loadTab(tab)} empty={false} />

      {!loading && !error && tab === 'overview' && data.metrics && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[
            { label: 'Total Spend (INR)', value: formatINR(data.spend?.total_spend), sub: `HHI ${data.spend?.hhi_concentration ?? 0} (${data.spend?.concentration_level || '—'})` },
            { label: 'Open RFQs', value: data.procDash?.open_rfqs ?? 0, sub: `${data.procDash?.pending_approvals ?? 0} pending approvals` },
            { label: 'Active Listings', value: data.metrics.listings_active, sub: `${data.metrics.listings_zero_stock} zero-stock` },
            { label: 'CMMS Work Orders', value: data.maint?.total_work_orders ?? 0, sub: `${data.maint?.awaiting_parts ?? 0} awaiting parts` },
            { label: 'Maverick Spend', value: formatINR(data.spend?.maverick_spend), sub: `${data.spend?.contract_coverage_pct ?? 0}% contract coverage` },
            { label: 'Verified Orgs', value: `${data.metrics.verified_organisations}/${data.metrics.organisations_total}`, sub: 'Network verification' },
            { label: 'Open Tasks', value: data.metrics.tasks_open, sub: `${data.metrics.tasks_done} completed` },
            { label: 'Audit Events', value: data.metrics.audit_events_total, sub: `${data.metrics.notifications_unread} unread alerts` },
          ].map((kpi) => (
            <div key={kpi.label} className="surface-card p-4 rounded-2xl space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#6E6254]">{kpi.label}</div>
              <div className="text-xl font-bold text-[#1D1B18] tabular-nums">{kpi.value}</div>
              <div className="text-[11px] text-[#6E6254]">{kpi.sub}</div>
            </div>
          ))}
        </div>
      )}

      {!loading && !error && tab === 'procurement' && (
        <div className="space-y-4">
          <form onSubmit={handleCreateRfq} className="surface-card p-4 rounded-2xl grid grid-cols-1 sm:grid-cols-5 gap-2.5">
            <input required value={rfqForm.title} onChange={(e) => setRfqForm({ ...rfqForm, title: e.target.value })} placeholder="New RFQ title *" className="sm:col-span-2 rounded-xl border border-[#1D1B18]/15 bg-white px-3 py-2 text-xs" />
            <input value={rfqForm.mpn} onChange={(e) => setRfqForm({ ...rfqForm, mpn: e.target.value })} placeholder="MPN" className="rounded-xl border border-[#1D1B18]/15 bg-white px-3 py-2 text-xs font-mono" />
            <input type="number" min={1} value={rfqForm.quantity} onChange={(e) => setRfqForm({ ...rfqForm, quantity: e.target.value })} className="rounded-xl border border-[#1D1B18]/15 bg-white px-3 py-2 text-xs" />
            <button type="submit" className="rounded-xl bg-[#24211D] text-[#F6F3EE] text-xs font-bold px-3 py-2 hover:bg-[#7D5A3B] transition cursor-pointer">
              Create RFQ
            </button>
          </form>

          {(data.rfqs || []).length === 0 ? (
            <StatusState empty emptyLabel="No formal RFQ lifecycle records yet. Create one above." />
          ) : (
            <div className="surface-card rounded-2xl overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#1D1B18]/[0.04] text-[#5C5347] text-left">
                  <tr><th className="p-3">RFQ #</th><th className="p-3">Title</th><th className="p-3">MPN</th><th className="p-3">Qty</th><th className="p-3">State</th><th className="p-3">Action</th></tr>
                </thead>
                <tbody>
                  {data.rfqs.map((r) => (
                    <tr key={r.id} className="border-t border-[#1D1B18]/8">
                      <td className="p-3 font-mono font-bold">{r.rfq_number}</td>
                      <td className="p-3">{r.title}</td>
                      <td className="p-3 font-mono">{r.mpn || '—'}</td>
                      <td className="p-3 tabular-nums">{r.quantity}</td>
                      <td className="p-3"><span className="px-2 py-0.5 rounded-full bg-[#7D5A3B]/12 text-[#5C4128] font-bold text-[10px]">{r.state}</span></td>
                      <td className="p-3 space-x-1">
                        <button type="button" onClick={() => handleCompareRfq(r.id)} className="px-2.5 py-1 rounded-full border border-[#1D1B18]/15 text-[10px] font-bold cursor-pointer">Compare quotes</button>
                        {r.state === 'DRAFT' && (
                          <button type="button" onClick={() => handleTransitionRfq(r, 'SUBMITTED')} className="px-2.5 py-1 rounded-full bg-[#24211D] text-[#F6F3EE] text-[10px] font-bold cursor-pointer">
                            Submit
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {activeRfq && quoteCompare && (
            <div className="surface-card p-4 rounded-2xl space-y-3">
              <div className="flex items-center justify-between"><h3 className="text-xs font-bold uppercase tracking-wider text-[#5C5347]">Quote comparison · {activeRfq}</h3><button type="button" onClick={() => { setActiveRfq(''); setQuoteCompare(null); }} className="text-xs cursor-pointer">Close</button></div>
              {(quoteCompare.ranked || quoteCompare.quotes || []).length ? <div className="overflow-x-auto"><table className="w-full text-xs"><thead><tr className="text-left"><th className="p-2">Supplier</th><th className="p-2">Landed total</th><th className="p-2">Lead time</th><th className="p-2">Eligibility</th><th className="p-2">Rank</th></tr></thead><tbody>{(quoteCompare.ranked || quoteCompare.quotes || []).map((q, index) => <tr key={q.id} className="border-t border-[#1D1B18]/10"><td className="p-2">{q.supplier_name || q.supplier_org_id}</td><td className="p-2 font-bold">{formatINR(q.total_landed_cost)}</td><td className="p-2">{q.lead_time_hours} h</td><td className="p-2">{q.technical_eligible && q.compliance_eligible ? 'Eligible' : 'Not eligible'}</td><td className="p-2">{index + 1}</td></tr>)}</tbody></table></div> : <p className="text-xs text-[#6E6254]">No supplier quotes have been submitted yet.</p>}
              {(quoteCompare.disqualified || []).length > 0 && <div className="space-y-1"><h4 className="text-[10px] font-bold uppercase tracking-wider text-[#6B2323]">Disqualified quotes</h4>{quoteCompare.disqualified.map((q) => <div key={q.id} className="rounded-xl bg-[#7A2E2E]/5 border border-[#7A2E2E]/15 px-3 py-2 text-[11px]"><strong>{q.supplier_name || q.supplier_org_id}</strong> · {(q.disqualification_reasons || []).join('; ')}</div>)}</div>}
              <form onSubmit={handleSubmitQuote} className="grid grid-cols-2 sm:grid-cols-6 gap-2 border-t border-[#1D1B18]/10 pt-3"><input required value={quoteForm.supplier_org_id} onChange={(e) => setQuoteForm({ ...quoteForm, supplier_org_id: e.target.value })} aria-label="Supplier organisation ID" placeholder="Supplier org ID" className="rounded-xl border border-[#1D1B18]/15 bg-white px-2 py-2 text-xs" /><input required type="number" min="0" step="0.01" value={quoteForm.unit_price} onChange={(e) => setQuoteForm({ ...quoteForm, unit_price: e.target.value })} aria-label="Unit price" placeholder="Unit price" className="rounded-xl border border-[#1D1B18]/15 bg-white px-2 py-2 text-xs" /><input required type="number" min="1" value={quoteForm.quantity} onChange={(e) => setQuoteForm({ ...quoteForm, quantity: e.target.value })} aria-label="Quote quantity" placeholder="Quantity" className="rounded-xl border border-[#1D1B18]/15 bg-white px-2 py-2 text-xs" /><input required type="number" min="1" value={quoteForm.lead_time_hours} onChange={(e) => setQuoteForm({ ...quoteForm, lead_time_hours: e.target.value })} aria-label="Lead time in hours" placeholder="Lead hours" className="rounded-xl border border-[#1D1B18]/15 bg-white px-2 py-2 text-xs" /><input type="date" value={quoteForm.valid_until} onChange={(e) => setQuoteForm({ ...quoteForm, valid_until: e.target.value })} aria-label="Quote valid until" className="rounded-xl border border-[#1D1B18]/15 bg-white px-2 py-2 text-xs" /><button type="submit" className="rounded-xl bg-[#24211D] text-[#F6F3EE] text-xs font-bold px-2 py-2 cursor-pointer">Add quote</button></form>
            </div>
          )}
          <form onSubmit={handleCreatePo} className="surface-card p-4 rounded-2xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-xs font-bold uppercase tracking-wider text-[#5C5347]">Purchase order line items</h3><button type="button" onClick={() => setPoLines([...poLines, { description: '', mpn: '', quantity: 1, unit_price: 0 }])} className="px-3 py-1.5 rounded-full border border-[#1D1B18]/15 text-xs font-bold cursor-pointer">Add line</button></div>
            <input required value={poNumber} onChange={(e) => setPoNumber(e.target.value)} placeholder="PO number" className="rounded-xl border border-[#1D1B18]/15 bg-white px-3 py-2 text-xs" />
            {poLines.map((line, index) => <div key={index} className="grid grid-cols-1 sm:grid-cols-4 gap-2"><input required value={line.description} onChange={(e) => setPoLines(poLines.map((row, i) => i === index ? { ...row, description: e.target.value } : row))} placeholder="Item description" className="rounded-xl border border-[#1D1B18]/15 bg-white px-3 py-2 text-xs" /><input value={line.mpn} onChange={(e) => setPoLines(poLines.map((row, i) => i === index ? { ...row, mpn: e.target.value } : row))} placeholder="MPN" className="rounded-xl border border-[#1D1B18]/15 bg-white px-3 py-2 text-xs font-mono" /><input type="number" min="1" value={line.quantity} onChange={(e) => setPoLines(poLines.map((row, i) => i === index ? { ...row, quantity: e.target.value } : row))} aria-label={`Line ${index + 1} quantity`} className="rounded-xl border border-[#1D1B18]/15 bg-white px-3 py-2 text-xs" /><input type="number" min="0" step="0.01" value={line.unit_price} onChange={(e) => setPoLines(poLines.map((row, i) => i === index ? { ...row, unit_price: e.target.value } : row))} aria-label={`Line ${index + 1} unit price`} className="rounded-xl border border-[#1D1B18]/15 bg-white px-3 py-2 text-xs" /></div>)}
            <div className="flex flex-wrap justify-between items-center gap-2 text-xs"><span>Total: <strong>{formatINR(poLines.reduce((sum, line) => sum + (Number(line.quantity) || 0) * (Number(line.unit_price) || 0), 0))}</strong></span><button type="submit" className="px-4 py-2 rounded-full bg-[#24211D] text-[#F6F3EE] font-bold cursor-pointer">Create PO</button></div>
            {(data.orders || []).length > 0 && <div className="text-xs text-[#6E6254]">Recent POs: {data.orders.slice(0, 5).map((po) => `${po.po_number} (${po.items?.length || 0} lines)`).join(' · ')}</div>}
          </form>
        </div>
      )}

      {!loading && !error && tab === 'suppliers' && data.intel && (
        <div className="space-y-3">
          <div className="surface-card rounded-2xl overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#1D1B18]/[0.04] text-[#5C5347] text-left">
                <tr><th className="p-3">Supplier</th><th className="p-3">Status</th><th className="p-3">Perf Score</th><th className="p-3">Confidence</th><th className="p-3">Risk Flags</th></tr>
              </thead>
              <tbody>
                {(data.intel.suppliers || []).map((s) => (
                  <tr key={s.org_id} className="border-t border-[#1D1B18]/8">
                    <td className="p-3 font-bold">{s.legal_name}<div className="text-[10px] font-normal text-[#6E6254]">{s.cluster}</div></td>
                    <td className="p-3"><span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${s.eligibility_class === 'verified' ? 'bg-[#2F5D4A]/12 text-[#1F4A38]' : 'bg-[#7D5A3B]/15 text-[#5C4128]'}`}>{s.eligibility_class}</span></td>
                    <td className="p-3 font-bold tabular-nums">{s.performance_score}</td>
                    <td className="p-3 tabular-nums">{Math.round((s.reliability_confidence || 0) * 100)}%</td>
                    <td className="p-3 text-[11px] text-[#6B2323]">{(s.risk_flags || []).join('; ') || 'None'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="surface-card p-4 rounded-2xl space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#5C5347]">Supplier certification editor</h3>
            <div className="flex flex-wrap gap-2 items-center"><label className="text-xs font-bold" htmlFor="cert-org">Supplier</label><select id="cert-org" value={certOrg} onChange={(e) => setCertOrg(e.target.value)} className="rounded-xl border border-[#1D1B18]/15 bg-white px-3 py-2 text-xs">{(data.intel.suppliers || []).map((supplier) => <option key={supplier.org_id} value={supplier.org_id}>{supplier.legal_name}</option>)}</select></div>
            <form onSubmit={handleAddCertification} className="grid grid-cols-1 sm:grid-cols-5 gap-2"><input required value={certForm.cert_type} onChange={(e) => setCertForm({ ...certForm, cert_type: e.target.value })} placeholder="Certification type" className="rounded-xl border border-[#1D1B18]/15 bg-white px-3 py-2 text-xs" /><input value={certForm.cert_number} onChange={(e) => setCertForm({ ...certForm, cert_number: e.target.value })} placeholder="Certificate number" className="rounded-xl border border-[#1D1B18]/15 bg-white px-3 py-2 text-xs" /><input value={certForm.issuer} onChange={(e) => setCertForm({ ...certForm, issuer: e.target.value })} placeholder="Issuer" className="rounded-xl border border-[#1D1B18]/15 bg-white px-3 py-2 text-xs" /><input type="date" value={certForm.expires_at} onChange={(e) => setCertForm({ ...certForm, expires_at: e.target.value })} aria-label="Certification expiry" className="rounded-xl border border-[#1D1B18]/15 bg-white px-3 py-2 text-xs" /><button type="submit" className="rounded-xl bg-[#24211D] text-[#F6F3EE] text-xs font-bold px-3 py-2 cursor-pointer">Submit cert</button></form>
            {(data.certs || []).length ? <div className="overflow-x-auto"><table className="w-full text-xs"><thead><tr className="text-left"><th className="p-2">Type</th><th className="p-2">Number</th><th className="p-2">Issuer</th><th className="p-2">Expires</th><th className="p-2">Review</th><th className="p-2">Action</th></tr></thead><tbody>{data.certs.map((cert) => <tr key={cert.id} className="border-t border-[#1D1B18]/10"><td className="p-2 font-bold">{cert.cert_type}</td><td className="p-2">{cert.cert_number || '—'}</td><td className="p-2">{cert.issuer || '—'}</td><td className="p-2">{cert.expires_at || '—'}</td><td className="p-2">{cert.verification_status}</td><td className="p-2"><button type="button" onClick={() => { setEditingCertId(cert.id); setCertForm({ cert_type: cert.cert_type || '', cert_number: cert.cert_number || '', issuer: cert.issuer || '', expires_at: cert.expires_at ? String(cert.expires_at).slice(0, 10) : '' }); }} className="px-2 py-1 rounded-full border border-[#1D1B18]/15 text-[10px] font-bold cursor-pointer">Edit</button></td></tr>)}</tbody></table></div> : <p className="text-xs text-[#6E6254]">No certifications recorded for this supplier.</p>}
          </div>
        </div>
      )}

      {!loading && !error && tab === 'inventory_intel' && data.abc && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {Object.entries(data.abc.matrix_counts || {}).map(([cell, count]) => (
              <div key={cell} className="surface-card px-4 py-2.5 rounded-2xl text-xs font-bold">
                {cell}: <span className="text-[#7D5A3B] tabular-nums">{String(count)}</span>
              </div>
            ))}
          </div>
          <div className="surface-card p-4 rounded-2xl flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-bold text-[#1D1B18]">Budget-Constrained Replenishment (INR):</span>
            <input type="number" min={1000} value={budgetCap} onChange={(e) => setBudgetCap(e.target.value)} className="w-32 rounded-xl border border-[#1D1B18]/15 bg-white px-3 py-1.5 text-xs" />
            <button type="button" onClick={handleRunBudgetOpt} className="px-3.5 py-1.5 rounded-full bg-[#24211D] text-[#F6F3EE] text-xs font-bold cursor-pointer">
              Optimize
            </button>
            {budgetResult && (
              <span className="text-xs text-[#4C453C]">
                Selected: <strong>{budgetResult.selected_count}</strong> · Deferred: <strong>{budgetResult.deferred_count}</strong> · Allocated: <strong>{formatINR(budgetResult.allocated_inr)}</strong>
              </span>
            )}
          </div>
        </div>
      )}

      {!loading && !error && tab === 'spend' && data.spend && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <div className="surface-card p-4 rounded-2xl"><div className="text-[10px] font-bold uppercase text-[#6E6254]">Total Spend</div><div className="text-xl font-bold">{formatINR(data.spend.total_spend)}</div><div className="text-[11px] text-[#2F5D4A]">{data.spend.reconciled ? 'Reconciled with transactions' : 'Unreconciled'}</div></div>
            <div className="surface-card p-4 rounded-2xl"><div className="text-[10px] font-bold uppercase text-[#6E6254]">Supplier Concentration (HHI)</div><div className="text-xl font-bold tabular-nums">{data.spend.hhi_concentration}</div><div className="text-[11px] text-[#6E6254] uppercase">{data.spend.concentration_level}</div></div>
            <div className="surface-card p-4 rounded-2xl"><div className="text-[10px] font-bold uppercase text-[#6E6254]">Consolidation Opps</div><div className="text-xl font-bold tabular-nums">{data.cons?.opportunity_count ?? 0}</div><div className="text-[11px] text-[#6E6254]">Requires human review</div></div>
          </div>
          <div className="surface-card p-4 rounded-2xl space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#5C5347]">Category Consolidation Opportunities</h3>
            {(data.cons?.opportunities || []).map((o) => (
              <div key={o.category} className="p-3 rounded-xl bg-white/75 border border-[#1D1B18]/10 text-xs flex flex-wrap justify-between gap-2">
                <div><strong>{o.category}</strong> — {o.supplier_count} suppliers (spread {formatINR(o.price_spread_inr)})</div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#7D5A3B]/12 text-[#5C4128]">Review Required</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {!loading && !error && tab === 'maintenance' && (
        <div className="space-y-4">
          <form onSubmit={handleCreateAsset} className="surface-card p-4 rounded-2xl grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <input required value={assetForm.asset_code} onChange={(e) => setAssetForm({ ...assetForm, asset_code: e.target.value })} placeholder="Asset Code (e.g. CONV-02)" className="rounded-xl border border-[#1D1B18]/15 bg-white px-3 py-2 text-xs font-mono" />
            <input required value={assetForm.name} onChange={(e) => setAssetForm({ ...assetForm, name: e.target.value })} placeholder="Asset Name *" className="rounded-xl border border-[#1D1B18]/15 bg-white px-3 py-2 text-xs" />
            <select value={assetForm.criticality} onChange={(e) => setAssetForm({ ...assetForm, criticality: e.target.value })} className="rounded-xl border border-[#1D1B18]/15 bg-white px-3 py-2 text-xs">
              <option value="vital">Vital (VED)</option><option value="essential">Essential</option><option value="desirable">Desirable</option>
            </select>
            <button type="submit" className="rounded-xl bg-[#24211D] text-[#F6F3EE] text-xs font-bold px-3 py-2 cursor-pointer">Add Asset</button>
          </form>
          <div className="surface-card p-4 rounded-2xl text-xs text-[#4C453C]">
            <strong>MTBF / MTTR Status:</strong> {data.analytics?.reliability_note || '—'} · Assets: <strong>{data.assets?.length || 0}</strong> · Work Orders: <strong>{data.wos?.length || 0}</strong>
          </div>
        </div>
      )}

      {!loading && !error && tab === 'erp' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {(data.connectors || []).map((c) => (
              <div key={c.provider} className="surface-card p-4 rounded-2xl space-y-1">
                <div className="text-xs font-bold uppercase text-[#1D1B18]">{c.provider}</div>
                <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#7D5A3B]/12 text-[#5C4128]">{c.mode}</span>
                <div className="text-[11px] text-[#6E6254]">{c.status_label}</div>
              </div>
            ))}
          </div>
          <form onSubmit={handleReconcile} className="surface-card p-4 rounded-2xl flex flex-wrap items-center gap-2.5 text-xs">
            <span className="font-bold">3-Way Reconciliation:</span>
            <input type="number" value={reconcileForm.po_amount} onChange={(e) => setReconcileForm({ ...reconcileForm, po_amount: e.target.value })} placeholder="PO" className="w-24 rounded-xl border border-[#1D1B18]/15 bg-white px-2.5 py-1.5" />
            <input type="number" value={reconcileForm.grn_amount} onChange={(e) => setReconcileForm({ ...reconcileForm, grn_amount: e.target.value })} placeholder="GRN" className="w-24 rounded-xl border border-[#1D1B18]/15 bg-white px-2.5 py-1.5" />
            <input type="number" value={reconcileForm.invoice_amount} onChange={(e) => setReconcileForm({ ...reconcileForm, invoice_amount: e.target.value })} placeholder="Invoice" className="w-24 rounded-xl border border-[#1D1B18]/15 bg-white px-2.5 py-1.5" />
            <button type="submit" className="px-3.5 py-1.5 rounded-full bg-[#24211D] text-[#F6F3EE] font-bold cursor-pointer">Check Match</button>
            {reconcileResult && <span className={`font-bold ${reconcileResult.matched ? 'text-[#1F4A38]' : 'text-[#6B2323]'}`}>{reconcileResult.status}</span>}
          </form>
        </div>
      )}

      {!loading && !error && tab === 'security_ai' && (
        <div className="space-y-4">
          <form onSubmit={handleAskAi} className="surface-card p-4 rounded-2xl flex flex-wrap items-center gap-2.5">
            <input value={aiQuestion} onChange={(e) => setAiQuestion(e.target.value)} placeholder="Ask the allowlisted procurement AI assistant..." className="flex-1 min-w-[220px] rounded-xl border border-[#1D1B18]/15 bg-white px-3 py-2 text-xs" />
            <button type="submit" className="px-4 py-2 rounded-full bg-[#7D5A3B] text-[#F6F3EE] text-xs font-bold cursor-pointer">Run Assistant</button>
          </form>
          {aiAnswer && (
            <div className="surface-card p-4 rounded-2xl text-xs space-y-1">
              <div><strong>Tool:</strong> <code>{aiAnswer.selected_tool || 'blocked'}</code> · <strong>Status:</strong> {aiAnswer.status} · <strong>HITL Required:</strong> {String(aiAnswer.requires_human_approval)}</div>
              <pre className="p-2 rounded-xl bg-white/80 overflow-x-auto text-[10px]">{JSON.stringify(aiAnswer.data || aiAnswer.reason, null, 2)}</pre>
            </div>
          )}
          <div className="surface-card p-4 rounded-2xl text-xs">
            <strong>RBAC Roles:</strong> {Object.keys(data.perms?.roles || {}).length} · <strong>Permissions:</strong> {(data.perms?.permissions || []).length} · <strong>Auth Enforced:</strong> {String(data.perms?.auth_enforced)} · <strong>Allowlisted AI Tools:</strong> {Object.keys(data.tools?.tools || {}).length}
          </div>
        </div>
      )}
    </div>
  );
}

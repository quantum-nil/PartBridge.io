import { useWorkspace } from '../lib/WorkspaceContext';
import React, { useState, useEffect } from 'react';
import {
  ShieldCheck, Play, CheckCircle2, XCircle, Building2, FileText,
  Loader2, UploadCloud, CreditCard, Bell, Cpu, TrendingUp, Download
} from 'lucide-react';
import { formatDateShort, formatINR } from '../lib/api';

export default function AdminQAView({ organisations, audit, onRefresh }) {
  const { api } = useWorkspace();
  const [tab, setTab] = useState('qa'); // qa | kyb | ai | billing | alerts | integrations
  const [testResult, setTestResult] = useState(null);
  const [running, setRunning] = useState(false);

  const [attachments, setAttachments] = useState([]);
  const [aiLogs, setAiLogs] = useState([]);
  const [editingLogId, setEditingLogId] = useState(null);
  const [correctionText, setCorrectionText] = useState('');
  const [correctionMsg, setCorrectionMsg] = useState('');
  const [billing, setBilling] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [forecast, setForecast] = useState([]);
  const [integrations, setIntegrations] = useState(null);
  const [uploadMsg, setUploadMsg] = useState('');
  const [showOnboard, setShowOnboard] = useState(false);
  const [newOrg, setNewOrg] = useState({
    legal_name: '',
    type: 'supplier_dealer',
    cluster: 'MIDC Hingna',
    address: '',
    contact_email: '',
    gst_code: '',
  });

  useEffect(() => {
    if (tab === 'kyb') api.getAttachments().then(setAttachments).catch(() => {});
    if (tab === 'ai') api.getAILogs(30).then(setAiLogs).catch(() => {});
    if (tab === 'billing') api.getBilling().then(setBilling).catch(() => {});
    if (tab === 'alerts') {
      api.getNotifications('all').then(setNotifications).catch(() => {});
      api.getForecast().then((r) => setForecast(r.items || [])).catch(() => {});
    }
    if (tab === 'integrations') api.getIntegrations().then(setIntegrations).catch(() => {});
  }, [tab]);

  async function handleRunTests() {
    setRunning(true);
    try {
      setTestResult(await api.runTests());
    } finally {
      setRunning(false);
    }
  }

  async function handleVerify(orgId, status) {
    await api.verifyOrganisation(orgId, status);
    onRefresh();
  }

  async function handleUploadDoc(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    await api.uploadAttachment(file, 'organisation', 'org-sup-3', 'kyb_document');
    setUploadMsg(`Uploaded ${file.name}`);
    setAttachments(await api.getAttachments());
    onRefresh();
  }

  async function handleUpgrade(orgId, tier) {
    await api.upgradePlan(orgId, tier);
    setBilling(await api.getBilling());
  }

  async function handleWebhookTest() {
    await api.testWebhook({ channel: 'email+webhook', target: 'ops@partbridge.demo', message: 'Production-stopped SLA check triggered.' });
    setNotifications(await api.getNotifications('all'));
  }

  async function handleSaveCorrection(logId) {
    if (!correctionText.trim()) return;
    await api.saveAICorrection(logId, { note: correctionText.trim() });
    setEditingLogId(null);
    setCorrectionText('');
    setCorrectionMsg(`Saved human correction for log #${logId}.`);
    setAiLogs(await api.getAILogs(30));
  }

  async function handleCreateSupplier(e) {
    e.preventDefault();
    if (!newOrg.legal_name.trim() || !newOrg.address.trim()) return;
    await api.createSupplier(newOrg);
    setShowOnboard(false);
    setNewOrg({ legal_name: '', type: 'supplier_dealer', cluster: 'MIDC Hingna', address: '', contact_email: '', gst_code: '' });
    onRefresh();
  }

  return (
    <div className="space-y-5">
      {/* Sub-navigation Pill Strip */}
      <div className="luxury-nav-pill inline-flex flex-wrap p-1 rounded-full gap-1">
        {[
          { id: 'qa', label: 'QA & Audit', icon: ShieldCheck },
          { id: 'kyb', label: 'KYB & Attachments', icon: UploadCloud },
          { id: 'ai', label: 'AI Logs (Sec. 5.6)', icon: Cpu },
          { id: 'billing', label: 'SaaS Billing', icon: CreditCard },
          { id: 'alerts', label: 'Alerts & Forecast', icon: Bell },
          { id: 'integrations', label: 'Env Readiness', icon: ShieldCheck },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                tab === t.id ? 'bg-[#24211D] text-[#F6F3EE] shadow-sm' : 'text-[#4C453C] hover:text-[#1D1B18]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: QA & Audit */}
      {tab === 'qa' && (
        <div className="space-y-5">
          <section className="surface-card p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#1D1B18] flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#7D5A3B]" /> Section 16.1 Live Functional Test Suite
                </h3>
                <p className="text-xs text-[#6E6254]">Executes all 8 safety, matching, freshness, and fallback assertions against live database state</p>
              </div>
              <button onClick={handleRunTests} disabled={running} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#24211D] hover:bg-[#7D5A3B] text-[#F6F3EE] text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-60">
                {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />} Run 8-Point QA Benchmark
              </button>
            </div>
            {testResult && (
              <div className="space-y-3">
                <div className="luxury-dark-glass px-5 py-3.5 rounded-full flex items-center justify-between text-xs font-bold">
                  <span>Benchmark Result</span>
                  <span className="text-[#D8CBB8] text-sm tabular-nums">{testResult.passed} / {testResult.total} Passed ({testResult.score_pct}%)</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {testResult.tests.map((t) => (
                    <div key={t.id} className={`p-3.5 rounded-2xl border text-xs flex items-start gap-2.5 ${t.passed ? 'bg-white/75 border-[#7D5A3B]/25' : 'bg-[#7A2E2E]/10 border-[#7A2E2E]/30'}`}>
                      {t.passed ? <CheckCircle2 className="w-4 h-4 text-[#7D5A3B] shrink-0 mt-0.5" /> : <XCircle className="w-4 h-4 text-[#7A2E2E] shrink-0 mt-0.5" />}
                      <div>
                        <div className="font-bold text-[#1D1B18]">{t.id}: {t.name}</div>
                        <div className="text-[11px] text-[#5C5347] mt-0.5">{t.detail}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-stretch">
            <section className="surface-card p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#1D1B18] flex items-center gap-2"><Building2 className="w-4 h-4 text-[#7D5A3B]" /> Organisation KYB Verification</h3>
                <button
                  onClick={() => setShowOnboard(true)}
                  className="px-3 py-1 rounded-full bg-[#24211D] hover:bg-[#7D5A3B] text-[#F6F3EE] text-[10.5px] font-bold transition cursor-pointer"
                >
                  + Onboard Supplier
                </button>
              </div>
              <div className="space-y-2.5">
                {organisations.map((o) => (
                  <div key={o.id} className="p-3 rounded-2xl bg-white/70 border border-white flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-bold text-[#1D1B18] truncate">{o.legal_name}</div>
                      <div className="text-[10px] text-[#6E6254]">{o.type.replace('_', ' ')} • {o.cluster}</div>
                    </div>
                    <select value={o.verification_status} onChange={(e) => handleVerify(o.id, e.target.value)} className="text-[11px] font-bold rounded-full px-2.5 py-1 border border-[#1D1B18]/15 bg-white">
                      <option value="verified">verified</option><option value="pending">pending</option>
                      <option value="flagged">flagged</option><option value="suspended">suspended</option>
                    </select>
                  </div>
                ))}
              </div>
            </section>

            <section className="surface-card p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#1D1B18] flex items-center gap-2"><FileText className="w-4 h-4 text-[#7D5A3B]" /> Immutable Audit Trail</h3>
                <a
                  href={api.auditExportUrl()}
                  download
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-[#1D1B18]/15 bg-white/75 hover:bg-white text-[10.5px] font-bold text-[#24211D]"
                >
                  <Download className="w-3 h-3 text-[#7D5A3B]" /> Export CSV
                </a>
              </div>
              <div className="max-h-[380px] overflow-y-auto space-y-2 pr-1">
                {audit.map((ev) => (
                  <div key={ev.id} className="p-2.5 rounded-xl bg-white/70 border border-white text-[11px] flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-bold text-[#1D1B18]">{ev.action}</span>
                      <span className="text-[#8E8070] mx-1">•</span>
                      <span className="font-mono text-[#7D5A3B]">{ev.entity_type}:{ev.entity_id}</span>
                      <div className="text-[10px] text-[#6E6254]">actor: {ev.actor_id} ({ev.actor_role})</div>
                    </div>
                    <span className="text-[10px] text-[#8E8070] whitespace-nowrap">{formatDateShort(ev.timestamp)}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: KYB & Attachments */}
      {tab === 'kyb' && (
        <section className="surface-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#1D1B18]">Document & Attachment Vault</h3>
              <p className="text-xs text-[#6E6254]">Store supplier GST/KYB docs, inspection reports & damaged part photos securely.</p>
            </div>
            <label className="luxury-dark-glass px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-2 cursor-pointer">
              <UploadCloud className="w-4 h-4 text-[#D8CBB8]" /> Upload Document
              <input type="file" className="hidden" onChange={handleUploadDoc} />
            </label>
          </div>
          {uploadMsg && <div className="text-xs font-bold text-[#7D5A3B]">{uploadMsg}</div>}
          <div className="space-y-2">
            {attachments.length === 0 ? (
              <div className="text-xs text-[#6E6254] py-8 text-center">No uploaded files yet. Upload a GST certificate or inspection report above.</div>
            ) : attachments.map((a) => (
              <div key={a.id} className="p-3 rounded-2xl bg-white/75 border border-white flex items-center justify-between text-xs">
                <div>
                  <div className="font-bold text-[#1D1B18]">{a.original_filename}</div>
                  <div className="text-[10.5px] text-[#6E6254]">{a.category} • {Math.round(a.size_bytes / 1024)} KB • {a.entity_type}:{a.entity_id}</div>
                </div>
                <a href={a.download_url} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#24211D] text-white text-[11px] font-bold">
                  <Download className="w-3 h-3" /> Open
                </a>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TAB 3: AI Extraction Logs */}
      {tab === 'ai' && (
        <section className="surface-card p-6 space-y-4">
          <div>
            <h3 className="text-base font-bold text-[#1D1B18]">AI Extraction Audit Logs (Section 5.6)</h3>
            <p className="text-xs text-[#6E6254]">Tracks model version, engine fallback state, sanitized inputs & human corrections.</p>
          </div>
          {correctionMsg && <div className="text-xs font-bold text-[#7D5A3B]">{correctionMsg}</div>}
          <div className="space-y-2.5 max-h-[440px] overflow-y-auto">
            {aiLogs.length === 0 ? (
              <div className="text-xs text-[#6E6254] py-8 text-center">Run "Extract Structured Fields" in AI Part Finder to record model logs here.</div>
            ) : aiLogs.map((l) => (
              <div key={l.id} className="p-3.5 rounded-2xl bg-white/75 border border-white text-xs space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-bold text-[#7D5A3B]">{l.model_version} ({l.engine})</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-[#6E6254]">{formatDateShort(l.created_at)}</span>
                    <button
                      onClick={() => { setEditingLogId(l.id); setCorrectionText(l.user_correction?.note || ''); }}
                      className="px-2.5 py-0.5 rounded-full bg-[#1D1B18]/[0.06] hover:bg-[#24211D] hover:text-white text-[10px] font-bold transition cursor-pointer"
                    >
                      {l.user_correction?.note ? 'Edit Correction' : 'Add Correction'}
                    </button>
                  </div>
                </div>
                <div className="text-[#1D1B18] truncate">{l.raw_input}</div>
                <div className="text-[10px] font-mono text-[#5C5347] truncate">{JSON.stringify(l.output)}</div>
                {l.user_correction?.note && editingLogId !== l.id && (
                  <div className="text-[11px] px-2.5 py-1.5 rounded-xl bg-[#7D5A3B]/10 border border-[#7D5A3B]/25 text-[#5E4126]">
                    <strong>Human Correction:</strong> {l.user_correction.note}
                  </div>
                )}
                {editingLogId === l.id && (
                  <div className="flex gap-2 pt-1">
                    <input
                      value={correctionText}
                      onChange={(e) => setCorrectionText(e.target.value)}
                      placeholder="e.g., MPN should be 6205-2RS (rubber sealed), not ZZ"
                      className="flex-1 rounded-full border border-[#1D1B18]/15 bg-white px-3 py-1.5 text-[11px]"
                    />
                    <button onClick={() => handleSaveCorrection(l.id)} className="px-3.5 py-1.5 rounded-full bg-[#24211D] text-white text-[11px] font-bold cursor-pointer">Save</button>
                    <button onClick={() => setEditingLogId(null)} className="px-2.5 py-1.5 rounded-full border border-[#1D1B18]/15 text-[11px] cursor-pointer">Cancel</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TAB 4: SaaS Billing */}
      {tab === 'billing' && billing && (
        <div className="space-y-5">
          <div className="luxury-dark-glass rounded-[24px] p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-[10px] uppercase tracking-[0.2em] text-[#D8CBB8] font-bold">Commercial SaaS Revenue Ledger</div>
              <div className="text-2xl font-bold mt-1 tabular-nums">{formatINR(billing.estimated_mrr_inr)} / mo <span className="text-sm font-normal text-[#D8CBB8]">({formatINR(billing.estimated_arr_inr)} ARR)</span></div>
            </div>
            <span className="text-[11px] text-[#D8CBB8]/80">{billing.notice}</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {Object.entries(billing.plans).map(([tier, p]) => (
              <div key={tier} className="kpi-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="uppercase text-xs font-bold tracking-[0.14em] text-[#7D5A3B]">{tier}</span>
                  <span className="text-lg font-bold text-[#1D1B18] tabular-nums">{formatINR(p.price_inr)}/mo</span>
                </div>
                <div className="text-[11px] text-[#5C5347]">Up to <strong>{p.listing_limit}</strong> listings • <strong>{p.ai_quota_monthly}</strong> AI calls/mo</div>
                <ul className="space-y-1 text-[11px] text-[#3A352E]">
                  {p.features.map((f) => <li key={f} className="flex items-center gap-1.5"><CheckCircle2 className="w-3 h-3 text-[#7D5A3B]" /> {f}</li>)}
                </ul>
              </div>
            ))}
          </div>
          <div className="surface-card p-5 space-y-2.5">
            <h4 className="text-sm font-bold text-[#1D1B18]">Organisation Subscriptions</h4>
            {billing.subscriptions.map((s) => (
              <div key={s.org_id} className="p-3 rounded-2xl bg-white/75 border border-white flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold text-[#1D1B18]">{s.legal_name}</div>
                  <div className="text-[10.5px] text-[#6E6254]">AI used: {s.ai_used_monthly}/{s.ai_quota_monthly} • Limit: {s.listing_limit} SKUs</div>
                </div>
                <select value={s.plan_tier} onChange={(e) => handleUpgrade(s.org_id, e.target.value)} className="rounded-full border border-[#1D1B18]/15 bg-white px-3 py-1 font-bold text-[11px]">
                  <option value="starter">Starter</option><option value="pro">Pro</option><option value="enterprise">Enterprise</option>
                </select>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: Alerts & Demand Forecast */}
      {tab === 'alerts' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          <section className="surface-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#1D1B18] flex items-center gap-2"><Bell className="w-4 h-4 text-[#7D5A3B]" /> Notification & Webhook Log</h3>
              <button onClick={handleWebhookTest} className="px-3.5 py-1.5 rounded-full bg-[#24211D] text-white text-[11px] font-bold cursor-pointer">Send Test Alert</button>
            </div>
            <div className="space-y-2 max-h-[340px] overflow-y-auto">
              {notifications.map((n) => (
                <div key={n.id} className="p-3 rounded-2xl bg-white/75 border border-white text-xs space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#1D1B18]">{n.title}</span>
                    <span className="text-[9.5px] uppercase font-bold px-2 py-0.5 rounded-full bg-[#1D1B18]/[0.06] text-[#5C5347]">{n.channel}</span>
                  </div>
                  <div className="text-[11px] text-[#5C5347]">{n.body}</div>
                </div>
              ))}
            </div>
          </section>

          <section className="surface-card p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#1D1B18] flex items-center gap-2"><TrendingUp className="w-4 h-4 text-[#7D5A3B]" /> Demand Forecast Preview (P2)</h3>
            <div className="space-y-2">
              {forecast.map((f) => (
                <div key={f.category} className="p-3 rounded-2xl bg-white/75 border border-white flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-[#1D1B18]">{f.category}</div>
                    <div className="text-[10.5px] text-[#6E6254]">Stock: {f.current_stock} • Est. demand: {f.projected_monthly_demand}/mo</div>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold tabular-nums ${f.reorder_recommended ? 'bg-[#7A2E2E]/10 text-[#6B2323]' : 'bg-[#24211D] text-[#F6F3EE]'}`}>
                    {f.days_of_cover}d cover {f.reorder_recommended ? '• Reorder' : ''}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 6: Env Integration Readiness Matrix */}
      {tab === 'integrations' && (
        <section className="surface-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#1D1B18] flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#7D5A3B]" /> Live Provider & .env Readiness Matrix
              </h3>
              <p className="text-xs text-[#6E6254]">
                Secret-free status of every external adapter. Copy <span className="font-mono">.env.example</span> to <span className="font-mono">.env</span> and paste credentials to switch any module live.
              </p>
            </div>
            <button
              onClick={() => api.getIntegrations().then(setIntegrations).catch(() => {})}
              className="px-4 py-1.5 rounded-full bg-[#24211D] hover:bg-[#7D5A3B] text-[#F6F3EE] text-xs font-bold cursor-pointer"
            >
              Refresh Status
            </button>
          </div>
          {!integrations ? (
            <div className="text-xs text-[#6E6254] py-6 text-center">Loading readiness matrix...</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
              {Object.entries(integrations).map(([key, info]) => {
                const isLive = info.status === 'live' || info.status === 'configured' || info.enforce_auth === true;
                return (
                  <div key={key} className="kpi-card p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#1D1B18] capitalize">{key.replace(/_/g, ' ')}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase ${
                          isLive
                            ? 'bg-[#24211D] text-[#F6F3EE]'
                            : 'bg-[#7D5A3B]/15 text-[#5E4126]'
                        }`}
                      >
                        {info.status || (info.enforce_auth ? 'enforced' : 'demo')}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#5C5347]">
                      Active mode: <span className="font-mono font-bold text-[#24211D]">{info.provider || (info.jwt_secret_custom ? 'custom_secret' : 'dev_default')}</span>
                    </div>
                    <div className="flex flex-wrap gap-1 pt-1">
                      {(info.env_keys || []).map((ek) => (
                        <span key={ek} className="font-mono text-[9.5px] px-1.5 py-0.5 rounded bg-white/80 border border-[#1D1B18]/10 text-[#4C453C]">
                          {ek}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Supplier Onboarding Modal */}
      {showOnboard && (
        <div className="fixed inset-0 bg-[#1D1B18]/45 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateSupplier} className="luxury-glass-strong rounded-3xl max-w-md w-full p-5 space-y-3.5 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#1D1B18] flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#7D5A3B]" /> Onboard New Supplier Organisation
              </h3>
              <button type="button" onClick={() => setShowOnboard(false)} className="text-[#6E6254] cursor-pointer">Close</button>
            </div>
            <input required value={newOrg.legal_name} onChange={(e) => setNewOrg({ ...newOrg, legal_name: e.target.value })} placeholder="Legal Business Name *" className="w-full rounded-xl border border-[#1D1B18]/15 bg-white px-3 py-2" />
            <div className="grid grid-cols-2 gap-2.5">
              <select value={newOrg.type} onChange={(e) => setNewOrg({ ...newOrg, type: e.target.value })} className="rounded-xl border border-[#1D1B18]/15 bg-white px-2.5 py-2">
                <option value="supplier_dealer">Supplier / Dealer</option>
                <option value="repair_shop">Repair / Refurb Shop</option>
              </select>
              <select value={newOrg.cluster} onChange={(e) => setNewOrg({ ...newOrg, cluster: e.target.value })} className="rounded-xl border border-[#1D1B18]/15 bg-white px-2.5 py-2">
                <option>MIDC Hingna</option><option>MIDC Butibori</option><option>Wadi Estate</option>
                <option>Kalmeshwar MIDC</option><option>Kamptee Road</option><option>Sitabuldi</option>
              </select>
            </div>
            <input required value={newOrg.address} onChange={(e) => setNewOrg({ ...newOrg, address: e.target.value })} placeholder="Warehouse / Plot Address *" className="w-full rounded-xl border border-[#1D1B18]/15 bg-white px-3 py-2" />
            <div className="grid grid-cols-2 gap-2.5">
              <input value={newOrg.contact_email} onChange={(e) => setNewOrg({ ...newOrg, contact_email: e.target.value })} placeholder="Contact Email" className="rounded-xl border border-[#1D1B18]/15 bg-white px-3 py-2" />
              <input value={newOrg.gst_code} onChange={(e) => setNewOrg({ ...newOrg, gst_code: e.target.value })} placeholder="GSTIN (optional)" className="rounded-xl border border-[#1D1B18]/15 bg-white px-3 py-2 font-mono" />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowOnboard(false)} className="px-4 py-2 rounded-full border border-[#1D1B18]/15 font-bold cursor-pointer">Cancel</button>
              <button type="submit" className="px-5 py-2 rounded-full bg-[#24211D] hover:bg-[#7D5A3B] text-[#F6F3EE] font-bold cursor-pointer">Submit for KYB</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

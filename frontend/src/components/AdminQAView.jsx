import React, { useState } from 'react';
import {
  ShieldCheck, Play, CheckCircle2, XCircle, Building2, FileText, Loader2
} from 'lucide-react';
import { api, formatDateShort } from '../lib/api';

export default function AdminQAView({ organisations, audit, onRefresh }) {
  const [testResult, setTestResult] = useState(null);
  const [running, setRunning] = useState(false);

  async function handleRunTests() {
    setRunning(true);
    try {
      const res = await api.runTests();
      setTestResult(res);
    } finally {
      setRunning(false);
    }
  }

  async function handleVerify(orgId, status) {
    await api.verifyOrganisation(orgId, status);
    onRefresh();
  }

  return (
    <div className="space-y-5">
      {/* Live 8-Point Functional QA Test Suite */}
      <section className="surface-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#1D1B18] flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#7D5A3B]" /> Section 16.1 Live Functional Test Suite
            </h3>
            <p className="text-xs text-[#6E6254]">Executes all 8 safety, matching, freshness, and fallback assertions against live database state</p>
          </div>
          <button
            onClick={handleRunTests}
            disabled={running}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#24211D] hover:bg-[#7D5A3B] text-[#F6F3EE] text-xs font-bold shadow-sm transition disabled:opacity-60 cursor-pointer"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            Run 8-Point QA Benchmark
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
        {/* Organisation Verification */}
        <section className="surface-card p-5 space-y-3 flex flex-col">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-violet-600" /> Organisation KYB Verification
          </h3>
          <div className="space-y-2.5">
            {organisations.map((o) => (
              <div key={o.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 truncate">{o.legal_name}</div>
                  <div className="text-[10px] text-slate-500">{o.type.replace('_', ' ')} • {o.cluster} • Reliability {Math.round(o.response_reliability * 100)}%</div>
                </div>
                <select
                  value={o.verification_status}
                  onChange={(e) => handleVerify(o.id, e.target.value)}
                  className={`text-[11px] font-bold rounded-lg px-2 py-1 border shrink-0 ${
                    o.verification_status === 'verified'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : o.verification_status === 'pending'
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-rose-50 text-rose-700 border-rose-200'
                  }`}
                >
                  <option value="verified">verified</option>
                  <option value="pending">pending</option>
                  <option value="flagged">flagged</option>
                  <option value="suspended">suspended</option>
                </select>
              </div>
            ))}
          </div>
        </section>

        {/* Audit Events Log */}
        <section className="surface-card p-5 space-y-3 flex flex-col">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <FileText className="w-4 h-4 text-sky-600" /> Immutable Audit Trail
          </h3>
          <div className="max-h-[380px] overflow-y-auto space-y-2 pr-1">
            {audit.map((ev) => (
              <div key={ev.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-[11px] flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-bold text-slate-800">{ev.action}</span>
                  <span className="text-slate-400 mx-1">•</span>
                  <span className="font-mono text-emerald-700">{ev.entity_type}:{ev.entity_id}</span>
                  <div className="text-[10px] text-slate-400 mt-0.5">actor: {ev.actor_id} ({ev.actor_role})</div>
                </div>
                <span className="text-[10px] text-slate-400 whitespace-nowrap">{formatDateShort(ev.timestamp)}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

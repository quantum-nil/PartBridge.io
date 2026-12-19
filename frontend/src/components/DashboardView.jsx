import React, { useState } from 'react';
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid,
  BarChart, Bar, PieChart, Pie, Cell
} from 'recharts';
import {
  ArrowRight, ArrowLeft, ArrowUpRight, Sparkles, Package, ShieldCheck,
  CheckCircle2, Clock, Layers, CheckSquare, Zap
} from 'lucide-react';
import { PRIORITY_STYLES, timeUntil } from '../lib/api';

const PIE_COLORS = ['#24211D', '#7D5A3B', '#A38362', '#C9B49A', '#5E554B'];

export default function DashboardView({
  metrics,
  tasks,
  requests,
  onNavigate,
  onToggleTaskDone,
  onSelectRequest,
  role,
}) {
  const [featuredIdx, setFeaturedIdx] = useState(0);
  const [chartTab, setChartTab] = useState('activity');

  const reqList = requests || [];
  const safeIdx = reqList.length > 0 ? featuredIdx % reqList.length : 0;
  const featured = reqList[safeIdx] || null;
  const priorityTasks = (tasks || []).filter((t) => t.status !== 'done').slice(0, 5);

  function prevFeatured() {
    if (!reqList.length) return;
    setFeaturedIdx((i) => (i - 1 + reqList.length) % reqList.length);
  }
  function nextFeatured() {
    if (!reqList.length) return;
    setFeaturedIdx((i) => (i + 1) % reqList.length);
  }

  return (
    <div className="space-y-8">
      {/* ======= LUXURY EDITORIAL HERO STAGE (exact visual composition of reference) ======= */}
      <section className="pt-4 lg:pt-8 flex flex-col justify-between min-h-[560px] lg:min-h-[610px] gap-10">
        {/* Top Row: Left Editorial Headline + Right Architectural Micro-List */}
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div className="max-w-xl space-y-5 pl-1 lg:pl-3">
            {/* Eyebrow */}
            <div className="text-[10.5px] font-bold uppercase tracking-[0.26em] text-[#5B5247]">
              Discovery <span className="mx-2 text-[#9B8D7A]">—</span> Matching <span className="mx-2 text-[#9B8D7A]">—</span> Operations
            </div>

            {/* Dramatic Editorial Headline (Sansation font) */}
            <h1 className="text-[46px] sm:text-[58px] lg:text-[66px] leading-[1.01] tracking-[-0.025em] text-[#1D1B18] font-normal">
              Precision Parts<br />
              That <span className="text-[#7D5A3B] font-bold">Match</span>
            </h1>

            {/* Refined Subtitle */}
            <p className="text-[13.5px] sm:text-[14.5px] leading-relaxed text-[#433D35] max-w-md">
              Explainable spare-parts discovery across verified industrial suppliers, freshness-scored stock, and large-scale maintenance task control.
            </p>

            {/* Dual Luxury Action Buttons */}
            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <button
                onClick={() => onNavigate('matches')}
                className="luxury-dark-glass px-6 py-3 rounded-full text-[12.5px] font-bold tracking-wide inline-flex items-center gap-3 hover:scale-[1.02] transition cursor-pointer"
              >
                Explore Matches
                <ArrowRight className="w-4 h-4 text-[#D8CBB8]" />
              </button>

              <button
                onClick={() => onNavigate('finder')}
                className="inline-flex items-center gap-2.5 group cursor-pointer"
              >
                <span className="luxury-glass-strong w-10 h-10 rounded-full flex items-center justify-center text-[#1D1B18] group-hover:bg-[#24211D] group-hover:text-white transition">
                  <Sparkles className="w-4 h-4" />
                </span>
                <span className="text-[12.5px] font-bold text-[#2C2721] group-hover:text-[#7D5A3B] transition">
                  AI Quick Extract
                </span>
              </button>
            </div>
          </div>

          {/* Right-Aligned Architectural Principles Stack */}
          <div className="hidden lg:flex flex-col items-end text-right text-[10px] font-bold tracking-[0.22em] text-[#2F2B25]/80 uppercase space-y-1.5 pt-2 pr-2">
            <span>Exact MPN</span>
            <span>Explainable</span>
            <span>Verified</span>
            <span>Audit-Ready</span>
          </div>
        </div>

        {/* Bottom 3-Column Bento Showcase (exact match to reference bottom cards) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-stretch">
          {/* LEFT: Featured Request Carousel Card */}
          <div className="lg:col-span-5 luxury-glass-strong rounded-[26px] p-3.5 sm:p-4 flex flex-col sm:flex-row gap-4 items-stretch">
            <div className="relative sm:w-[44%] min-h-[150px] rounded-[20px] overflow-hidden shrink-0 bg-[#1D1B18]">
              <img
                src="/luxury-industrial-hero.jpg"
                alt="Featured spare part"
                onError={(e) => { e.currentTarget.style.display = 'none'; }}
                className="w-full h-full object-cover object-right scale-110"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#1D1B18]/75 via-transparent to-[#1D1B18]/25" />
              <span className="absolute top-3 left-3 text-[9px] font-bold tracking-[0.16em] uppercase px-2.5 py-1 rounded-full bg-white/85 text-[#1D1B18] backdrop-blur">
                Featured Request
              </span>
              <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-white text-[10px] font-bold">
                <span className="font-mono bg-[#1D1B18]/70 px-2 py-0.5 rounded-full backdrop-blur">
                  {featured?.mpn || 'MPN'}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#7D5A3B]/90 capitalize">
                  {featured?.urgency?.replace('_', ' ') || 'open'}
                </span>
              </div>
            </div>

            <div className="flex-1 flex flex-col justify-between min-w-0 py-0.5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-[15px] font-bold text-[#1D1B18] leading-snug line-clamp-2">
                    {featured?.title || 'No active requests'}
                  </h3>
                  <span className="text-[10.5px] font-mono text-[#6E6254] tabular-nums shrink-0">
                    {String(safeIdx + 1).padStart(2, '0')} / {String(Math.max(1, reqList.length)).padStart(2, '0')}
                  </span>
                </div>
                <p className="text-[11.5px] text-[#5C5347] leading-relaxed mt-1.5 line-clamp-2">
                  {featured?.free_text || 'Submit a natural-language request to discover verified nearby suppliers.'}
                </p>
                {featured && (
                  <button
                    onClick={() => onSelectRequest(featured)}
                    className="mt-2.5 inline-flex items-center gap-1.5 text-[11.5px] font-bold text-[#1D1B18] hover:text-[#7D5A3B] transition cursor-pointer"
                  >
                    View Matches <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between pt-3">
                <div className="flex items-center gap-1.5">
                  {reqList.slice(0, 5).map((_, idx) => (
                    <span
                      key={idx}
                      className={`h-1 rounded-full transition-all ${
                        idx === safeIdx ? 'w-5 bg-[#24211D]' : 'w-2 bg-[#1D1B18]/20'
                      }`}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={prevFeatured}
                    title="Previous request"
                    className="w-8 h-8 rounded-full border border-[#1D1B18]/15 bg-white/70 hover:bg-white text-[#1D1B18] flex items-center justify-center transition cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={nextFeatured}
                    title="Next request"
                    className="w-8 h-8 rounded-full bg-[#24211D] hover:bg-[#3A352E] text-[#F6F3EE] flex items-center justify-center transition cursor-pointer shadow"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* CENTER: Frosted 3-Metric Glass Capsule */}
          <div className="lg:col-span-4 luxury-glass rounded-[26px] px-6 py-5 flex items-center justify-between gap-4">
            <div className="flex flex-col gap-1.5 flex-1">
              <Package className="w-5 h-5 text-[#7D5A3B]" strokeWidth={1.7} />
              <div className="text-[28px] font-bold text-[#1D1B18] leading-none tabular-nums mt-1">
                {metrics?.active_listings ?? 0}+
              </div>
              <div className="text-[11px] text-[#5C5347]">Active Stock</div>
            </div>
            <div className="w-px h-14 bg-[#1D1B18]/10" />
            <div className="flex flex-col gap-1.5 flex-1">
              <ShieldCheck className="w-5 h-5 text-[#7D5A3B]" strokeWidth={1.7} />
              <div className="text-[28px] font-bold text-[#1D1B18] leading-none tabular-nums mt-1">
                {metrics?.verified_suppliers ?? 0}/{metrics?.total_suppliers ?? 0}
              </div>
              <div className="text-[11px] text-[#5C5347]">Verified Orgs</div>
            </div>
            <div className="w-px h-14 bg-[#1D1B18]/10" />
            <div className="flex flex-col gap-1.5 flex-1">
              <CheckCircle2 className="w-5 h-5 text-[#7D5A3B]" strokeWidth={1.7} />
              <div className="text-[28px] font-bold text-[#1D1B18] leading-none tabular-nums mt-1">
                {Math.round(metrics?.freshness_rate_pct ?? 0)}%
              </div>
              <div className="text-[11px] text-[#5C5347]">Fresh Stock</div>
            </div>
          </div>

          {/* RIGHT: Dark Obsidian Glass CTA Card (Task Control) */}
          <button
            onClick={() => onNavigate('tasks')}
            className="lg:col-span-3 luxury-dark-glass rounded-[26px] p-5 text-left flex flex-col justify-between group hover:scale-[1.015] transition cursor-pointer"
          >
            <div className="flex items-start justify-between">
              <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#9B7550] to-[#3B3025] flex items-center justify-center ring-2 ring-white/15">
                <CheckSquare className="w-5 h-5 text-[#F6F3EE]" />
              </div>
              <span className="w-9 h-9 rounded-full bg-[#F6F3EE] text-[#1D1B18] flex items-center justify-center group-hover:rotate-45 transition-transform">
                <ArrowUpRight className="w-4 h-4" />
              </span>
            </div>
            <div className="pt-4">
              <div className="text-[19px] font-bold text-[#F6F3EE] leading-tight">
                Industrial Task<br />Control
              </div>
              <div className="text-[11.5px] text-[#D8CBB8]/80 mt-1.5 tabular-nums">
                {metrics?.tasks_open ?? 0} open • {metrics?.tasks_critical ?? 0} critical SLA tasks
              </div>
            </div>
          </button>
        </div>
      </section>

      {/* ======= BELOW THE FOLD: MATCHING LUXURY OPERATIONAL TELEMETRY ======= */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-stretch pt-2">
        {/* Analytics Card */}
        <div className="xl:col-span-2 surface-card p-5 sm:p-6 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-full bg-[#24211D] text-[#D8CBB8] flex items-center justify-center">
                <Zap className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-[#1D1B18]">Network Performance</h3>
                <p className="text-[11px] text-[#6E6254]">Live weekly matches, inventory mix & task completion</p>
              </div>
            </div>
            <div className="inline-flex bg-[#1D1B18]/[0.06] p-1 rounded-full">
              {[
                { id: 'activity', label: 'Activity' },
                { id: 'categories', label: 'Inventory' },
                { id: 'tasks', label: 'Task Load' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setChartTab(t.id)}
                  className={`px-3.5 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                    chartTab === t.id
                      ? 'bg-[#24211D] text-[#F6F3EE] shadow-sm'
                      : 'text-[#5C5347] hover:text-[#1D1B18]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-[260px] w-full">
            {chartTab === 'activity' && (
              <ResponsiveContainer width="100%" height={260}>
                <AreaChart data={metrics?.activity_trend || []} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="bronzeGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#7D5A3B" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#7D5A3B" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="obsidianGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#24211D" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#24211D" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(29,27,24,0.08)" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#6E6254' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#6E6254' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 14, border: '1px solid rgba(255,255,255,0.8)', background: 'rgba(255,253,249,0.95)', fontSize: 12 }} />
                  <Area type="monotone" dataKey="matches" name="Eligible Matches" stroke="#7D5A3B" strokeWidth={2.5} fill="url(#bronzeGrad)" />
                  <Area type="monotone" dataKey="tasks_done" name="Tasks Completed" stroke="#24211D" strokeWidth={2.5} fill="url(#obsidianGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            )}

            {chartTab === 'categories' && (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={metrics?.category_breakdown || []} margin={{ top: 8, right: 8, left: -18, bottom: 22 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(29,27,24,0.08)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#6E6254' }} axisLine={false} tickLine={false} interval={0} angle={-14} textAnchor="end" height={52} />
                  <YAxis tick={{ fontSize: 11, fill: '#6E6254' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 14, border: '1px solid rgba(255,255,255,0.8)', background: 'rgba(255,253,249,0.95)', fontSize: 12 }} />
                  <Bar dataKey="count" name="Listings" fill="#24211D" radius={[8, 8, 0, 0]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            )}

            {chartTab === 'tasks' && (
              <div className="grid grid-cols-1 md:grid-cols-2 h-[260px] items-center gap-4">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={metrics?.task_status_breakdown || []} dataKey="count" nameKey="name" cx="50%" cy="50%" innerRadius={56} outerRadius={90} paddingAngle={3}>
                      {(metrics?.task_status_breakdown || []).map((entry, idx) => (
                        <Cell key={entry.key} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: 14, border: '1px solid rgba(255,255,255,0.8)', background: 'rgba(255,253,249,0.95)', fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="space-y-2">
                  {(metrics?.task_status_breakdown || []).map((s, idx) => (
                    <div key={s.key} className="flex items-center justify-between text-xs px-3 py-2 rounded-xl bg-white/60 border border-white/80">
                      <span className="flex items-center gap-2 font-bold text-[#2E2A24]">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }} />
                        {s.name}
                      </span>
                      <span className="font-bold text-[#1D1B18] tabular-nums">{s.count}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Priority To-Do Checklist */}
        <div className="surface-card p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#1D1B18]">Priority Action Queue</h3>
              <p className="text-[11px] text-[#6E6254]">Role: <span className="uppercase font-bold text-[#7D5A3B]">{role}</span></p>
            </div>
            <button onClick={() => onNavigate('tasks')} className="text-xs font-bold text-[#7D5A3B] hover:text-[#1D1B18] inline-flex items-center gap-1 cursor-pointer">
              All <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="space-y-2.5 flex-1">
            {priorityTasks.map((t) => {
              const p = PRIORITY_STYLES[t.priority] || PRIORITY_STYLES.medium;
              return (
                <div key={t.id} className="p-3 rounded-2xl bg-white/65 hover:bg-white border border-white/85 transition flex items-start gap-2.5">
                  <button
                    onClick={() => onToggleTaskDone(t)}
                    title="Complete task"
                    className="mt-0.5 w-4 h-4 rounded-full border border-[#7D5A3B]/50 hover:bg-[#24211D] hover:border-[#24211D] shrink-0 transition cursor-pointer"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-[#1D1B18] truncate">{t.title}</div>
                    <div className="flex items-center gap-2 mt-1.5 text-[10px]">
                      <span className={`px-1.5 py-0.5 rounded-full font-bold border leading-none ${p.cls}`}>{p.label}</span>
                      <span className="text-[#6E6254] truncate">{t.assignee_name}</span>
                      <span className="text-[#8E8070] ml-auto tabular-nums inline-flex items-center gap-0.5">
                        <Clock className="w-2.5 h-2.5" /> {timeUntil(t.due_date)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Active Buyer Requests Table */}
      <section className="surface-card overflow-hidden">
        <div className="px-6 py-4 border-b border-[#1D1B18]/8 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Layers className="w-4 h-4 text-[#7D5A3B]" />
            <h3 className="text-sm font-bold text-[#1D1B18]">Active Buyer Requests</h3>
          </div>
          <button onClick={() => onNavigate('requests')} className="text-xs font-bold text-[#7D5A3B] hover:text-[#1D1B18] inline-flex items-center gap-1 cursor-pointer">
            Manage Queue <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-[#1D1B18]/[0.03] text-[10px] uppercase tracking-[0.12em] text-[#6E6254]">
                <th className="py-3 pl-6 pr-3 font-bold">Request & Cluster</th>
                <th className="py-3 px-3 font-bold">MPN</th>
                <th className="py-3 px-3 font-bold text-right">Qty</th>
                <th className="py-3 px-3 font-bold">Urgency</th>
                <th className="py-3 pl-3 pr-6 font-bold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1D1B18]/[0.06]">
              {reqList.slice(0, 5).map((r) => (
                <tr key={r.id} className="hover:bg-white/60 transition">
                  <td className="py-3.5 pl-6 pr-3">
                    <div className="font-bold text-[#1D1B18]">{r.title}</div>
                    <div className="text-[10.5px] text-[#6E6254]">{r.delivery_cluster} • {r.buyer_name}</div>
                  </td>
                  <td className="py-3.5 px-3 font-mono font-bold text-[#3D372F]">{r.mpn || '—'}</td>
                  <td className="py-3.5 px-3 font-bold text-[#1D1B18] text-right tabular-nums">{r.quantity}</td>
                  <td className="py-3.5 px-3">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#1D1B18]/[0.06] text-[#2E2923] capitalize">
                      {r.urgency.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="py-3.5 pl-3 pr-6 text-right">
                    <button
                      onClick={() => onSelectRequest(r)}
                      className="px-3.5 py-1.5 rounded-full bg-[#24211D] hover:bg-[#7D5A3B] text-[#F6F3EE] text-[11px] font-bold transition cursor-pointer"
                    >
                      Matches
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

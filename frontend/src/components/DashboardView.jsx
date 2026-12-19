import React, { useState } from 'react';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid,
  PieChart, Pie, Cell, AreaChart, Area
} from 'recharts';
import {
  Sparkles, Package, CheckCircle2, AlertTriangle, Clock, ShieldCheck,
  TrendingUp, CheckSquare, ArrowRight, Activity, Layers, Zap
} from 'lucide-react';
import { PRIORITY_STYLES, timeUntil } from '../lib/api';

const PIE_COLORS = ['#0f766e', '#6d28d9', '#0284c7', '#d97706', '#e11d48'];

export default function DashboardView({
  metrics,
  tasks,
  requests,
  onNavigate,
  onToggleTaskDone,
  onSelectRequest,
  role,
}) {
  const [chartTab, setChartTab] = useState('activity');

  const today = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const roleGreeting =
    role === 'supplier'
      ? 'Inventory Lead'
      : role === 'admin'
      ? 'Network Admin'
      : 'Maintenance Lead';

  const kpiCards = [
    {
      label: 'ACTIVE LISTINGS',
      value: metrics?.active_listings ?? 0,
      sub: `${metrics?.total_listings ?? 0} total catalogued parts`,
      accent: 'border-t-violet-500',
      iconBg: 'bg-violet-50 text-violet-600',
      barColor: 'bg-violet-500',
      barPct: Math.min(100, Math.round(((metrics?.active_listings || 0) / Math.max(1, metrics?.total_listings || 1)) * 100)),
      icon: Package,
    },
    {
      label: 'STOCK FRESHNESS',
      value: `${metrics?.freshness_rate_pct ?? 0}%`,
      sub: `${metrics?.fresh_listings ?? 0} confirmed within 7d`,
      accent: 'border-t-emerald-500',
      iconBg: 'bg-emerald-50 text-emerald-600',
      barColor: 'bg-emerald-500',
      barPct: Math.round(metrics?.freshness_rate_pct ?? 0),
      icon: CheckCircle2,
    },
    {
      label: 'OPEN REQUESTS',
      value: metrics?.open_requests ?? 0,
      sub: `${metrics?.urgent_requests ?? 0} production-stopped`,
      accent: 'border-t-sky-500',
      iconBg: 'bg-sky-50 text-sky-600',
      barColor: 'bg-sky-500',
      barPct: Math.min(100, Math.round(((metrics?.open_requests || 0) / Math.max(1, metrics?.total_requests || 1)) * 100)),
      icon: Activity,
    },
    {
      label: 'TASK COMPLETION',
      value: `${metrics?.task_completion_pct ?? 0}%`,
      sub: `${metrics?.tasks_done ?? 0}/${metrics?.total_tasks ?? 0} industrial tasks done`,
      accent: 'border-t-amber-500',
      iconBg: 'bg-amber-50 text-amber-600',
      barColor: 'bg-amber-500',
      barPct: Math.round(metrics?.task_completion_pct ?? 0),
      icon: CheckSquare,
    },
    {
      label: 'STALE ALERTS',
      value: metrics?.stale_listings ?? 0,
      sub: 'Require physical recount (>14d)',
      accent: 'border-t-rose-500',
      iconBg: 'bg-rose-50 text-rose-600',
      barColor: 'bg-rose-500',
      barPct: Math.min(100, Math.max(10, Math.round(((metrics?.stale_listings || 0) / Math.max(1, metrics?.active_listings || 1)) * 100))),
      icon: AlertTriangle,
    },
    {
      label: 'SUPPLIER TRUST',
      value: `${metrics?.avg_supplier_reliability_pct ?? 0}%`,
      sub: `${metrics?.verified_suppliers ?? 0}/${metrics?.total_suppliers ?? 0} verified orgs`,
      accent: 'border-t-teal-600',
      iconBg: 'bg-teal-50 text-teal-700',
      barColor: 'bg-teal-600',
      barPct: Math.round(metrics?.avg_supplier_reliability_pct ?? 0),
      icon: ShieldCheck,
    },
    {
      label: 'MEDIAN RESPONSE',
      value: `${metrics?.median_response_mins ?? 22}m`,
      sub: 'Avg supplier quote latency',
      accent: 'border-t-indigo-500',
      iconBg: 'bg-indigo-50 text-indigo-600',
      barColor: 'bg-indigo-500',
      barPct: 72,
      icon: Clock,
    },
    {
      label: 'MATCH OFFERS',
      value: metrics?.total_offers ?? 0,
      sub: `${metrics?.accepted_offers ?? 0} accepted for dispatch`,
      accent: 'border-t-purple-500',
      iconBg: 'bg-purple-50 text-purple-600',
      barColor: 'bg-purple-500',
      barPct: Math.min(100, Math.max(20, Math.round(((metrics?.accepted_offers || 0) / Math.max(1, metrics?.total_offers || 1)) * 100))),
      icon: TrendingUp,
    },
  ];

  const priorityTasks = (tasks || []).filter((t) => t.status !== 'done').slice(0, 5);
  const urgentReqs = (requests || []).slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Industrial Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-[#141022] text-white shadow-lg border border-[#241E3A]">
        <img
          src="/hero-industrial.jpg"
          alt="Industrial workspace"
          onError={(e) => { e.currentTarget.style.display = 'none'; }}
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#141022]/96 via-[#141022]/78 to-[#0F4C44]/55" />

        <div className="relative z-10 px-6 md:px-8 py-6 md:py-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-bold tracking-wide text-amber-200 backdrop-blur">
                <Zap className="w-3 h-3" /> {today}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/35 text-[10px] font-bold uppercase tracking-[0.14em] text-emerald-200">
                INDUSTRIAL WORKSPACE
              </span>
            </div>
            <div className="pt-1 text-xs font-bold uppercase tracking-[0.14em] text-violet-300">
              Welcome back
            </div>
            <h2 className="text-3xl md:text-[36px] font-bold tracking-tight text-white leading-none">
              {roleGreeting}
            </h2>
            <p className="text-[13px] text-slate-200/90 max-w-xl leading-relaxed pt-1">
              Discover verified spare parts across the MIDC Nagpur cluster, inspect explainable match scores, and coordinate large-scale maintenance to-do tasks with full auditability.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              onClick={() => onNavigate('finder')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-slate-900 font-bold text-xs md:text-sm hover:bg-emerald-50 transition shadow-md cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-violet-600" />
              New Part Request
            </button>
            <button
              onClick={() => onNavigate('tasks')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-white font-bold text-xs md:text-sm backdrop-blur transition cursor-pointer"
            >
              <CheckSquare className="w-4 h-4 text-emerald-300" />
              Open Task Board
            </button>
          </div>
        </div>
      </section>

      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div>
          <h3 className="text-[15px] font-bold text-slate-900 leading-tight">Operational Metrics</h3>
          <p className="text-xs text-slate-500 mt-0.5">Live telemetry from inventory, matching engine & industrial task board</p>
        </div>
        <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-white text-slate-600 border border-slate-200 shadow-xs">
          Simulated Nagpur Cluster
        </span>
      </div>

      {/* Perfectly Balanced 4x2 KPI Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className={`kpi-card border-t-[3px] ${card.accent} p-4 h-full flex flex-col justify-between`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                    {card.label}
                  </div>
                  <div className="text-[28px] font-bold text-slate-900 leading-tight mt-1.5 tabular-nums">
                    {card.value}
                  </div>
                  <div className="text-[11.5px] text-slate-500 mt-1 truncate">{card.sub}</div>
                </div>
                <div className={`w-10 h-10 rounded-xl ${card.iconBg} flex items-center justify-center shrink-0`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-4 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full ${card.barColor} rounded-full transition-[width] duration-500`}
                  style={{ width: `${card.barPct}%` }}
                />
              </div>
            </div>
          );
        })}
      </section>

      {/* Equal-Height Analytics + Priority Task Queue Row */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-stretch">
        {/* Tabbed Performance Overview */}
        <div className="xl:col-span-2 surface-card p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                <Zap className="w-4 h-4 fill-amber-400" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 leading-tight">Performance Overview</h3>
                <p className="text-[11px] text-slate-400">Weekly throughput, stock distribution & task load</p>
              </div>
            </div>
            <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200/70">
              {[
                { id: 'activity', label: 'Activity' },
                { id: 'categories', label: 'Inventory' },
                { id: 'tasks', label: 'Task Load' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setChartTab(t.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    chartTab === t.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 min-h-[280px] w-full">
            {chartTab === 'activity' && (
              <ResponsiveContainer width="100%" height={280}>
                <AreaChart data={metrics?.activity_trend || []} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="emeraldGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0f766e" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#0f766e" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="violetGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6d28d9" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#6d28d9" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 }} />
                  <Area type="monotone" dataKey="matches" name="Eligible Matches" stroke="#0f766e" strokeWidth={2.5} fill="url(#emeraldGrad)" />
                  <Area type="monotone" dataKey="tasks_done" name="Tasks Completed" stroke="#6d28d9" strokeWidth={2.5} fill="url(#violetGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            )}

            {chartTab === 'categories' && (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={metrics?.category_breakdown || []} margin={{ top: 8, right: 8, left: -18, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} interval={0} angle={-14} textAnchor="end" height={54} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 }} />
                  <Bar dataKey="count" name="Listings" fill="#0f766e" radius={[6, 6, 0, 0]} maxBarSize={44} />
                </BarChart>
              </ResponsiveContainer>
            )}

            {chartTab === 'tasks' && (
              <div className="grid grid-cols-1 md:grid-cols-2 h-[280px] items-center gap-4">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={metrics?.task_status_breakdown || []}
                      dataKey="count"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={58}
                      outerRadius={92}
                      paddingAngle={3}
                    >
                      {(metrics?.task_status_breakdown || []).map((entry, idx) => (
                        <Cell key={entry.key} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="space-y-2 pr-2">
                  {(metrics?.task_status_breakdown || []).map((s, idx) => (
                    <div key={s.key} className="flex items-center justify-between text-xs px-3 py-2 rounded-xl bg-slate-50 border border-slate-100">
                      <span className="flex items-center gap-2 font-bold text-slate-700">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }} />
                        {s.name}
                      </span>
                      <span className="font-bold text-slate-900 tabular-nums">{s.count}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Equal-Height Priority To-Do Queue */}
        <div className="surface-card p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3.5">
            <div>
              <h3 className="text-sm font-bold text-slate-900 leading-tight">Priority To-Do Queue</h3>
              <p className="text-[11px] text-slate-400 mt-0.5">Top open industrial action items</p>
            </div>
            <button
              onClick={() => onNavigate('tasks')}
              className="text-xs font-bold text-emerald-700 hover:text-emerald-900 inline-flex items-center gap-1 cursor-pointer"
            >
              View all <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="space-y-2.5 flex-1">
            {priorityTasks.map((t) => {
              const pStyle = PRIORITY_STYLES[t.priority] || PRIORITY_STYLES.medium;
              return (
                <div
                  key={t.id}
                  className="p-3 rounded-xl border border-slate-200/80 hover:border-emerald-300 bg-slate-50/60 hover:bg-white transition flex items-start gap-2.5"
                >
                  <button
                    onClick={() => onToggleTaskDone(t)}
                    title="Mark task done"
                    className="mt-0.5 w-4 h-4 rounded border border-slate-300 hover:border-emerald-600 hover:bg-emerald-50 flex items-center justify-center shrink-0 transition cursor-pointer"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-slate-800 leading-snug line-clamp-1">
                      {t.title}
                    </div>
                    <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                      <span className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded border leading-none ${pStyle.cls}`}>
                        {pStyle.label}
                      </span>
                      <span className="text-[10.5px] text-slate-500 truncate">{t.assignee_name}</span>
                      <span className="text-[10px] text-slate-400 ml-auto tabular-nums">{timeUntil(t.due_date)}</span>
                    </div>
                  </div>
                </div>
              );
            })}
            {priorityTasks.length === 0 && (
              <div className="flex-1 flex items-center justify-center py-10 text-xs text-slate-400">
                All industrial tasks completed!
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Recent Buyer Requests Table */}
      <section className="surface-card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 leading-tight">Recent Buyer Requests</h3>
              <p className="text-[11px] text-slate-400">Click "View Matches" to inspect explainable RankScore results</p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('requests')}
            className="text-xs font-bold text-emerald-700 hover:text-emerald-900 inline-flex items-center gap-1 cursor-pointer"
          >
            Manage Queue <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-slate-50/90 border-b border-slate-200/80 text-[10px] uppercase tracking-[0.1em] text-slate-400">
                <th className="py-3 pl-5 pr-3 font-bold">Request & Cluster</th>
                <th className="py-3 px-3 font-bold">MPN</th>
                <th className="py-3 px-3 font-bold text-right">Qty</th>
                <th className="py-3 px-3 font-bold">Urgency</th>
                <th className="py-3 px-3 font-bold">Status</th>
                <th className="py-3 pl-3 pr-5 font-bold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {urgentReqs.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/80 transition">
                  <td className="py-3.5 pl-5 pr-3">
                    <div className="font-bold text-slate-900">{r.title}</div>
                    <div className="text-[10.5px] text-slate-400 mt-0.5">{r.delivery_cluster} • {r.buyer_name}</div>
                  </td>
                  <td className="py-3.5 px-3 font-mono text-[11px] font-bold text-slate-700">{r.mpn || '—'}</td>
                  <td className="py-3.5 px-3 font-bold text-slate-800 text-right tabular-nums">{r.quantity}</td>
                  <td className="py-3.5 px-3">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${
                      r.urgency === 'production_stopped'
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : r.urgency === 'high'
                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                        : 'bg-sky-50 text-sky-700 border-sky-200'
                    }`}>
                      {r.urgency.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="py-3.5 px-3">
                    <span className="capitalize text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                      {r.status}
                    </span>
                  </td>
                  <td className="py-3.5 pl-3 pr-5 text-right">
                    <button
                      onClick={() => onSelectRequest(r)}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold transition shadow-xs cursor-pointer"
                    >
                      View Matches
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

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
      barW: 'w-4/5',
      icon: Package,
    },
    {
      label: 'STOCK FRESHNESS',
      value: `${metrics?.freshness_rate_pct ?? 0}%`,
      sub: `${metrics?.fresh_listings ?? 0} confirmed within 7d`,
      accent: 'border-t-emerald-500',
      iconBg: 'bg-emerald-50 text-emerald-600',
      barColor: 'bg-emerald-500',
      barW: 'w-3/4',
      icon: CheckCircle2,
    },
    {
      label: 'OPEN REQUESTS',
      value: metrics?.open_requests ?? 0,
      sub: `${metrics?.urgent_requests ?? 0} production-stopped`,
      accent: 'border-t-sky-500',
      iconBg: 'bg-sky-50 text-sky-600',
      barColor: 'bg-sky-500',
      barW: 'w-2/3',
      icon: Activity,
    },
    {
      label: 'TASK COMPLETION',
      value: `${metrics?.task_completion_pct ?? 0}%`,
      sub: `${metrics?.tasks_done ?? 0}/${metrics?.total_tasks ?? 0} industrial tasks done`,
      accent: 'border-t-amber-500',
      iconBg: 'bg-amber-50 text-amber-600',
      barColor: 'bg-amber-500',
      barW: 'w-1/2',
      icon: CheckSquare,
    },
    {
      label: 'STALE ALERTS',
      value: metrics?.stale_listings ?? 0,
      sub: 'Require physical recount (>14d)',
      accent: 'border-t-rose-500',
      iconBg: 'bg-rose-50 text-rose-600',
      barColor: 'bg-rose-500',
      barW: 'w-1/3',
      icon: AlertTriangle,
    },
    {
      label: 'SUPPLIER TRUST',
      value: `${metrics?.avg_supplier_reliability_pct ?? 0}%`,
      sub: `${metrics?.verified_suppliers ?? 0}/${metrics?.total_suppliers ?? 0} verified orgs`,
      accent: 'border-t-teal-600',
      iconBg: 'bg-teal-50 text-teal-700',
      barColor: 'bg-teal-600',
      barW: 'w-11/12',
      icon: ShieldCheck,
    },
    {
      label: 'MEDIAN RESPONSE',
      value: `${metrics?.median_response_mins ?? 22}m`,
      sub: 'Avg supplier quote latency',
      accent: 'border-t-indigo-500',
      iconBg: 'bg-indigo-50 text-indigo-600',
      barColor: 'bg-indigo-500',
      barW: 'w-3/5',
      icon: Clock,
    },
    {
      label: 'MATCH OFFERS',
      value: metrics?.total_offers ?? 0,
      sub: `${metrics?.accepted_offers ?? 0} accepted for dispatch`,
      accent: 'border-t-purple-500',
      iconBg: 'bg-purple-50 text-purple-600',
      barColor: 'bg-purple-500',
      barW: 'w-2/3',
      icon: TrendingUp,
    },
  ];

  const priorityTasks = (tasks || []).filter((t) => t.status !== 'done').slice(0, 5);
  const urgentReqs = (requests || []).slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Industrial Hero Banner (Reference Image 1) */}
      <section className="relative overflow-hidden rounded-2xl bg-[#141022] text-white shadow-lg border border-[#241E3A]">
        <img
          src="/hero-industrial.jpg"
          alt="Industrial workspace"
          onError={(e) => { e.currentTarget.style.display = 'none'; }}
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#141022]/95 via-[#141022]/75 to-[#0F4C44]/55" />

        <div className="relative z-10 px-6 md:px-8 py-7 md:py-9 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-bold tracking-wide text-amber-200 backdrop-blur">
                <Zap className="w-3 h-3" /> {today}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/35 text-[10px] font-bold uppercase tracking-widest text-emerald-200">
                INDUSTRIAL WORKSPACE
              </span>
            </div>
            <div className="text-sm text-violet-300 font-bold tracking-wide">
              Welcome back,
            </div>
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-white">
              {roleGreeting}
            </h2>
            <p className="text-sm text-slate-200/90 max-w-xl">
              Discover verified spare parts across the MIDC Nagpur cluster, inspect explainable match scores, and execute large-scale maintenance to-do tasks with full auditability.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              onClick={() => onNavigate('finder')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-slate-900 font-bold text-sm hover:bg-emerald-50 transition shadow-md"
            >
              <Sparkles className="w-4 h-4 text-violet-600" />
              New Part Request
            </button>
            <button
              onClick={() => onNavigate('tasks')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-white font-bold text-sm backdrop-blur transition"
            >
              <CheckSquare className="w-4 h-4 text-emerald-300" />
              Open Task Board
            </button>
          </div>
        </div>
      </section>

      {/* Overview Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold text-slate-900">Operational Overview</h3>
          <p className="text-xs text-slate-500">Live metrics from your PartBridge inventory, matching engine & task queue</p>
        </div>
        <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
          Simulated Cluster Data
        </span>
      </div>

      {/* 4x2 KPI Card Grid (Reference Image 1) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className={`kpi-card border-t-[3px] ${card.accent} p-4 flex flex-col justify-between`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                    {card.label}
                  </div>
                  <div className="text-[28px] font-bold text-slate-900 leading-tight mt-1">
                    {card.value}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">{card.sub}</div>
                </div>
                <div className={`w-10 h-10 rounded-xl ${card.iconBg} flex items-center justify-center shrink-0`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-4 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                <div className={`h-full ${card.barColor} ${card.barW} rounded-full`} />
              </div>
            </div>
          );
        })}
      </section>

      {/* Performance Overview + Industrial Task Quick Checklist (Reference Images 1 & 2) */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Tabbed Analytics Panel */}
        <div className="xl:col-span-2 bg-white border border-slate-200/90 rounded-2xl p-5 shadow-sm flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-500 fill-amber-400" />
              <h3 className="text-sm font-bold text-slate-900">Performance Overview</h3>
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
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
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

          <div className="h-[260px] w-full">
            {chartTab === 'activity' && (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={metrics?.activity_trend || []}>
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
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={metrics?.category_breakdown || []} margin={{ left: -12 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} interval={0} angle={-12} textAnchor="end" height={50} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 }} />
                  <Bar dataKey="count" name="Listings" fill="#0f766e" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}

            {chartTab === 'tasks' && (
              <div className="grid grid-cols-1 md:grid-cols-2 h-full items-center gap-4">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={metrics?.task_status_breakdown || []}
                      dataKey="count"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={88}
                      paddingAngle={3}
                    >
                      {(metrics?.task_status_breakdown || []).map((entry, idx) => (
                        <Cell key={entry.key} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="space-y-2 pr-4">
                  {(metrics?.task_status_breakdown || []).map((s, idx) => (
                    <div key={s.key} className="flex items-center justify-between text-xs px-3 py-2 rounded-xl bg-slate-50 border border-slate-100">
                      <span className="flex items-center gap-2 font-bold text-slate-700">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }} />
                        {s.name}
                      </span>
                      <span className="font-bold text-slate-900">{s.count}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Industrial To-Do Priority Queue (Inspired by Image 2 checklist panel) */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Priority To-Do Queue</h3>
              <p className="text-[11px] text-slate-500">Top industrial action items</p>
            </div>
            <button
              onClick={() => onNavigate('tasks')}
              className="text-xs font-bold text-emerald-700 hover:text-emerald-900 inline-flex items-center gap-1"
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
                  className="p-3 rounded-xl border border-slate-200/80 hover:border-emerald-300 bg-slate-50/50 transition flex items-start gap-2.5"
                >
                  <button
                    onClick={() => onToggleTaskDone(t)}
                    title="Mark task done"
                    className="mt-0.5 w-4 h-4 rounded border border-slate-300 hover:border-emerald-600 hover:bg-emerald-50 flex items-center justify-center shrink-0 transition"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-slate-800 leading-snug line-clamp-1">
                      {t.title}
                    </div>
                    <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${pStyle.cls}`}>
                        {pStyle.label}
                      </span>
                      <span className="text-[10px] text-slate-500">{t.assignee_name}</span>
                      <span className="text-[10px] text-slate-400 ml-auto">{timeUntil(t.due_date)}</span>
                    </div>
                  </div>
                </div>
              );
            })}
            {priorityTasks.length === 0 && (
              <div className="text-center py-8 text-xs text-slate-400">
                All industrial tasks completed!
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Active Requests Table Preview */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-emerald-700" />
            <h3 className="text-sm font-bold text-slate-900">Recent Buyer Requests</h3>
          </div>
          <button
            onClick={() => onNavigate('requests')}
            className="text-xs font-bold text-emerald-700 hover:text-emerald-900 inline-flex items-center gap-1"
          >
            Manage Queue <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-400">
                <th className="py-2.5 pr-3 font-bold">Request</th>
                <th className="py-2.5 px-3 font-bold">MPN</th>
                <th className="py-2.5 px-3 font-bold">Qty</th>
                <th className="py-2.5 px-3 font-bold">Urgency</th>
                <th className="py-2.5 px-3 font-bold">Status</th>
                <th className="py-2.5 pl-3 font-bold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {urgentReqs.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70 transition">
                  <td className="py-3 pr-3 font-bold text-slate-800">
                    <div>{r.title}</div>
                    <div className="text-[10px] font-normal text-slate-400">{r.delivery_cluster} • {r.buyer_name}</div>
                  </td>
                  <td className="py-3 px-3 font-mono text-[11px] text-slate-700">{r.mpn || '—'}</td>
                  <td className="py-3 px-3 font-bold text-slate-700">{r.quantity}</td>
                  <td className="py-3 px-3">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      r.urgency === 'production_stopped'
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : r.urgency === 'high'
                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                        : 'bg-sky-50 text-sky-700 border-sky-200'
                    }`}>
                      {r.urgency.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <span className="capitalize font-bold text-slate-600">{r.status}</span>
                  </td>
                  <td className="py-3 pl-3 text-right">
                    <button
                      onClick={() => onSelectRequest(r)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold transition"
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

import React, { useState } from 'react';
import {
  LayoutDashboard, Sparkles, GitCompare, ClipboardList, CheckSquare,
  Package, MessageSquare, ShieldCheck, Search, Bell, ChevronDown,
  PanelLeftClose, PanelLeftOpen, Layers, UploadCloud, Zap, CheckCircle2,
  Building2, RefreshCw, AlertTriangle
} from 'lucide-react';

const NAV_GROUPS = [
  {
    label: 'WORKSPACE',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, badge: null },
      { id: 'tasks', label: 'Task Board', icon: CheckSquare, badgeKey: 'tasksOpen' },
    ],
  },
  {
    label: 'DISCOVERY & MATCH',
    items: [
      { id: 'finder', label: 'AI Part Finder', icon: Sparkles, badge: 'AI' },
      { id: 'matches', label: 'Match Results', icon: GitCompare, badge: null },
      { id: 'requests', label: 'Request Queue', icon: ClipboardList, badgeKey: 'openRequests' },
    ],
  },
  {
    label: 'SUPPLY OPERATIONS',
    items: [
      { id: 'inventory', label: 'Inventory Hub', icon: Package, badgeKey: 'staleListings', warn: true },
      { id: 'offers', label: 'Enquiries & Quotes', icon: MessageSquare, badgeKey: 'pendingOffers' },
    ],
  },
  {
    label: 'GOVERNANCE',
    items: [
      { id: 'admin', label: 'Admin & QA Suite', icon: ShieldCheck, badge: '8/8' },
    ],
  },
];

const ROLES = [
  { id: 'buyer', name: 'Arjun Deshmukh', title: 'Maintenance Lead', org: 'Vidarbha Precision Forge', initials: 'AD', color: 'from-emerald-500 to-teal-700' },
  { id: 'supplier', name: 'Priya Kulkarni', title: 'Inventory Manager', org: 'Deccan Bearings & Drives', initials: 'PK', color: 'from-violet-500 to-purple-700' },
  { id: 'admin', name: 'Rohan Joshi', title: 'Network Admin', org: 'PartBridge Ops Hub', initials: 'RJ', color: 'from-sky-500 to-indigo-700' },
];

export default function Layout({
  activeTab,
  setActiveTab,
  role,
  setRole,
  metrics,
  globalSearch,
  setGlobalSearch,
  onQuickAction,
  children,
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const currentUser = ROLES.find((r) => r.id === role) || ROLES[0];

  const badgeValues = {
    tasksOpen: metrics?.tasks_open || 0,
    openRequests: metrics?.open_requests || 0,
    staleListings: metrics?.stale_listings || 0,
    pendingOffers: metrics ? Math.max(0, (metrics.total_offers || 0) - (metrics.accepted_offers || 0)) : 0,
  };

  const activeLabel =
    NAV_GROUPS.flatMap((g) => g.items).find((i) => i.id === activeTab)?.label || 'Overview';

  return (
    <div className="min-h-screen flex bg-[#F4F6FA] text-slate-900">
      {/* Left Obsidian Sidebar (Reference Image 1 aesthetic) */}
      <aside
        className={`${
          collapsed ? 'w-[78px]' : 'w-[264px]'
        } shrink-0 bg-[#141022] text-slate-200 flex flex-col border-r border-[#241E3A] transition-all duration-200 sticky top-0 h-screen z-30`}
      >
        {/* Brand Header */}
        <div className="px-4 pt-5 pb-4 flex items-center justify-between gap-2">
          <button
            onClick={() => setActiveTab('dashboard')}
            className="flex items-center gap-2.5 text-left group min-w-0"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 via-teal-600 to-violet-600 flex items-center justify-center shadow-lg shadow-emerald-950/50 shrink-0">
              <Layers className="w-5 h-5 text-white" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="text-[17px] font-bold tracking-tight text-white leading-none">
                  PartBridge<span className="text-emerald-400">.io</span>
                </div>
                <div className="text-[10px] text-slate-400 tracking-wider uppercase mt-0.5">
                  Industrial Network
                </div>
              </div>
            )}
          </button>
          <button
            onClick={() => setCollapsed((c) => !c)}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="w-7 h-7 rounded-lg bg-[#1F1A33] hover:bg-[#2B2447] text-slate-400 hover:text-white flex items-center justify-center transition shrink-0"
          >
            {collapsed ? <PanelLeftOpen className="w-3.5 h-3.5" /> : <PanelLeftClose className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Workspace Chip */}
        {!collapsed && (
          <div className="px-4 space-y-2.5 mb-3">
            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#1D1730] border border-[#2C2446]">
              <div className="flex items-center gap-2 min-w-0">
                <Building2 className="w-4 h-4 text-violet-400 shrink-0" />
                <span className="text-xs font-bold text-slate-100 truncate tracking-wide">
                  MIDC CLUSTER WS
                </span>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </div>

            {/* Sidebar Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && globalSearch.trim()) {
                    setActiveTab('inventory');
                  }
                }}
                placeholder="Search MPN, part, task..."
                className="w-full pl-8 pr-10 py-2 rounded-xl bg-[#1B162C] border border-[#2B2344] text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/70 transition"
              />
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[9px] text-slate-500 border border-[#2D2645] rounded px-1 py-0.5">
                ⌘K
              </span>
            </div>

            {/* Live Pro/Enterprise Status Card */}
            <button
              onClick={() => setActiveTab('admin')}
              className="w-full text-left p-2.5 rounded-xl bg-gradient-to-r from-[#261D42] to-[#192E32] border border-violet-500/30 hover:border-emerald-400/50 transition group"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-amber-400/95 text-slate-950 flex items-center justify-center shrink-0">
                  <Zap className="w-4 h-4 fill-slate-950" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white group-hover:text-emerald-300 transition">
                    Enterprise Demo Mode
                  </div>
                  <div className="text-[10px] text-slate-300 truncate">
                    Simulated Nagpur Cluster • Live API
                  </div>
                </div>
              </div>
            </button>
          </div>
        )}

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto sidebar-scroll px-3 py-2 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              {!collapsed && (
                <div className="px-3 mb-1.5 text-[10px] font-bold tracking-[0.14em] text-slate-500">
                  {group.label}
                </div>
              )}
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  const badgeVal = item.badgeKey ? badgeValues[item.badgeKey] : item.badge;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setActiveTab(item.id)}
                      title={collapsed ? item.label : undefined}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-[13px] transition relative ${
                        active
                          ? 'bg-gradient-to-r from-violet-600/90 to-emerald-600/80 text-white font-bold shadow-md shadow-violet-950/50'
                          : 'text-slate-300 hover:bg-[#1E1833] hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`} />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </div>
                      {!collapsed && badgeVal !== null && badgeVal !== 0 && (
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full leading-none ${
                            active
                              ? 'bg-white/25 text-white'
                              : item.warn
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              : 'bg-emerald-500/20 text-emerald-300'
                          }`}
                        >
                          {badgeVal}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom Role Switcher & User Profile Card */}
        <div className="p-3 border-t border-[#241E3A] bg-[#110D1D]">
          {!collapsed ? (
            <div className="rounded-xl bg-[#1C1630] border border-[#2C2446] p-3">
              <div className="flex items-center gap-2.5 mb-2.5">
                <div className={`w-9 h-9 rounded-full bg-gradient-to-br ${currentUser.color} text-white font-bold text-xs flex items-center justify-center shrink-0 ring-2 ring-white/10`}>
                  {currentUser.initials}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">{currentUser.name}</div>
                  <div className="text-[10px] text-emerald-300 truncate">{currentUser.title}</div>
                </div>
              </div>
              <div className="text-[10px] text-slate-400 uppercase tracking-wider mb-1.5">Switch Demo Role</div>
              <div className="grid grid-cols-3 gap-1">
                {ROLES.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => setRole(r.id)}
                    className={`py-1 rounded-lg text-[10px] font-bold capitalize transition ${
                      role === r.id
                        ? 'bg-emerald-500 text-slate-950 shadow'
                        : 'bg-[#141022] text-slate-400 hover:text-white'
                    }`}
                  >
                    {r.id}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex justify-center">
              <button
                onClick={() => {
                  const idx = ROLES.findIndex((r) => r.id === role);
                  setRole(ROLES[(idx + 1) % ROLES.length].id);
                }}
                title={`Role: ${role} (click to switch)`}
                className={`w-9 h-9 rounded-full bg-gradient-to-br ${currentUser.color} text-white font-bold text-xs flex items-center justify-center`}
              >
                {currentUser.initials}
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top White Navigation Bar (Reference Image 1) */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200/80 px-6 py-3 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
              {activeTab.toUpperCase()} <span className="mx-1">•</span> MIDC CLUSTER WS
            </div>
            <h1 className="text-xl font-bold text-slate-900 leading-tight truncate">
              {activeLabel}
            </h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={() => setActiveTab('inventory')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold hover:bg-emerald-100 transition"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {metrics?.active_listings ?? 0} Active Stock
            </button>

            <button
              onClick={onQuickAction?.refresh}
              title="Refresh live data"
              className="w-9 h-9 rounded-full border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-600 transition"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            {/* Notifications Popover */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((o) => !o)}
                className="w-9 h-9 rounded-full border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-600 relative transition"
              >
                <Bell className="w-4 h-4" />
                {((metrics?.urgent_requests || 0) + (metrics?.stale_listings || 0)) > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-violet-600 text-white text-[9px] font-bold flex items-center justify-center">
                    {(metrics?.urgent_requests || 0) + (metrics?.stale_listings || 0)}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-2xl shadow-xl p-3 z-50">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                    <span className="text-xs font-bold text-slate-800">Industrial Alerts</span>
                    <button onClick={() => setNotifOpen(false)} className="text-[11px] text-slate-400 hover:text-slate-700">Close</button>
                  </div>
                  <div className="space-y-2 text-xs">
                    <button
                      onClick={() => { setActiveTab('requests'); setNotifOpen(false); }}
                      className="w-full text-left p-2.5 rounded-xl bg-rose-50 border border-rose-100 hover:bg-rose-100/70 transition flex items-start gap-2"
                    >
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-rose-900">{metrics?.urgent_requests || 0} Production-Stopped Request</div>
                        <div className="text-rose-700 text-[11px]">Prioritize sourcing & dispatch approval immediately.</div>
                      </div>
                    </button>
                    <button
                      onClick={() => { setActiveTab('inventory'); setNotifOpen(false); }}
                      className="w-full text-left p-2.5 rounded-xl bg-amber-50 border border-amber-100 hover:bg-amber-100/70 transition flex items-start gap-2"
                    >
                      <UploadCloud className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-amber-900">{metrics?.stale_listings || 0} Stale Inventory Listings</div>
                        <div className="text-amber-700 text-[11px]">Over 14 days since confirmation — recount required.</div>
                      </div>
                    </button>
                    <button
                      onClick={() => { setActiveTab('tasks'); setNotifOpen(false); }}
                      className="w-full text-left p-2.5 rounded-xl bg-emerald-50 border border-emerald-100 hover:bg-emerald-100/70 transition flex items-start gap-2"
                    >
                      <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-emerald-900">{metrics?.tasks_critical || 0} Critical Open Tasks</div>
                        <div className="text-emerald-700 text-[11px]">Open Task Board to manage SLA assignments.</div>
                      </div>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="hidden md:flex items-center gap-2.5 pl-2.5 border-l border-slate-200">
              <div className={`w-8 h-8 rounded-full bg-gradient-to-br ${currentUser.color} text-white text-xs font-bold flex items-center justify-center`}>
                {currentUser.initials}
              </div>
              <div className="text-left leading-tight">
                <div className="text-xs font-bold text-slate-900">{currentUser.org}</div>
                <div className="text-[10px] text-slate-500 uppercase tracking-wider">{role} view</div>
              </div>
            </div>
          </div>
        </header>

        {/* Scrollable Workspace Content */}
        <main className="flex-1 p-5 md:p-6 pb-24 max-w-[1440px] w-full mx-auto">
          {children}
        </main>

        {/* Floating Quick Action Dock (Reference Image 1) */}
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 md:left-[calc(50%+132px)] z-20 action-dock rounded-full px-2.5 py-2 flex items-center gap-1.5">
          <button
            onClick={() => setActiveTab('finder')}
            title="New AI Part Request"
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold transition shadow-sm"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Find Part</span>
          </button>
          <button
            onClick={() => setActiveTab('tasks')}
            title="Industrial Task Board"
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition shadow-sm"
          >
            <CheckSquare className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Tasks ({badgeValues.tasksOpen})</span>
          </button>
          <button
            onClick={() => setActiveTab('inventory')}
            title="Upload / Confirm Inventory"
            className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition"
          >
            <UploadCloud className="w-4 h-4" />
          </button>
          <button
            onClick={() => setActiveTab('admin')}
            title="Run 8-Point QA Test Suite"
            className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition"
          >
            <ShieldCheck className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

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

const TAB_META = {
  dashboard: { title: 'Dashboard Overview', sub: 'Real-time spare parts discovery, stock health & industrial task operations' },
  tasks: { title: 'Industrial Task Board', sub: 'Large-scale maintenance, procurement & verification to-do management' },
  finder: { title: 'AI Part Finder', sub: 'Natural-language request extraction with deterministic safety fallback' },
  matches: { title: 'Explainable Match Results', sub: 'Ranked supplier candidates with hard-filter guardrails & formula breakdown' },
  requests: { title: 'Buyer Request Queue', sub: 'Prioritized spare-parts requests ordered by production urgency' },
  inventory: { title: 'Inventory Hub', sub: 'Multi-supplier stock tracking, freshness confirmation & bulk CSV import' },
  offers: { title: 'Enquiries & Quotes', sub: 'End-to-end supplier response, quoting & fulfillment lifecycle' },
  admin: { title: 'Admin & QA Suite', sub: 'KYB verification, immutable audit logs & Section 16.1 automated benchmark' },
};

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
  const meta = TAB_META[activeTab] || TAB_META.dashboard;

  const badgeValues = {
    tasksOpen: metrics?.tasks_open || 0,
    openRequests: metrics?.open_requests || 0,
    staleListings: metrics?.stale_listings || 0,
    pendingOffers: metrics ? Math.max(0, (metrics.total_offers || 0) - (metrics.accepted_offers || 0)) : 0,
  };

  return (
    <div className="min-h-screen flex bg-[#F3F5F9] text-slate-900">
      {/* Left Fixed Obsidian Sidebar */}
      <aside
        className={`${
          collapsed ? 'w-[76px]' : 'w-[260px]'
        } shrink-0 bg-[#141022] text-slate-200 flex flex-col border-r border-[#231D38] transition-[width] duration-200 ease-out sticky top-0 h-screen z-30 select-none`}
      >
        {/* Brand Header */}
        <div className={`h-[68px] ${collapsed ? 'px-3 justify-center' : 'px-4 justify-between'} flex items-center gap-2 border-b border-white/[0.06]`}>
          <button
            onClick={() => setActiveTab('dashboard')}
            className="flex items-center gap-2.5 text-left group min-w-0 cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 via-teal-600 to-violet-600 flex items-center justify-center shadow-lg shadow-emerald-950/50 shrink-0 ring-1 ring-white/15">
              <Layers className="w-[18px] h-[18px] text-white" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="text-[16px] font-bold tracking-tight text-white leading-none">
                  PartBridge<span className="text-emerald-400">.io</span>
                </div>
                <div className="text-[9.5px] text-slate-400 tracking-[0.14em] uppercase mt-1">
                  Industrial Network
                </div>
              </div>
            )}
          </button>
          {!collapsed && (
            <button
              onClick={() => setCollapsed(true)}
              title="Collapse sidebar"
              className="w-7 h-7 rounded-lg bg-[#1F1A33] hover:bg-[#2C2548] text-slate-400 hover:text-white flex items-center justify-center transition shrink-0 cursor-pointer"
            >
              <PanelLeftClose className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {collapsed && (
          <div className="flex justify-center pt-3">
            <button
              onClick={() => setCollapsed(false)}
              title="Expand sidebar"
              className="w-9 h-9 rounded-lg bg-[#1F1A33] hover:bg-[#2C2548] text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Workspace Chip & Search */}
        {!collapsed && (
          <div className="px-3.5 pt-4 pb-2 space-y-2.5">
            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#1D1730] border border-[#2C2446]">
              <div className="flex items-center gap-2 min-w-0">
                <Building2 className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                <span className="text-[11px] font-bold text-slate-100 truncate tracking-wide">
                  MIDC CLUSTER WS
                </span>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && globalSearch.trim()) {
                    setActiveTab('inventory');
                  }
                }}
                placeholder="Search MPN, part, bin..."
                className="w-full pl-8 pr-10 py-2 rounded-xl bg-[#1B162C] border border-[#2B2344] text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/60 transition"
              />
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[9px] text-slate-500 border border-[#2E2747] rounded px-1 py-0.5 leading-none">
                ⌘K
              </span>
            </div>

            <button
              onClick={() => setActiveTab('admin')}
              className="w-full text-left p-2.5 rounded-xl bg-gradient-to-r from-[#241B40] to-[#172B2E] border border-violet-500/25 hover:border-emerald-400/45 transition group cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
                  <Zap className="w-3.5 h-3.5 fill-slate-950" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-white group-hover:text-emerald-300 transition leading-tight">
                    Enterprise Demo Mode
                  </div>
                  <div className="text-[10px] text-slate-400 truncate mt-0.5">
                    Nagpur Cluster • Live SQLite API
                  </div>
                </div>
              </div>
            </button>
          </div>
        )}

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto sidebar-scroll px-3 py-3 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              {!collapsed && (
                <div className="px-2.5 mb-1.5 text-[9.5px] font-bold tracking-[0.15em] text-slate-500">
                  {group.label}
                </div>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  const badgeVal = item.badgeKey ? badgeValues[item.badgeKey] : item.badge;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setActiveTab(item.id)}
                      title={collapsed ? item.label : undefined}
                      className={`w-full flex items-center ${collapsed ? 'justify-center px-0' : 'justify-between px-2.5'} gap-2 py-2.5 rounded-xl text-[12.5px] transition relative cursor-pointer ${
                        active
                          ? 'bg-gradient-to-r from-violet-600/90 to-emerald-600/80 text-white font-bold shadow-md shadow-violet-950/50'
                          : 'text-slate-300/90 hover:bg-[#1E1833] hover:text-white'
                      }`}
                    >
                      {active && !collapsed && (
                        <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-[3px] rounded-r-full bg-emerald-300" />
                      )}
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`} />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </div>
                      {!collapsed && badgeVal !== null && badgeVal !== 0 && (
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full leading-none tabular-nums ${
                            active
                              ? 'bg-white/25 text-white'
                              : item.warn
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              : 'bg-emerald-500/15 text-emerald-300'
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

        {/* Bottom Role Switcher & Profile */}
        <div className="p-3 border-t border-white/[0.06] bg-[#100C1C]">
          {!collapsed ? (
            <div className="rounded-xl bg-[#1B152D] border border-[#2C2446] p-3">
              <div className="flex items-center gap-2.5 mb-2.5">
                <div className={`w-9 h-9 rounded-full bg-gradient-to-br ${currentUser.color} text-white font-bold text-xs flex items-center justify-center shrink-0 ring-2 ring-white/10`}>
                  {currentUser.initials}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate leading-tight">{currentUser.name}</div>
                  <div className="text-[10px] text-emerald-300 truncate mt-0.5">{currentUser.title}</div>
                </div>
              </div>
              <div className="text-[9.5px] text-slate-400 uppercase tracking-[0.12em] mb-1.5">Active Demo Role</div>
              <div className="grid grid-cols-3 gap-1 bg-[#120E20] p-1 rounded-lg border border-white/[0.05]">
                {ROLES.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => setRole(r.id)}
                    className={`py-1 rounded-md text-[10px] font-bold capitalize transition cursor-pointer ${
                      role === r.id
                        ? 'bg-emerald-500 text-slate-950 shadow-sm'
                        : 'text-slate-400 hover:text-white'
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
                className={`w-9 h-9 rounded-full bg-gradient-to-br ${currentUser.color} text-white font-bold text-xs flex items-center justify-center cursor-pointer ring-2 ring-white/10`}
              >
                {currentUser.initials}
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Crisp White Top Header Bar */}
        <header className="sticky top-0 z-20 h-[68px] bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-5 md:px-7 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
              <span>{activeTab}</span>
              <span>•</span>
              <span className="text-emerald-700">MIDC Cluster WS</span>
            </div>
            <div className="flex items-baseline gap-2.5 min-w-0">
              <h1 className="text-[19px] font-bold text-slate-900 leading-tight truncate tracking-tight">
                {meta.title}
              </h1>
              <span className="hidden xl:inline text-xs text-slate-400 truncate">
                {meta.sub}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setActiveTab('inventory')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/90 text-[11px] font-bold hover:bg-emerald-100 transition tabular-nums cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {metrics?.active_listings ?? 0} Active Stock
            </button>

            <button
              onClick={onQuickAction?.refresh}
              title="Sync live data"
              className="w-9 h-9 rounded-full border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-600 transition cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            {/* Notifications Popover */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((o) => !o)}
                className="w-9 h-9 rounded-full border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-600 relative transition cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {((metrics?.urgent_requests || 0) + (metrics?.stale_listings || 0)) > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-violet-600 text-white text-[9px] font-bold flex items-center justify-center tabular-nums ring-2 ring-white">
                    {(metrics?.urgent_requests || 0) + (metrics?.stale_listings || 0)}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-2xl shadow-2xl p-3 z-50">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                    <span className="text-xs font-bold text-slate-900">Industrial Alerts</span>
                    <button onClick={() => setNotifOpen(false)} className="text-[11px] font-bold text-slate-400 hover:text-slate-700 cursor-pointer">Close</button>
                  </div>
                  <div className="space-y-2 text-xs">
                    <button
                      onClick={() => { setActiveTab('requests'); setNotifOpen(false); }}
                      className="w-full text-left p-2.5 rounded-xl bg-rose-50 border border-rose-100 hover:bg-rose-100/70 transition flex items-start gap-2.5 cursor-pointer"
                    >
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-rose-900">{metrics?.urgent_requests || 0} Production-Stopped Request</div>
                        <div className="text-rose-700 text-[11px] mt-0.5">Prioritize sourcing & dispatch approval immediately.</div>
                      </div>
                    </button>
                    <button
                      onClick={() => { setActiveTab('inventory'); setNotifOpen(false); }}
                      className="w-full text-left p-2.5 rounded-xl bg-amber-50 border border-amber-100 hover:bg-amber-100/70 transition flex items-start gap-2.5 cursor-pointer"
                    >
                      <UploadCloud className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-amber-900">{metrics?.stale_listings || 0} Stale Inventory Listings</div>
                        <div className="text-amber-700 text-[11px] mt-0.5">Over 14 days since confirmation — recount required.</div>
                      </div>
                    </button>
                    <button
                      onClick={() => { setActiveTab('tasks'); setNotifOpen(false); }}
                      className="w-full text-left p-2.5 rounded-xl bg-emerald-50 border border-emerald-100 hover:bg-emerald-100/70 transition flex items-start gap-2.5 cursor-pointer"
                    >
                      <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-emerald-900">{metrics?.tasks_critical || 0} Critical Open Tasks</div>
                        <div className="text-emerald-700 text-[11px] mt-0.5">Open Task Board to manage SLA assignments.</div>
                      </div>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="hidden md:flex items-center gap-2.5 pl-3 ml-1 border-l border-slate-200">
              <div className={`w-8 h-8 rounded-full bg-gradient-to-br ${currentUser.color} text-white text-[11px] font-bold flex items-center justify-center ring-2 ring-slate-100`}>
                {currentUser.initials}
              </div>
              <div className="text-left leading-tight">
                <div className="text-xs font-bold text-slate-900">{currentUser.org}</div>
                <div className="text-[10px] text-slate-400 uppercase tracking-wider">{role} view</div>
              </div>
            </div>
          </div>
        </header>

        {/* Scrollable Workspace Content */}
        <main className="flex-1 px-5 md:px-7 py-6 pb-28 max-w-[1400px] w-full mx-auto">
          <div key={activeTab} className="view-enter">
            {children}
          </div>
        </main>

        {/* Perfectly Centered Floating Quick Action Dock */}
        <div
          className={`fixed bottom-4 right-0 z-20 flex justify-center pointer-events-none transition-[left] duration-200 ${
            collapsed ? 'left-[76px]' : 'left-[260px]'
          }`}
        >
          <div className="action-dock pointer-events-auto rounded-full px-2 py-1.5 flex items-center gap-1.5">
            <button
              onClick={() => setActiveTab('finder')}
              title="New AI Part Request"
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold transition shadow-sm cursor-pointer ${
                activeTab === 'finder'
                  ? 'bg-violet-700 text-white'
                  : 'bg-violet-600 hover:bg-violet-700 text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Find Part</span>
            </button>
            <button
              onClick={() => setActiveTab('tasks')}
              title="Industrial Task Board"
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold transition shadow-sm cursor-pointer tabular-nums ${
                activeTab === 'tasks'
                  ? 'bg-emerald-800 text-white'
                  : 'bg-emerald-700 hover:bg-emerald-800 text-white'
              }`}
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Tasks ({badgeValues.tasksOpen})</span>
            </button>
            <div className="h-5 w-px bg-slate-200 mx-0.5" />
            <button
              onClick={() => setActiveTab('inventory')}
              title="Upload / Confirm Inventory"
              className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
                activeTab === 'inventory'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              <UploadCloud className="w-4 h-4" />
            </button>
            <button
              onClick={() => setActiveTab('admin')}
              title="Run 8-Point QA Test Suite"
              className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
                activeTab === 'admin'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

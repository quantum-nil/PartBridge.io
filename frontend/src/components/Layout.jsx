import React, { useEffect, useState } from 'react';
import { api } from '../lib/api';
import CommandSearch from './CommandSearch';
import {
  Home, Sparkles, GitCompare, CheckSquare, Package,
  ClipboardList, MessageSquare, ShieldCheck, Search, ArrowRight,
  Play, Bell, X, LogOut, ScanLine, Menu
} from 'lucide-react';

// Role-specific navigation so Buyer, Supplier, and Admin each get tailored workflows
const ROLE_NAV_IDS = {
  buyer: ['dashboard', 'enterprise', 'scanner', 'finder', 'matches', 'requests', 'offers', 'studio'],
  supplier: ['dashboard', 'enterprise', 'requests', 'inventory', 'offers', 'tasks', 'scanner', 'studio'],
  admin: ['dashboard', 'enterprise', 'admin', 'inventory', 'tasks', 'requests', 'offers', 'matches', 'studio'],
};

const ALL_NAV_ITEMS = [
  { id: 'dashboard', label: 'Overview', icon: Home },
  { id: 'enterprise', label: 'Enterprise Hub', icon: ShieldCheck },
  { id: 'studio', label: 'Operations Studio', icon: Sparkles },
  { id: 'scanner', label: 'AI Scan', icon: ScanLine },
  { id: 'finder', label: 'Part Finder', icon: Sparkles },
  { id: 'matches', label: 'Matches', icon: GitCompare },
  { id: 'requests', label: 'Requests', icon: ClipboardList },
  { id: 'offers', label: 'Quotes', icon: MessageSquare },
  { id: 'inventory', label: 'Inventory', icon: Package },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'admin', label: 'Admin QA', icon: ShieldCheck },
];

const ROLES = [
  { id: 'buyer', name: 'Arjun Deshmukh', title: 'Maintenance Lead', initials: 'AD' },
  { id: 'supplier', name: 'Priya Kulkarni', title: 'Inventory Manager', initials: 'PK' },
  { id: 'admin', name: 'Rohan Joshi', title: 'Network Admin', initials: 'RJ' },
];

export default function Layout({
  demo = false,
  activeTab,
  setActiveTab,
  role,
  setRole,
  metrics,
  inventory, requests, tasks, onSelectRequest,
  globalSearch,
  setGlobalSearch,
  onGoHome,
  onSignOut,
  children,
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [releaseInfo, setReleaseInfo] = useState(null);

  useEffect(() => {
    let active = true;
    if (demo) {
      setReleaseInfo({ version: '1.0.0', release_sha: 'demo-local' });
      return undefined;
    }
    api.health().then((h) => {
      if (active && h) setReleaseInfo(h);
    }).catch(() => {});
    return () => { active = false; };
  }, [demo]);

  const currentUser = ROLES.find((r) => r.id === role) || ROLES[0];
  const visibleIds = demo ? ALL_NAV_ITEMS.map((item) => item.id) : (ROLE_NAV_IDS[role] || ROLE_NAV_IDS.buyer);
  const visibleNav = visibleIds
    .map((id) => ALL_NAV_ITEMS.find((it) => it.id === id))
    .filter(Boolean);
  const isHome = activeTab === 'dashboard';
  const alertCount = (metrics?.urgent_requests || 0) + (metrics?.stale_listings || 0);

  function cycleRole() {
    const idx = ROLES.findIndex((r) => r.id === role);
    setRole(ROLES[(idx + 1) % ROLES.length].id);
  }

  return (
    <div className="luxury-backdrop relative overflow-x-hidden p-2.5 sm:p-4 lg:p-6">
      <CommandSearch inventory={inventory} requests={requests} tasks={tasks} navigate={setActiveTab} setGlobalSearch={setGlobalSearch} onSelectRequest={onSelectRequest} />
      {/* Blurred outer atmospheric echo of hero background */}
      <img
        src="/luxury-industrial-hero.jpg"
        alt=""
        aria-hidden="true"
        onError={(e) => { e.currentTarget.style.display = 'none'; }}
        className="fixed inset-0 w-full h-full object-cover opacity-35 blur-md scale-105 pointer-events-none select-none"
      />
      <div className="fixed inset-0 bg-gradient-to-br from-[#EFEAE2]/50 via-[#C8BFB0]/45 to-[#6E6354]/55 pointer-events-none" />

      {/* Master Floating Luxury Glass Shell */}
      <div className="luxury-shell relative z-10 max-w-[1460px] mx-auto rounded-[28px] lg:rounded-[34px] overflow-hidden min-h-[calc(100vh-3rem)] flex flex-col">
        {/* Background inside shell: architectural industrial hero for home, airy frosted tone for operational views */}
        <img
          src="/luxury-industrial-hero.jpg"
          alt="PartBridge precision engineering studio"
          onError={(e) => { e.currentTarget.style.display = 'none'; }}
          className={`absolute inset-0 w-full ${
            isHome ? 'h-[780px] opacity-100' : 'h-[420px] opacity-28 blur-[2px]'
          } object-cover object-center pointer-events-none select-none transition-all duration-500`}
        />
        {/* High-contrast warm alabaster left-to-right readability gradient */}
        <div
          className={`absolute inset-0 pointer-events-none ${
            isHome
              ? 'bg-gradient-to-r from-[#F6F2EB]/92 via-[#F2ECE3]/58 to-transparent'
              : 'bg-gradient-to-b from-[#F5F1EA]/90 via-[#F2ECE3]/94 to-[#EAE3D8]/96'
          }`}
        />
        <div className="shader-wash" />
        <div className="grain-overlay" />

        {/* TOP FLOATING HEADER BAR (exact luxury structure from reference) */}
        <header className="relative z-30 px-5 sm:px-7 lg:px-9 pt-5 pb-3 flex items-center justify-between gap-4">
          {/* Left: Minimalist Monogram + Tracked Brand Wordmark */}
          <button
            onClick={() => (onGoHome ? onGoHome() : setActiveTab('dashboard'))}
            title={onGoHome ? 'Back to PartBridge Landing Page' : 'Overview'}
            className="flex items-center gap-3 text-left group cursor-pointer shrink-0"
          >
            <div className="w-9 h-9 rounded-full bg-[#1D1B18] text-[#F6F3EE] flex items-center justify-center font-bold text-[13px] tracking-tight shadow-md ring-1 ring-white/20">
              PB
            </div>
            <div className="hidden sm:block">
              <div className="text-[12px] font-bold tracking-[0.26em] text-[#1D1B18] uppercase leading-none">
                PartBridge
              </div>
              <div className="text-[9px] tracking-[0.2em] text-[#6E6254] uppercase mt-1 leading-none">
                Industrial Network
              </div>
            </div>
          </button>

          {/* Center: Role-Specific Frosted Glass Capsule Navigation */}
          <nav aria-label="Primary navigation" className="luxury-nav-pill hidden xl:flex items-center gap-1 rounded-full p-1.5">
            {visibleNav.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`px-3.5 py-1.5 rounded-full text-[11.5px] transition cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#24211D] text-[#F6F3EE] font-bold shadow-sm'
                      : 'text-[#3F3931] hover:text-[#1D1B18] hover:bg-white/50'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right: Circular Search + Alerts + Role Menu (mobile/tablet) + Dark Pill CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              title="Menu"
              className="xl:hidden luxury-nav-pill w-10 h-10 rounded-full flex items-center justify-center text-[#24211D] hover:bg-white/80 transition cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search inventory or MPN"
              title="Search inventory / MPN"
              className="luxury-nav-pill w-10 h-10 rounded-full flex items-center justify-center text-[#24211D] hover:bg-white/80 transition cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>

            <div className="relative">
              <button
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="View industrial alerts"
                title="Industrial Alerts"
                className="luxury-nav-pill w-10 h-10 rounded-full flex items-center justify-center text-[#24211D] hover:bg-white/80 transition relative cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {alertCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#7D5A3B] text-white text-[9px] font-bold flex items-center justify-center tabular-nums ring-2 ring-[#F6F3EE]">
                    {alertCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2.5 w-72 luxury-glass-strong rounded-2xl p-3.5 z-50 space-y-2 text-xs">
                  <div className="flex items-center justify-between pb-1.5 border-b border-[#1D1B18]/10">
                    <span className="font-bold text-[#1D1B18] tracking-wide uppercase text-[10px]">Live Alerts</span>
                    <button onClick={() => setNotifOpen(false)} className="text-[#6E6254] hover:text-[#1D1B18] cursor-pointer"><X className="w-3.5 h-3.5" /></button>
                  </div>
                  <button onClick={() => { setActiveTab('requests'); setNotifOpen(false); }} className="w-full text-left p-2.5 rounded-xl bg-white/70 hover:bg-white transition border border-[#1D1B18]/8 cursor-pointer">
                    <div className="font-bold text-[#1D1B18]">{metrics?.urgent_requests || 0} Production-Stopped Request</div>
                    <div className="text-[11px] text-[#6E6254] mt-0.5">Prioritize sourcing & dispatch approval.</div>
                  </button>
                  <button onClick={() => { setActiveTab('inventory'); setNotifOpen(false); }} className="w-full text-left p-2.5 rounded-xl bg-white/70 hover:bg-white transition border border-[#1D1B18]/8 cursor-pointer">
                    <div className="font-bold text-[#1D1B18]">{metrics?.stale_listings || 0} Stale Stock Listings</div>
                    <div className="text-[11px] text-[#6E6254] mt-0.5">Re-confirm counts older than 14 days.</div>
                  </button>
                  <button onClick={() => { setActiveTab('tasks'); setNotifOpen(false); }} className="w-full text-left p-2.5 rounded-xl bg-white/70 hover:bg-white transition border border-[#1D1B18]/8 cursor-pointer">
                    <div className="font-bold text-[#1D1B18]">{metrics?.tasks_critical || 0} Critical Open Tasks</div>
                    <div className="text-[11px] text-[#6E6254] mt-0.5">Review SLA queue in Task Board.</div>
                  </button>
                </div>
              )}
            </div>

            {/* Signature Dark Obsidian Pill CTA with right circular white arrow */}
            <button
              onClick={() => setActiveTab('finder')}
              className="luxury-dark-glass pl-4 sm:pl-5 pr-1.5 py-1.5 rounded-full flex items-center gap-3 text-[12px] font-bold tracking-wide hover:scale-[1.02] active:scale-[0.99] transition cursor-pointer"
            >
              <span className="hidden sm:inline whitespace-nowrap">New Request</span>
              <span className="w-7 h-7 rounded-full bg-[#F6F3EE] text-[#1D1B18] flex items-center justify-center shrink-0">
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          </div>
        </header>

        {/* Responsive Mobile / Tablet Dropdown Menu */}
        {mobileMenuOpen && (
          <div className="xl:hidden relative z-40 px-5 sm:px-7 pb-3">
            <div className="luxury-glass-strong rounded-2xl p-3 space-y-2">
              <div className="flex items-center justify-between px-2 pb-1.5 border-b border-[#1D1B18]/10 text-[10px] font-bold uppercase tracking-wider text-[#6E6254]">
                <span>{role} Workspace</span>
                <button onClick={cycleRole} className="text-[#7D5A3B] hover:underline cursor-pointer">
                  Switch Role
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {visibleNav.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer ${
                        active ? 'bg-[#24211D] text-[#F6F3EE]' : 'bg-white/70 text-[#1D1B18] hover:bg-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Expandable Inline Search Strip */}
        {searchOpen && (
          <div className="relative z-30 px-5 sm:px-7 lg:px-9 pb-2 flex justify-end">
            <div className="luxury-glass-strong rounded-full px-4 py-2 flex items-center gap-2.5 w-full max-w-md">
              <Search className="w-4 h-4 text-[#7D5A3B]" />
              <input
                autoFocus
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') { setActiveTab('inventory'); setSearchOpen(false); }
                  if (e.key === 'Escape') setSearchOpen(false);
                }}
                placeholder="Search MPN (e.g. 6205-2RS), supplier, bin..."
                className="flex-1 bg-transparent text-xs text-[#1D1B18] placeholder:text-[#7E7366] focus:outline-none"
              />
              <button onClick={() => setSearchOpen(false)} className="text-[#6E6254] hover:text-[#1D1B18] cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Body Area: Left Floating Vertical Icon Rail + Main Workspace */}
        <div className="relative z-20 flex-1 flex gap-4 lg:gap-6 px-4 sm:px-6 lg:px-8 pb-8 pt-2 items-start">
          {/* Left Floating Vertical Glass Icon Pill (Role-specific) */}
          <aside aria-label="Workspace navigation" className="hidden md:flex flex-col items-center gap-2 luxury-rail rounded-full py-2.5 px-2 sticky top-6 shrink-0">
            {visibleNav.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  aria-label={item.label}
                  title={item.label}
                  className={`group relative w-10 h-10 rounded-full flex items-center justify-center transition cursor-pointer ${
                    active
                      ? 'bg-[#24211D] text-[#F6F3EE] shadow-md'
                      : 'text-[#4C453C] hover:bg-white/65 hover:text-[#1D1B18]'
                  }`}
                >
                  <Icon className="w-[17px] h-[17px]" strokeWidth={active ? 2.2 : 1.75} />
                  <span className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity absolute left-12 z-50 px-2.5 py-1 rounded-full bg-[#24211D] text-[#F6F3EE] text-[10px] font-bold whitespace-nowrap shadow-lg">
                    {item.label}
                  </span>
                </button>
              );
            })}

            <div className="w-6 h-px bg-[#1D1B18]/12 my-1" />

            {/* Circular Role Switcher Avatar */}
            <button
              onClick={cycleRole}
              title={`Active Role: ${currentUser.name} (${role.toUpperCase()}) — Click to switch`}
              className="w-10 h-10 rounded-full bg-gradient-to-br from-[#7D5A3B] to-[#24211D] text-[#F6F3EE] text-[11px] font-bold flex items-center justify-center ring-2 ring-white/80 shadow cursor-pointer hover:scale-105 transition"
            >
              {currentUser.initials}
            </button>

            {/* Bottom Play/QA Trigger matching reference */}
            <button
              onClick={() => setActiveTab('admin')}
              aria-label="Run 14-Point QA Suite"
              title="Run 14-Point QA Suite"
              className="mt-1 flex flex-col items-center gap-1 group cursor-pointer"
            >
              <span className="w-9 h-9 rounded-full bg-white/85 border border-[#1D1B18]/15 flex items-center justify-center text-[#1D1B18] group-hover:bg-[#24211D] group-hover:text-white transition shadow-sm">
                <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
              </span>
              <span className="text-[8.5px] font-bold tracking-wider text-[#524A40] uppercase leading-tight text-center">
                QA<br />Suite
              </span>
            </button>

            {onSignOut && (
              <>
                <div className="w-6 h-px bg-[#1D1B18]/12 my-1" />
                <button
                  onClick={onSignOut}
                  title="Sign out / Back to Landing"
                  className="w-9 h-9 rounded-full bg-white/60 border border-[#1D1B18]/10 flex items-center justify-center text-[#5C5246] hover:bg-[#24211D] hover:text-[#F6F3EE] transition cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </aside>

          {/* Main Content Slot */}
          <main className="flex-1 min-w-0">
            {/* Compact Mobile Nav Bar */}
            <div className="md:hidden mb-4 flex gap-1.5 overflow-x-auto pb-1">
              {visibleNav.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`px-3 py-1.5 rounded-full text-[11px] whitespace-nowrap cursor-pointer ${
                    activeTab === item.id
                      ? 'bg-[#24211D] text-[#F6F3EE] font-bold'
                      : 'luxury-nav-pill text-[#3F3931]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div key={activeTab} className="view-enter">
              {children}
            </div>

            <footer className="mt-8 pt-3 border-t border-[#1D1B18]/10 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#6E6254]">
              <span className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full bg-white/70 border border-[#1D1B18]/10 font-bold uppercase tracking-wider text-[#1D1B18]">
                  {demo ? 'Synthetic Demo Data' : 'Live Workspace'}
                </span>
                <span>Discovery assists engineers — compatibility requires human approval.</span>
              </span>
              {releaseInfo && (
                <span className="font-mono text-[#5C5246]">
                  UI {import.meta.env?.VITE_RELEASE_SHA || 'local'} · API v{releaseInfo.version || '1.0.0'} ({releaseInfo.release_sha || 'dev'})
                </span>
              )}
            </footer>
          </main>
        </div>
      </div>
    </div>
  );
}

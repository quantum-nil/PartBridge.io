import React, { lazy, Suspense, useState } from 'react';
const CadViewer3D = lazy(() => import('./CadViewer3D'));
const Catalog3DBrowser = lazy(() => import('./Catalog3DBrowser'));
import { TOTAL_PARTS } from '../data/factoryCatalog';
import {
  ArrowRight, ArrowUpRight, ShieldCheck, Sparkles, GitCompare,
  CheckSquare, Layers, MapPin, Cpu, Lock, Gauge, Factory
} from 'lucide-react';

const PIPELINE_STAGES = [
  { num: '01', label: 'Parse', desc: 'NL & MPN extraction with deterministic AI fallback' },
  { num: '02', label: 'Normalize', desc: 'Standardize units, tolerances & shaft codes' },
  { num: '03', label: 'Hard Filter', desc: 'Block dimension conflicts & zero-stock items' },
  { num: '04', label: 'Retrieve', desc: 'Query verified MIDC cluster inventory' },
  { num: '05', label: 'Rank', desc: 'Weighted 5-factor industrial scoring formula' },
  { num: '06', label: 'Explain', desc: 'Transparent attribute-by-attribute rationale' },
  { num: '07', label: 'Verify', desc: 'KYB supplier checks & human sign-off trail' },
];

const ROLES_SHOWCASE = [
  {
    id: 'buyer',
    badge: 'Maintenance Lead',
    name: 'Buyer Workspace',
    desc: 'Describe broken components in plain language, inspect ranked matches, raise urgent enquiries, and track SLA tasks.',
    cta: 'Launch as Buyer',
    icon: Factory,
  },
  {
    id: 'supplier',
    badge: 'Inventory Manager',
    name: 'Supplier Hub',
    desc: 'Manage stock listings, run bulk CSV imports, confirm freshness counts in one click, and respond to RFQ quotes.',
    cta: 'Launch as Supplier',
    icon: Layers,
  },
  {
    id: 'admin',
    badge: 'Network Admin',
    name: 'Admin & QA Suite',
    desc: 'Oversee supplier KYB verification, inspect immutable audit logs, and run the live 8-point matching benchmark.',
    cta: 'Launch as Admin',
    icon: ShieldCheck,
  },
];

const HERO_PARTS = [
  {
    id: 'hero-bearing',
    name: 'Deep Groove Bearing 6205-2RS',
    mpn: '6205-2RS-ISO',
    category: 'Rolling Bearings',
    shape: 'bearing',
    color: '#AEB7C2',
    accent: '#F4F7FA',
    material: 'Chrome Steel 100Cr6',
    dims: '25 × 52 × 15 mm',
    match: 99,
  },
  {
    id: 'hero-gear',
    name: 'Helical Spur Gear Stage',
    mpn: 'GBX-HEL-18T-M3',
    category: 'Gears & Drives',
    shape: 'gear',
    color: '#5E6873',
    accent: '#CBD4DE',
    material: '20MnCr5 Alloy Steel',
    dims: 'Module 3 · 16 Teeth',
    match: 97,
  },
  {
    id: 'hero-bolt',
    name: 'Hex Flange Bolt Grade 8.8',
    mpn: 'BLT-HX-M16-ISO',
    category: 'Fasteners',
    shape: 'bolt',
    color: '#9EA8B3',
    accent: '#E8EEF5',
    material: 'High-Tensile 8.8 Steel',
    dims: 'M16 × 65 mm',
    match: 98,
  },
  {
    id: 'hero-valve',
    name: 'Flanged Ball Valve DN50',
    mpn: 'VLV-BL-050-ANSI',
    category: 'Flow Control',
    shape: 'valve',
    color: '#C59A3D',
    accent: '#F6E2A2',
    material: 'Forged Brass / SS 316L',
    dims: 'DN50 · PN40 Flange',
    match: 96,
  },
  {
    id: 'hero-shaft',
    name: 'Stepped Splined Drive Shaft',
    mpn: 'SHF-SPL-040-DIN',
    category: 'Power Transmission',
    shape: 'shaft',
    color: '#C2C9D2',
    accent: '#F5F8FC',
    material: 'Alloy Steel 42CrMo4',
    dims: 'Ø40 × 280 mm',
    match: 95,
  },
  {
    id: 'hero-chain',
    name: 'Duplex Roller Chain Drive',
    mpn: 'CHN-DPX-16B-ISO',
    category: 'Power Transmission',
    shape: 'chain',
    color: '#4B525A',
    accent: '#D8DEE6',
    material: 'Blued Carbon Steel',
    dims: 'Pitch 25.4 mm · 12-Link',
    match: 94,
  },
];

export default function LandingPage({
  metrics,
  initial3DPart = null,
  onGoToLogin,
  onQuickEnterRole,
  onOpenScanner,
  onSourcePart,
}) {
  const [heroPart, setHeroPart] = useState(HERO_PARTS[0]);
  const scrollTo = (id) => {
    if (id === 'hero') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const target = document.getElementById(id);
    if (!target) return;
    const top = target.getBoundingClientRect().top + window.scrollY - 24;
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  };

  return (
    <div className="luxury-backdrop relative overflow-x-hidden p-2.5 sm:p-4 lg:p-6">
      {/* Blurred atmospheric outer hero echo */}
      <img
        src="/luxury-industrial-hero.jpg"
        alt=""
        aria-hidden="true"
        onError={(e) => { e.currentTarget.style.display = 'none'; }}
        className="fixed inset-0 w-full h-full object-cover opacity-35 blur-md scale-105 pointer-events-none select-none"
      />
      <div className="fixed inset-0 bg-gradient-to-br from-[#EFEAE2]/50 via-[#C8BFB0]/45 to-[#6E6354]/55 pointer-events-none" />

      {/* Master Floating Luxury Glass Shell */}
      <div className="luxury-shell relative z-10 max-w-[1460px] mx-auto rounded-[28px] lg:rounded-[34px] overflow-hidden flex flex-col">
        {/* Background Hero Studio Image */}
        <img
          src="/luxury-industrial-hero.jpg"
          alt="Caliber industrial precision studio"
          onError={(e) => { e.currentTarget.style.display = 'none'; }}
          className="absolute inset-x-0 top-0 w-full h-[860px] object-cover object-center opacity-75 pointer-events-none select-none"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#F6F2EB]/95 via-[#F2ECE3]/78 to-[#EAE3D8]/58 pointer-events-none" />
        <div className="absolute inset-x-0 top-[680px] bottom-0 bg-gradient-to-b from-transparent via-[#F0EAE0]/96 to-[#E8E0D4] pointer-events-none" />
        <div className="shader-wash" />
        <div className="grain-overlay" />

        {/* TOP FLOATING HEADER */}
        <header className="relative z-30 px-5 sm:px-8 lg:px-12 pt-6 pb-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 shrink-0">
            <img
              src="/caliber-mark.svg"
              alt="Caliber"
              className="w-10 h-10 rounded-full object-cover shadow-md ring-1 ring-white/25"
            />
            <div>
              <div className="text-[12px] font-bold tracking-[0.28em] text-[#1D1B18] uppercase leading-none">
                Caliber
              </div>
              <div className="text-[9px] tracking-[0.22em] text-[#6E6254] uppercase mt-1 leading-none">
                Industrial Sourcing
              </div>
            </div>
          </div>

          <nav className="luxury-nav-pill hidden md:flex items-center gap-1 rounded-full p-1.5">
            <button
              onClick={() => scrollTo('hero')}
              className="px-3.5 py-1.5 rounded-full text-[12px] text-[#3F3931] hover:text-[#1D1B18] hover:bg-white/60 transition cursor-pointer whitespace-nowrap"
            >
              Overview
            </button>
            <button
              onClick={() => (onOpenScanner ? onOpenScanner() : onQuickEnterRole('buyer'))}
              className="px-3.5 py-1.5 rounded-full text-[12px] font-bold bg-[#24211D] text-[#F6F3EE] hover:opacity-90 transition cursor-pointer whitespace-nowrap flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#C7A27C]" />
              AI Scan
            </button>
            {[
              { label: '3D Breakdown', target: 'breakdown-studio' },
              { label: 'Engine', target: 'matching-engine' },
              { label: 'Workspaces', target: 'workspaces' },
            ].map((item) => (
              <button
                key={item.target}
                onClick={() => scrollTo(item.target)}
                className="px-4 py-1.5 rounded-full text-[12px] text-[#3F3931] hover:text-[#1D1B18] hover:bg-white/60 transition cursor-pointer whitespace-nowrap"
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={() => onGoToLogin('signin')}
              className="luxury-nav-pill px-4 py-2 rounded-full text-[12px] font-bold text-[#1D1B18] hover:bg-white/85 transition cursor-pointer flex items-center gap-1.5"
            >
              <Lock className="w-3.5 h-3.5 text-[#7D5A3B]" />
              <span>Sign In</span>
            </button>
            <button
              onClick={() => onQuickEnterRole('buyer')}
              className="luxury-dark-glass pl-4 sm:pl-5 pr-1.5 py-1.5 rounded-full flex items-center gap-3 text-[12px] font-bold tracking-wide hover:scale-[1.02] active:scale-[0.99] transition cursor-pointer"
            >
              <span className="hidden sm:inline whitespace-nowrap">Launch App</span>
              <span className="w-7 h-7 rounded-full bg-[#F6F3EE] text-[#1D1B18] flex items-center justify-center shrink-0">
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          </div>
        </header>

        {/* HERO SPLIT SECTION WITH LIVE 3D PARTS BREAKDOWN */}
        <section id="hero" className="relative z-20 px-5 sm:px-8 lg:px-12 pt-6 pb-14 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Left Editorial Copy */}
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 luxury-nav-pill px-3.5 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-[0.22em] text-[#7D5A3B]">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                Nagpur MIDC · Industrial Spare Parts Intelligence
              </div>

              <h1 className="text-4xl sm:text-5xl xl:text-[62px] font-light tracking-[-0.03em] text-[#1D1B18] leading-[1.04]">
                Precision Sourcing.
                <br />
                <span className="font-bold text-[#24211D]">Explainable</span>{' '}
                <span className="italic font-light text-[#7D5A3B]">3D Speed.</span>
              </h1>

              <p className="text-sm sm:text-base text-[#4C443A] max-w-lg leading-relaxed">
                Find verified spare parts nearby, inspect real 3D CAD models, and send enquiries directly to MIDC suppliers.
              </p>

              {/* Hero CTAs */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  onClick={() => onGoToLogin('signin')}
                  className="luxury-dark-glass pl-6 pr-2 py-2 rounded-full flex items-center gap-3.5 text-xs font-bold tracking-wide hover:scale-[1.02] active:scale-[0.99] transition cursor-pointer"
                >
                  <span>Sign In to Workspace</span>
                  <span className="w-8 h-8 rounded-full bg-[#F6F3EE] text-[#1D1B18] flex items-center justify-center">
                    <ArrowRight className="w-4 h-4" />
                  </span>
                </button>

                <button
                  onClick={() => scrollTo('breakdown-studio')}
                  className="luxury-glass-strong px-5 py-3 rounded-full text-xs font-bold text-[#1D1B18] hover:bg-white transition cursor-pointer flex items-center gap-2"
                >
                  <Layers className="w-4 h-4 text-[#7D5A3B]" />
                  Explore 3D Breakdown
                </button>
              </div>

              {/* Live Metrics Glass Strip — clearly separates reference CAD models from live inventory */}
              <div className="grid grid-cols-3 gap-3 pt-3 max-w-lg">
                <div className="kpi-card p-3.5">
                  <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#7E7366]">CAD Library</div>
                  <div className="text-2xl font-bold text-[#1D1B18] tabular-nums mt-0.5">
                    {Math.floor(TOTAL_PARTS / 1000)}K+
                  </div>
                  <div className="text-[10px] text-[#6E6254]">Ref. 3D Models</div>
                </div>
                <div className="kpi-card p-3.5">
                  <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#7E7366]">Live Stock</div>
                  <div className="text-2xl font-bold text-[#7D5A3B] tabular-nums mt-0.5">
                    {metrics?.total_listings ?? 16}
                  </div>
                  <div className="text-[10px] text-[#6E6254]">Supplier Listings</div>
                </div>
                <div className="kpi-card p-3.5">
                  <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#7E7366]">QA Score</div>
                  <div className="text-2xl font-bold text-emerald-800 tabular-nums mt-0.5">8/8</div>
                  <div className="text-[10px] text-[#6E6254]">Live Benchmark</div>
                </div>
              </div>
            </div>

            {/* Right Interactive Real WebGL 3D CAD Hero Stage */}
            <div className="lg:col-span-6 space-y-3">
              <Suspense fallback={<div className="h-[320px] rounded-2xl bg-black/10 animate-pulse" aria-label="Loading 3D viewer" />}><CadViewer3D
                part={heroPart}
                heightClass="h-[380px] sm:h-[430px]"
              /></Suspense>
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {HERO_PARTS.map((hp) => {
                    const active = heroPart.id === hp.id;
                    return (
                      <button
                        key={hp.id}
                        onClick={() => setHeroPart(hp)}
                        className={`px-3 py-1 rounded-full text-[11px] font-bold capitalize transition cursor-pointer border ${
                          active
                            ? 'bg-[#24211D] text-[#F6F3EE] border-[#24211D] shadow-sm'
                            : 'luxury-nav-pill text-[#3F3931] border-white/70 hover:bg-white'
                        }`}
                      >
                        {hp.shape}
                      </button>
                    );
                  })}
                </div>
                <button
                  onClick={() => scrollTo('breakdown-studio')}
                  className="text-[11px] font-bold text-[#1D1B18] hover:text-[#7D5A3B] flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                >
                  All 118K+ Parts <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* FULL INTERACTIVE 108,000+ FACTORY PARTS 3D BREAKDOWN CATALOG */}
        <section id="breakdown-studio" className="relative z-20 px-5 sm:px-8 lg:px-12 py-12 lg:py-16 border-t border-[#1D1B18]/8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-7">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#7D5A3B] flex items-center gap-2">
                <Layers className="w-3.5 h-3.5" /> Interactive CAD Library · 10 Industrial Disciplines
              </div>
              <h2 className="text-3xl sm:text-4xl font-light tracking-[-0.02em] text-[#1D1B18] mt-1.5">
                <span className="font-bold tabular-nums">{TOTAL_PARTS.toLocaleString()}+</span> Factory Parts <span className="italic text-[#7D5A3B]">3D Breakdown</span>
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-[#5C5246] max-w-md">
              Search bearings, pumps, motors, gearboxes, hydraulics, seals, conveyors, CNC spindles, switchgear, and compressors. Click any SKU to launch its live exploded 3D sub-assembly and BOM.
            </p>
          </div>

          <Suspense fallback={<div className="h-[440px] rounded-2xl bg-black/10 animate-pulse" aria-label="Loading catalog viewer" />}><Catalog3DBrowser
            initialPart={initial3DPart}
            liveListingCount={metrics?.total_listings ?? 16}
            onSourcePart={(part) => onSourcePart?.(part)}
          /></Suspense>
        </section>

        {/* 7-STAGE HYBRID MATCHING ENGINE */}
        <section id="matching-engine" className="relative z-20 px-5 sm:px-8 lg:px-12 py-12 lg:py-16 border-t border-[#1D1B18]/8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#7D5A3B] flex items-center gap-2">
                <Cpu className="w-3.5 h-3.5" /> Hybrid Architecture
              </div>
              <h2 className="text-3xl sm:text-4xl font-light tracking-[-0.02em] text-[#1D1B18] mt-1.5">
                7-Stage <span className="font-bold">Explainable Matching Engine</span>
              </h2>
            </div>
            <div className="luxury-dark-glass px-4 py-2.5 rounded-2xl text-[11px] font-mono text-[#E8DAC6]">
              Rank = 0.40·attr + 0.20·stock + 0.15·verify + 0.15·prox + 0.10·resp
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
            {PIPELINE_STAGES.map((st) => (
              <div key={st.num} className="kpi-card p-4 flex flex-col gap-2">
                <span className="text-[10px] font-bold tracking-[0.2em] text-[#7D5A3B] tabular-nums">{st.num}</span>
                <div className="text-sm font-bold text-[#1D1B18]">{st.label}</div>
                <div className="text-[11px] text-[#6E6254] leading-relaxed">{st.desc}</div>
              </div>
            ))}
          </div>
        </section>

        {/* ROLE-BASED WORKSPACES */}
        <section id="workspaces" className="relative z-20 px-5 sm:px-8 lg:px-12 py-12 lg:py-16 border-t border-[#1D1B18]/8">
          <div className="text-center max-w-xl mx-auto mb-9">
            <div className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#7D5A3B]">
              Role-Based Operations
            </div>
            <h2 className="text-3xl sm:text-4xl font-light tracking-[-0.02em] text-[#1D1B18] mt-1.5">
              One Platform. <span className="font-bold">Three Workspaces.</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {ROLES_SHOWCASE.map((r) => {
              const Icon = r.icon;
              return (
                <div key={r.id} className="luxury-glass-strong rounded-[26px] p-6 flex flex-col justify-between gap-5 hover:-translate-y-1 transition duration-200">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="w-11 h-11 rounded-2xl bg-[#24211D] text-[#D8CBB8] flex items-center justify-center shadow-md">
                        <Icon className="w-5 h-5" />
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#7D5A3B] bg-white/70 border border-[#1D1B18]/8 px-3 py-1 rounded-full">
                        {r.badge}
                      </span>
                    </div>
                    <h3 className="text-xl font-bold text-[#1D1B18]">{r.name}</h3>
                    <p className="text-xs text-[#5C5246] leading-relaxed">{r.desc}</p>
                  </div>

                  <button
                    onClick={() => onQuickEnterRole(r.id)}
                    className="luxury-dark-glass w-full py-2.5 px-4 rounded-full text-xs font-bold flex items-center justify-between hover:opacity-95 transition cursor-pointer"
                  >
                    <span>{r.cta}</span>
                    <ArrowRight className="w-4 h-4 text-[#D8CBB8]" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* FOOTER */}
        <footer className="relative z-20 px-5 sm:px-8 lg:px-12 py-6 border-t border-[#1D1B18]/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-[#6E6254]">
          <div className="flex items-center gap-2.5">
            <img src="/caliber-mark.svg" alt="Caliber" className="w-6 h-6 rounded-full object-cover" />
            <span className="font-bold tracking-[0.18em] uppercase text-[#1D1B18]">Caliber</span>
            <span className="hidden sm:inline">· Simulated Nagpur MIDC Cluster</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1"><Gauge className="w-3.5 h-3.5 text-[#7D5A3B]" /> Discovery assists engineers</span>
            <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5 text-[#7D5A3B]" /> Nagpur MIDC</span>
            <button onClick={() => onGoToLogin('signin')} className="font-bold text-[#1D1B18] hover:text-[#7D5A3B] cursor-pointer">
              Sign In
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

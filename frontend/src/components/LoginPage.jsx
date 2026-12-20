import React, { useState } from 'react';
import CadViewer3D from './CadViewer3D';
import {
  ArrowLeft, ArrowRight, Eye, EyeOff, Lock, Mail, Building2,
  ShieldCheck, User, Loader2, CheckCircle2, Sparkles
} from 'lucide-react';

const DEMO_USERS = [
  {
    role: 'buyer',
    name: 'Arjun Deshmukh',
    title: 'Maintenance Lead',
    org: 'Deccan Precision Plant',
    email: 'arjun.d@partbridge.io',
    initials: 'AD',
  },
  {
    role: 'supplier',
    name: 'Priya Kulkarni',
    title: 'Inventory Manager',
    org: 'Mahalaxmi Bearings MIDC',
    email: 'priya.k@partbridge.io',
    initials: 'PK',
  },
  {
    role: 'admin',
    name: 'Rohan Joshi',
    title: 'Network Admin',
    org: 'Caliber Governance',
    email: 'rohan.j@partbridge.io',
    initials: 'RJ',
  },
];

export default function LoginPage({
  initialMode = 'signin',
  onBackHome,
  onLoginSuccess,
  onDemoSignIn,
}) {
  const [mode, setMode] = useState(initialMode); // 'signin' | 'signup'
  const [email, setEmail] = useState('arjun.d@partbridge.io');
  const [password, setPassword] = useState('••••••••••••');
  const [fullName, setFullName] = useState('');
  const [orgName, setOrgName] = useState('');
  const [selectedRole, setSelectedRole] = useState('buyer');
  const [showPass, setShowPass] = useState(false);
  const [remember, setRemember] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid work email address.');
      return;
    }
    if (!password.trim() || password.length < 4) {
      setError('Please enter your password (at least 4 characters).');
      return;
    }
    if (mode === 'signup' && !fullName.trim()) {
      setError('Please provide your full name to request access.');
      return;
    }

    setSubmitting(true);
    setTimeout(() => {
      const matched = DEMO_USERS.find((u) => u.email.toLowerCase() === email.toLowerCase());
      const role = mode === 'signup' ? selectedRole : (matched?.role || selectedRole);
      onLoginSuccess({
        role,
        name: mode === 'signup' ? fullName.trim() : (matched?.name || email.split('@')[0]),
        email: email.trim(),
        org: mode === 'signup' ? (orgName.trim() || 'Nagpur MIDC Partner') : (matched?.org || 'MIDC Industrial Unit'),
        remember,
      });
      setSubmitting(false);
    }, 520);
  }

  function handleDemoLogin(u) {
    onDemoSignIn(u.role);
  }

  return (
    <div className="luxury-backdrop relative min-h-screen flex items-center justify-center p-3 sm:p-6 overflow-x-hidden">
      {/* Blurred atmospheric hero echo */}
      <img
        src="/luxury-industrial-hero.jpg"
        alt=""
        aria-hidden="true"
        onError={(e) => { e.currentTarget.style.display = 'none'; }}
        className="fixed inset-0 w-full h-full object-cover opacity-35 blur-md scale-105 pointer-events-none select-none"
      />
      <div className="fixed inset-0 bg-gradient-to-br from-[#EFEAE2]/50 via-[#C8BFB0]/45 to-[#6E6354]/55 pointer-events-none" />

      {/* Main Floating Auth Glass Shell */}
      <div className="luxury-shell relative z-10 w-full max-w-[1160px] rounded-[28px] lg:rounded-[34px] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="shader-wash" />
        <div className="grain-overlay" />

        {/* LEFT PANEL: Obsidian Luxury Brand + Live Interactive 3D Assembly */}
        <div className="lg:col-span-6 luxury-dark-glass p-6 sm:p-8 flex flex-col justify-between gap-6 relative z-10">
          <div className="flex items-center justify-between gap-3">
            <button
              onClick={onBackHome}
              className="flex items-center gap-3 text-left group cursor-pointer"
            >
              <img
                src="/caliber-mark.svg"
                alt="Caliber"
                className="w-9 h-9 rounded-full object-cover shadow ring-1 ring-white/25"
              />
              <div>
                <div className="text-[11px] font-bold tracking-[0.26em] uppercase text-[#F6F3EE] leading-none">
                  Caliber
                </div>
                <div className="text-[9px] tracking-[0.2em] uppercase text-[#B9AA96] mt-1 leading-none">
                  Industrial Sourcing
                </div>
              </div>
            </button>

            <button
              onClick={onBackHome}
              className="px-3.5 py-1.5 rounded-full text-[11px] font-bold text-[#D8CBB8] border border-white/15 bg-white/6 hover:bg-white/12 transition flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Home
            </button>
          </div>

          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-[#C7A27C]">
              <Sparkles className="w-3 h-3" /> Interactive Twin Access
            </div>
            <h1 className="text-3xl sm:text-4xl font-light tracking-[-0.02em] leading-tight text-[#F6F3EE]">
              Welcome back to the <span className="font-bold text-[#D8CBB8]">floor.</span>
            </h1>
            <p className="text-xs text-[#B9AA96] max-w-md leading-relaxed">
              Sign in to search verified MIDC inventory, inspect exploded 3D sub-assemblies, and manage critical SLA maintenance tasks.
            </p>
          </div>

          {/* Live Interactive Real WebGL 3D CAD Model */}
          <CadViewer3D
            part={{
              id: 'login-gear',
              name: 'Helical Spur Gear Stage',
              mpn: 'GBX-HEL-18T-M3',
              category: 'Gears & Drives',
              shape: 'gear',
              color: '#A57B52',
              accent: '#F0DEC6',
              material: '20MnCr5 Alloy Steel',
              dims: 'Module 3 · 16 Teeth',
              match: 97,
            }}
            heightClass="h-[310px] sm:h-[340px]"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#A89A87]">
            <span className="flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5 text-[#C7A27C]" /> KYB-Verified Cluster</span>
            <span className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Audit Trail Active</span>
            <span>Simulated Demo Auth</span>
          </div>
        </div>

        {/* RIGHT PANEL: Frosted Ivory Glass Sign In / Sign Up Form */}
        <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-center gap-6 relative z-10 bg-gradient-to-br from-[#F8F5EF]/88 via-[#F1EBE1]/84 to-[#E8E0D4]/80">
          {/* Mode Switcher */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="inline-flex luxury-nav-pill rounded-full p-1">
              <button
                type="button"
                onClick={() => { setMode('signin'); setError(''); }}
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                  mode === 'signin' ? 'bg-[#24211D] text-[#F6F3EE] shadow-sm' : 'text-[#5C5246] hover:text-[#1D1B18]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => { setMode('signup'); setError(''); }}
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                  mode === 'signup' ? 'bg-[#24211D] text-[#F6F3EE] shadow-sm' : 'text-[#5C5246] hover:text-[#1D1B18]'
                }`}
              >
                Request Access
              </button>
            </div>
            <button
              type="button"
              onClick={() => onDemoSignIn('buyer')}
              className="px-3 py-1.5 rounded-full text-xs font-bold text-[#7D5A3B] border border-[#7D5A3B]/30 bg-white/60 hover:bg-white transition cursor-pointer"
            >
              Demo Sign In
            </button>
            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#7D5A3B]">
              {mode === 'signin' ? 'Workspace SSO' : 'New Member'}
            </span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#5C5246]">Full Name</label>
                  <div className="flex items-center gap-2.5 bg-white/80 border border-[#1D1B18]/12 rounded-2xl px-3.5 py-2.5 focus-within:border-[#7D5A3B] focus-within:bg-white transition">
                    <User className="w-4 h-4 text-[#7D5A3B] shrink-0" />
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Meera Patil"
                      className="w-full bg-transparent text-xs text-[#1D1B18] placeholder:text-[#968A7B] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#5C5246]">Plant / Org</label>
                  <div className="flex items-center gap-2.5 bg-white/80 border border-[#1D1B18]/12 rounded-2xl px-3.5 py-2.5 focus-within:border-[#7D5A3B] focus-within:bg-white transition">
                    <Building2 className="w-4 h-4 text-[#7D5A3B] shrink-0" />
                    <input
                      type="text"
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                      placeholder="MIDC Unit / Co."
                      className="w-full bg-transparent text-xs text-[#1D1B18] placeholder:text-[#968A7B] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#5C5246]">Work Email</label>
              <div className="flex items-center gap-2.5 bg-white/80 border border-[#1D1B18]/12 rounded-2xl px-3.5 py-3 focus-within:border-[#7D5A3B] focus-within:bg-white transition">
                <Mail className="w-4 h-4 text-[#7D5A3B] shrink-0" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full bg-transparent text-xs text-[#1D1B18] placeholder:text-[#968A7B] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#5C5246]">Password</label>
                {mode === 'signin' && (
                  <button
                    type="button"
                    onClick={() => setError('Demo mode: any password (4+ chars) works, or click a demo role below.')}
                    className="text-[10px] font-bold text-[#7D5A3B] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2.5 bg-white/80 border border-[#1D1B18]/12 rounded-2xl px-3.5 py-3 focus-within:border-[#7D5A3B] focus-within:bg-white transition">
                <Lock className="w-4 h-4 text-[#7D5A3B] shrink-0" />
                <input
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full bg-transparent text-xs text-[#1D1B18] placeholder:text-[#968A7B] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="text-[#6E6254] hover:text-[#1D1B18] cursor-pointer"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {mode === 'signup' && (
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#5C5246]">Workspace Role</label>
                <div className="grid grid-cols-3 gap-2">
                  {['buyer', 'supplier', 'admin'].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setSelectedRole(r)}
                      className={`py-2 rounded-xl text-[11px] font-bold uppercase tracking-wider border transition cursor-pointer ${
                        selectedRole === r
                          ? 'bg-[#24211D] text-[#F6F3EE] border-[#24211D]'
                          : 'bg-white/65 text-[#4C443A] border-[#1D1B18]/10 hover:bg-white'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <label className="flex items-center gap-2 text-[11px] text-[#5C5246] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="rounded accent-[#7D5A3B]"
              />
              Keep my session active on this device
            </label>

            {error && (
              <div className="text-[11px] font-bold text-[#7D5A3B] bg-[#7D5A3B]/10 border border-[#7D5A3B]/25 rounded-xl px-3.5 py-2.5">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="luxury-dark-glass w-full py-3 pl-6 pr-2 rounded-full flex items-center justify-between text-xs font-bold tracking-wide hover:scale-[1.01] active:scale-[0.99] transition cursor-pointer disabled:opacity-70"
            >
              <span>
                {submitting
                  ? 'Entering workspace...'
                  : mode === 'signin'
                  ? 'Sign In to Caliber'
                  : 'Create Workspace Access'}
              </span>
              <span className="w-8 h-8 rounded-full bg-[#F6F3EE] text-[#1D1B18] flex items-center justify-center shrink-0">
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
              </span>
            </button>
          </form>

          {/* Instant Demo Role Access */}
          <div className="pt-3 border-t border-[#1D1B18]/10 space-y-2.5">
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#6E6254]">
              One-Click Demo Role Access
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {DEMO_USERS.map((u) => (
                <button
                  key={u.role}
                  type="button"
                  onClick={() => handleDemoLogin(u)}
                  className="text-left p-2.5 rounded-2xl bg-white/70 hover:bg-white border border-[#1D1B18]/10 hover:border-[#7D5A3B]/40 transition flex items-center gap-2.5 cursor-pointer group"
                >
                  <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[#7D5A3B] to-[#24211D] text-[#F6F3EE] text-[10px] font-bold flex items-center justify-center shrink-0 group-hover:scale-105 transition">
                    {u.initials}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-[#1D1B18] capitalize leading-tight">{u.role}</div>
                    <div className="text-[9.5px] text-[#6E6254] truncate">{u.name}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

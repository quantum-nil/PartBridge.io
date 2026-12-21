import React, { lazy, Suspense, useEffect, useState } from 'react';
const CadViewer3D = lazy(() => import('./CadViewer3D'));
import { ArrowLeft, ShieldCheck, CheckCircle2, Sparkles, Loader2 } from 'lucide-react';
import { api, getGoogleSsoLoginUrl } from '../lib/api';
import GoogleIcon from './GoogleIcon';

export default function LoginPage({ onBackHome, onLoginSuccess }) {
  const [mode, setMode] = useState('login');
  const [ssoReady, setSsoReady] = useState(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 10000);
    api.googleSsoStatus({ signal: controller.signal })
      .then((status) => {
        if (active) setSsoReady(status?.configured === true && status?.provider === 'google');
      })
      .catch(() => {
        if (active) setSsoReady(false);
      });
    return () => {
      active = false;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, []);

  function switchMode(nextMode) {
    setMode(nextMode);
    setError('');
  }

  function startGoogleSignIn() {
    if (!ssoReady) return;
    setError('');
    window.location.assign(getGoogleSsoLoginUrl());
  }

  async function handleEmailSubmit(e) {
    e.preventDefault();
    setError('');
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please enter your email address and password.');
      return;
    }
    if (mode === 'signup') {
      if (!name.trim()) {
        setError('Please enter your full name.');
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
    }
    setSubmitting(true);
    try {
      const res = mode === 'signup'
        ? await api.register({ name: name.trim(), email: trimmedEmail, password })
        : await api.login(trimmedEmail, password);
      const user = res?.user || {};
      const session = {
        access_token: res?.access_token,
        role: user.role || 'buyer',
        name: user.name || trimmedEmail,
        email: user.email || trimmedEmail,
        org_id: user.organisation_id || 'org-buyer-1',
        remember: true,
        sso: false,
      };
      onLoginSuccess?.(session);
    } catch (err) {
      setError(err?.message || 'Unable to sign in. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="luxury-backdrop relative min-h-screen flex items-center justify-center p-3 sm:p-6 overflow-x-hidden">
      <img
        src="/luxury-industrial-hero.jpg"
        alt=""
        aria-hidden="true"
        onError={(e) => { e.currentTarget.style.display = 'none'; }}
        className="fixed inset-0 w-full h-full object-cover opacity-35 blur-md scale-105 pointer-events-none select-none"
      />
      <div className="fixed inset-0 bg-gradient-to-br from-[#EFEAE2]/50 via-[#C8BFB0]/45 to-[#6E6354]/55 pointer-events-none" />

      <div className="luxury-shell relative z-10 w-full max-w-[1160px] rounded-[28px] lg:rounded-[34px] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="shader-wash" />
        <div className="grain-overlay" />

        <div className="lg:col-span-6 luxury-dark-glass p-6 sm:p-8 flex flex-col justify-between gap-6 relative z-10">
          <div className="flex items-center justify-between gap-3">
            <button onClick={onBackHome} className="flex items-center gap-3 text-left group cursor-pointer">
              <img src="/caliber-mark.svg" alt="Caliber" className="w-9 h-9 rounded-full object-cover shadow ring-1 ring-white/25" />
              <div>
                <div className="text-[11px] font-bold tracking-[0.26em] uppercase text-[#F6F3EE] leading-none">Caliber</div>
                <div className="text-[9px] tracking-[0.2em] uppercase text-[#B9AA96] mt-1 leading-none">Industrial Sourcing</div>
              </div>
            </button>
            <button onClick={onBackHome} className="px-3.5 py-1.5 rounded-full text-[11px] font-bold text-[#D8CBB8] border border-white/15 bg-white/6 hover:bg-white/12 transition flex items-center gap-1.5 cursor-pointer">
              <ArrowLeft className="w-3.5 h-3.5" /> Home
            </button>
          </div>

          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-[#C7A27C]">
              <Sparkles className="w-3 h-3" /> Secure Workspace Access
            </div>
            <h1 className="text-3xl sm:text-4xl font-light tracking-[-0.02em] leading-tight text-[#F6F3EE]">
              Welcome back to the <span className="font-bold text-[#D8CBB8]">floor.</span>
            </h1>
            <p className="text-xs text-[#B9AA96] max-w-md leading-relaxed">
              Continue with your Google account to access verified inventory, supplier quotes, and maintenance workflows.
            </p>
          </div>

          <Suspense fallback={<div className="h-[310px] rounded-2xl bg-white/5 animate-pulse" aria-label="Loading 3D viewer" />}><CadViewer3D
            part={{
              id: 'login-gear', name: 'Helical Spur Gear Stage', mpn: 'GBX-HEL-18T-M3',
              category: 'Gears & Drives', shape: 'gear', color: '#A57B52', accent: '#F0DEC6',
              material: '20MnCr5 Alloy Steel', dims: 'Module 3 · 16 Teeth', match: 97,
            }}
            heightClass="h-[310px] sm:h-[340px]"
          /></Suspense>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#A89A87]">
            <span className="flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5 text-[#C7A27C]" /> Google SSO</span>
            <span className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Verified account required</span>
            <span>Protected workspace</span>
          </div>
        </div>

        <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-center gap-6 relative z-10 bg-gradient-to-br from-[#F8F5EF]/88 via-[#F1EBE1]/84 to-[#E8E0D4]/80">
          <div className="flex items-center justify-between gap-3">
            <div className="inline-flex luxury-nav-pill rounded-full p-1">
              <span className="px-4 py-1.5 rounded-full text-xs font-bold bg-[#24211D] text-[#F6F3EE] shadow-sm">Google Sign In</span>
            </div>
            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#7D5A3B]">Secure SSO</span>
          </div>

          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-[#1D1B18]">Sign in to Caliber</h2>
            <p className="text-xs leading-relaxed text-[#6E6254]">Use Google to verify your identity and continue to your workspace.</p>
          </div>

          {error && <div role="alert" className="text-[11px] font-bold text-[#7D5A3B] bg-[#7D5A3B]/10 border border-[#7D5A3B]/25 rounded-xl px-3.5 py-2.5">{error}</div>}

          <button
            type="button"
            onClick={startGoogleSignIn}
            disabled={ssoReady !== true}
            className="luxury-dark-glass w-full py-3 pl-5 pr-2 rounded-full flex items-center justify-between text-xs font-bold tracking-wide transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <span className="flex items-center gap-3">
              {ssoReady === null ? <Loader2 className="w-4 h-4 animate-spin" /> : <span className="w-7 h-7 rounded-full bg-white text-[#4285F4] flex items-center justify-center text-base font-bold">G</span>}
              {ssoReady === null ? 'Checking Google sign-in...' : ssoReady ? 'Continue with Google' : 'Google sign-in unavailable'}
            </span>
            <span className="w-8 h-8 rounded-full bg-[#F6F3EE] text-[#1D1B18] flex items-center justify-center shrink-0">
              <ArrowRight className="w-4 h-4" />
            </span>
          </button>

          <p className="text-[11px] leading-relaxed text-[#6E6254]">
            {ssoReady === false
              ? 'Google sign-in is not connected. Please contact your workspace administrator.'
              : 'Only Google verified sign-in can open a workspace. Password and demo access are disabled.'}
          </p>
        </div>
      </div>
    </div>
  );
}

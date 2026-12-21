import React, { Suspense, lazy, useEffect, useState, useCallback } from 'react';
import Layout from './components/Layout';
import ErrorBoundary from './components/ErrorBoundary';
import OperationsStudio from './components/OperationsStudio';
import DashboardView from './components/DashboardView';
const EnterpriseHubView = lazy(() => import('./components/EnterpriseHubView.tsx'));
import PartFinderView from './components/PartFinderView';
import MatchResultsView from './components/MatchResultsView';
import TaskBoardView from './components/TaskBoardView';
import InventoryView from './components/InventoryView';
import SellerRequestQueue from './components/SellerRequestQueue';
import { RequestsView, OffersView } from './components/RequestsAndOffersViews';
import AdminQAView from './components/AdminQAView';
import LandingPage from './components/LandingPage';
import LoginPage from './components/LoginPage';
import VisionScannerView from './components/VisionScannerView';
import { WorkspaceProvider, useWorkspace } from './lib/WorkspaceContext';
import { setAuthToken } from './lib/api';
import { CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';

function AppContent({ initialRole = 'buyer', onExitDemo }) {
  const { api, demo } = useWorkspace();
  const [savedSession] = useState(() => {
    if (demo) return null;
    try {
      const saved = JSON.parse(localStorage.getItem('partbridge_session') || 'null');
      const token = localStorage.getItem('pb_token');
      if ((saved?.sso === true || saved?.email) && token) return saved;
      localStorage.removeItem('partbridge_session');
      localStorage.removeItem('pb_token');
    } catch {
      try {
        localStorage.removeItem('partbridge_session');
        localStorage.removeItem('pb_token');
      } catch {}
    }
    return null;
  });
  const [view, setView] = useState(() => {
    if (demo) return 'app';
    return savedSession ? 'app' : 'landing';
  });
  const [activeTab, setActiveTab] = useState('dashboard');
  const [role, setRole] = useState(() => {
    if (demo) return initialRole;
    return savedSession?.role || 'buyer';
  });
  const [workspaceSession, setWorkspaceSession] = useState(savedSession);
  const [globalSearch, setGlobalSearch] = useState('');
  const [selected3DPart, setSelected3DPart] = useState(null);

  const [metrics, setMetrics] = useState(null);
  const [inventory, setInventory] = useState([]);
  const [requests, setRequests] = useState([]);
  const [offers, setOffers] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [organisations, setOrganisations] = useState([]);
  const [audit, setAudit] = useState([]);

  const [selectedRequest, setSelectedRequest] = useState(null);
  const [matchData, setMatchData] = useState(null);
  const [matchLoading, setMatchLoading] = useState(false);

  const [initialLoading, setInitialLoading] = useState(true);
  const [toast, setToast] = useState(null);

  const notify = useCallback((msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3600);
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      const [m, inv, reqs, offs, tsks, orgs, aud] = await Promise.all([
        api.getMetrics(),
        api.getInventory(),
        api.getRequests(),
        api.getOffers(),
        api.getTasks(),
        api.getOrganisations(),
        api.getAudit(40),
      ]);
      setMetrics(m);
      setInventory(inv);
      setRequests(reqs);
      setOffers(offs);
      setTasks(tsks);
      setOrganisations(orgs);
      setAudit(aud);
      setSelectedRequest((prev) => prev || reqs[0] || null);
    } catch (err) {
      notify(`Backend sync error: ${err.message}`, 'error');
    } finally {
      setInitialLoading(false);
    }
  }, [notify, api]);

  useEffect(() => {
    if (view === 'app') refreshAll();
    else setInitialLoading(false);
  }, [refreshAll, view]);

  useEffect(() => {
    if (demo || view !== 'app' || !workspaceSession) return;
    let active = true;
    api.me().catch(() => {
      if (!active) return;
      try {
        localStorage.removeItem('partbridge_session');
        localStorage.removeItem('pb_token');
      } catch {}
      setWorkspaceSession(null);
      setView('login');
    });
    return () => { active = false; };
  }, [api, demo, view, workspaceSession]);

  // Consume stateless OIDC SSO callback redirect parameters cleanly
  useEffect(() => {
    if (demo) return;
    try {
      const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const ssoToken = params.get('sso_token');
      if (!ssoToken) return;
      const session = {
        role: params.get('sso_role') || 'buyer',
        name: params.get('sso_name') || params.get('sso_email') || 'SSO User',
        email: params.get('sso_email') || '',
        org_id: params.get('sso_org_id') || 'org-buyer-1',
        remember: true,
        sso: true,
      };
      setAuthToken(ssoToken);
      localStorage.setItem('partbridge_session', JSON.stringify(session));
      setWorkspaceSession(session);
      setRole(session.role);
      setView('app');
      setActiveTab('dashboard');
      window.history.replaceState({}, document.title, window.location.pathname);
      notify(`Signed in with Google as ${session.name}`);
    } catch {
      /* ignore malformed URL params */
    }
  }, [demo, notify]);

  const loadMatchesFor = useCallback(async (reqObj) => {
    if (!reqObj) return;
    setSelectedRequest(reqObj);
    setMatchLoading(true);
    try {
      const res = await api.runMatch(reqObj.id);
      setMatchData(res);
    } catch (err) {
      notify(`Matching failed: ${err.message}`, 'error');
    } finally {
      setMatchLoading(false);
    }
  }, [notify, api]);

  useEffect(() => {
    if (activeTab === 'matches' && selectedRequest && !matchData) {
      loadMatchesFor(selectedRequest);
    }
  }, [activeTab, selectedRequest, matchData, loadMatchesFor]);

  async function handleSelectRequestAndMatch(reqObj) {
    setActiveTab('matches');
    await loadMatchesFor(reqObj);
    await refreshAll();
  }

  async function handleRequestCreatedAndMatch(reqObj) {
    notify(`Request ${reqObj.id} created — running hybrid matching engine!`);
    await refreshAll();
    setActiveTab('matches');
    await loadMatchesFor(reqObj);
  }

  async function handleToggleTaskDone(task) {
    await api.updateTask(task.id, { status: task.status === 'done' ? 'todo' : 'done' });
    notify(`Task "${task.title.slice(0, 32)}..." marked ${task.status === 'done' ? 'open' : 'done'}`);
    refreshAll();
  }

  useEffect(() => {
    if (view !== 'app' || activeTab !== 'requests' || !['supplier', 'admin'].includes(role)) return;
    const timer = window.setInterval(refreshAll, 30000);
    return () => window.clearInterval(timer);
  }, [view, activeTab, role, refreshAll]);

  if (initialLoading && view === 'app') {
    return (
      <div className="luxury-backdrop flex flex-col items-center justify-center gap-3 text-[#1D1B18]">
        <div className="luxury-glass-strong px-8 py-7 rounded-3xl flex flex-col items-center gap-3">
          <img src="/caliber-mark.svg" alt="Caliber" className="w-12 h-12 rounded-2xl shadow-md" />
          <Loader2 className="w-5 h-5 text-[#7D5A3B] animate-spin" />
          <div className="text-lg font-bold tracking-[0.26em] uppercase">Caliber</div>
          <div className="text-xs text-[#6E6254]">The standard in industrial sourcing...</div>
        </div>
      </div>
    );
  }

  function handleLoginSuccess(session) {
    setWorkspaceSession(session);
    setRole(session.role || 'buyer');
    try {
      if (session.access_token) localStorage.setItem('pb_token', session.access_token);
      if (session.remember !== false) {
        const stored = { ...session };
        delete stored.access_token;
        localStorage.setItem('partbridge_session', JSON.stringify(stored));
      }
    } catch {}
    setView('app');
    setActiveTab('dashboard');
    notify(`Signed in as ${session.name || session.email}`);
  }

  function handleQuickEnterRole() {
    setView('login');
  }

  function handleOpenScanner() {
    setView('login');
  }

  function handleSourcePartFrom3D() {
    setView('login');
  }

  function handleSignOut() {
    if (demo) {
      onExitDemo();
      return;
    }
    try {
      localStorage.removeItem('partbridge_session');
      localStorage.removeItem('pb_token');
    } catch {}
    setView('login');
    notify('Signed out of workspace');
  }

  const toastEl = toast && (
    <div
      className={`fixed top-5 right-5 z-50 px-4 py-3 rounded-full shadow-2xl border text-xs font-bold flex items-center gap-2 transition backdrop-blur-xl ${
        toast.type === 'error'
          ? 'bg-rose-700/95 text-white border-rose-400/50'
          : 'bg-[#24211D]/95 text-[#F6F3EE] border-[#D8CBB8]/30'
      }`}
    >
      {toast.type === 'error' ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4 text-[#D8CBB8]" />}
      <span>{toast.msg}</span>
    </div>
  );

  if (view === 'landing') {
    return (
      <>
        <LandingPage
          metrics={metrics}
          initial3DPart={selected3DPart}
          onGoToLogin={() => setView('login')}
          onQuickEnterRole={handleQuickEnterRole}
          onOpenScanner={handleOpenScanner}
          onSourcePart={handleSourcePartFrom3D}
        />
        {toastEl}
      </>
    );
  }

  if (view === 'login') {
    return (
      <>
        <LoginPage
          onBackHome={() => setView('landing')}
          onLoginSuccess={handleLoginSuccess}
        />
        {toastEl}
      </>
    );
  }

  return (
    <>
      {demo && (
        <div className="bg-[#24211D] text-[#F6F3EE] px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold tracking-wide">Synthetic demo workspace · Changes last for this preview</span>
          <button type="button" className="underline cursor-pointer" onClick={onExitDemo}>Exit demo</button>
        </div>
      )}
      <Layout
        demo={demo}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        role={role}
        setRole={(r) => {
          setRole(r);
          notify(`Switched workspace view to ${r.toUpperCase()} role`);
        }}
        metrics={metrics}
        inventory={inventory}
        requests={requests}
        tasks={tasks}
        onSelectRequest={handleSelectRequestAndMatch}
        globalSearch={globalSearch}
        setGlobalSearch={setGlobalSearch}
        onGoHome={() => demo ? onExitDemo() : setView('landing')}
        onSignOut={handleSignOut}
        onQuickAction={{ refresh: () => { refreshAll(); notify('Live metrics synced'); } }}
      >
        {activeTab === 'studio' && <OperationsStudio role={role} inventory={inventory} requests={requests} offers={offers} tasks={tasks} navigate={setActiveTab} onRefresh={refreshAll} />}

        {activeTab === 'enterprise' && (
          <ErrorBoundary label="Enterprise Control Tower">
            <Suspense fallback={<div className="p-8 text-center text-xs text-[#6E6254]">Loading Enterprise Control Tower…</div>}>
              <EnterpriseHubView role={role} />
            </Suspense>
          </ErrorBoundary>
        )}

        {activeTab === 'scanner' && (
          <VisionScannerView
            inventory={inventory}
            onSendEnquiry={async (seller, items, meta = {}) => {
              const primary = items[0] || { name: 'Industrial Spare Part', mpn: '', category: '', qty: 1 };
              const totalQty = items.reduce((s, it) => s + (Number(it.qty) || 1), 0) || 1;
              const summary = items.map((it) => `${it.name}${it.mpn ? ` (${it.mpn})` : ''} ×${it.qty || 1}`).join(', ');
              const sessionOrg = (() => {
                try { return JSON.parse(localStorage.getItem('partbridge_session') || 'null')?.org_id; } catch { return null; }
              })();
              const buyerOrgId = sessionOrg || (demo ? 'org-buyer-1' : '');
              if (!buyerOrgId) {
                throw new Error('Missing buyer organisation. Please sign in with a buyer organisation before submitting an RFQ.');
              }
              const reqPayload = {
                buyer_org_id: buyerOrgId,
                title: `Scan RFQ: ${primary.name}${items.length > 1 ? ` +${items.length - 1} more` : ''}`,
                free_text: `AI Scan enquiry for ${seller.name}: ${summary}`,
                category: primary.category || '',
                mpn: primary.mpn || '',
                quantity: totalQty,
                urgency: 'high',
                delivery_cluster: meta?.buyerLoc?.cluster || 'MIDC Hingna',
                needed_by_hours: 24,
              };
              const createdReq = await api.createRequest(reqPayload);
              const listingsToEnquire = Array.isArray(seller.matchedListings) && seller.matchedListings.length > 0
                ? seller.matchedListings
                : (seller.primaryListingId ? [{ listing_id: seller.primaryListingId, mpn: primary.mpn, quantity: primary.qty || 1 }] : []);

              let createdCount = 0;
              const failures = [];
              if (listingsToEnquire.length > 0) {
                const results = await Promise.allSettled(
                  listingsToEnquire.map((lst) => {
                    const matchedPart = items.find(
                      (it) => it.mpn && lst.mpn && it.mpn.toLowerCase() === lst.mpn.toLowerCase()
                    ) || primary;
                    return api.createOffer(createdReq.id, {
                      listing_id: lst.listing_id,
                      quantity_offered: Math.max(1, Number(matchedPart?.qty) || 1),
                      lead_time_hours: 24,
                      message: `Multi-part scanner enquiry (${seller.evidenceType === 'inventory_backed' ? 'stock-matched' : 'availability check'}): ${matchedPart?.name || lst.mpn}`,
                    });
                  })
                );
                results.forEach((r, i) => {
                  if (r.status === 'fulfilled') createdCount += 1;
                  else failures.push(`${listingsToEnquire[i].mpn || listingsToEnquire[i].listing_id}: ${r.reason?.message || 'failed'}`);
                });
              }

              await refreshAll();
              if (failures.length > 0) {
                const msg = `Request ${createdReq.id} saved, ${createdCount}/${listingsToEnquire.length} enquiries succeeded (${failures.length} failed)`;
                notify(msg, 'error');
                throw new Error(`${msg}: ${failures.join('; ')}`);
              }
              notify(
                createdCount > 0
                  ? `Request ${createdReq.id} & ${createdCount} enquir${createdCount === 1 ? 'y' : 'ies'} saved for ${seller.name}`
                  : `Availability request ${createdReq.id} saved for ${seller.name}`
              );
              return createdReq;
            }}
            onInspect3D={(part) => {
              if (demo) {
                setActiveTab('studio');
                window.dispatchEvent(new CustomEvent('partbridge:studio-tool', { detail: 5 }));
                return;
              }
              setSelected3DPart({ ...part, _ts: Date.now() });
              setView('landing');
              notify(`Opening 3D CAD viewer for ${part.name}`);
            }}
          />
        )}

        {activeTab === 'dashboard' && (
          <DashboardView
            metrics={metrics}
            tasks={tasks}
            requests={requests}
            role={role}
            onNavigate={setActiveTab}
            onToggleTaskDone={handleToggleTaskDone}
            onSelectRequest={handleSelectRequestAndMatch}
          />
        )}

        {activeTab === 'finder' && (
          <PartFinderView
            existingRequests={requests}
            onRequestCreatedAndMatch={handleRequestCreatedAndMatch}
          />
        )}

        {activeTab === 'matches' && (
          <MatchResultsView
            requests={requests}
            selectedRequest={selectedRequest}
            onSelectRequest={loadMatchesFor}
            matchData={matchData}
            loading={matchLoading}
            onEnquirySent={() => {
              notify('Procurement enquiry sent to supplier!');
              refreshAll();
            }}
          />
        )}

        {activeTab === 'tasks' && (
          <TaskBoardView
            tasks={tasks}
            onRefresh={() => {
              refreshAll();
            }}
          />
        )}

        {activeTab === 'inventory' && (
          <InventoryView
            inventory={inventory}
            globalSearch={globalSearch}
            onRefresh={() => {
              refreshAll();
              notify('Inventory updated');
            }}
          />
        )}

        {activeTab === 'requests' && role === 'supplier' && (
          <SellerRequestQueue requests={requests} inventory={inventory} organisations={organisations}
            offers={offers} demo={demo} session={workspaceSession} onRefresh={refreshAll} />
        )}
        {activeTab === 'requests' && role !== 'supplier' && (
          <RequestsView role={role}
            requests={requests}
            onSelectRequest={handleSelectRequestAndMatch}
            onRefresh={() => {
              refreshAll();
              notify('Request status updated');
            }}
          />
        )}

        {activeTab === 'offers' && (
          <OffersView
            offers={offers}
            role={role}
            onRefresh={() => {
              refreshAll();
              notify('Offer lifecycle updated');
            }}
          />
        )}

        {activeTab === 'admin' && (
          <AdminQAView
            organisations={organisations}
            audit={audit}
            onRefresh={() => {
              refreshAll();
              notify('Verification status updated');
            }}
          />
        )}
      </Layout>

      {toastEl}
    </>
  );
}

export default function App() {
  return <WorkspaceProvider><AppContent /></WorkspaceProvider>;
}

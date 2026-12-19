import React, { useEffect, useState, useCallback } from 'react';
import Layout from './components/Layout';
import DashboardView from './components/DashboardView';
import PartFinderView from './components/PartFinderView';
import MatchResultsView from './components/MatchResultsView';
import TaskBoardView from './components/TaskBoardView';
import InventoryView from './components/InventoryView';
import { RequestsView, OffersView } from './components/RequestsAndOffersViews';
import AdminQAView from './components/AdminQAView';
import { api } from './lib/api';
import { CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [role, setRole] = useState('buyer');
  const [globalSearch, setGlobalSearch] = useState('');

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
  }, [notify]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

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
  }, [notify]);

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

  if (initialLoading) {
    return (
      <div className="min-h-screen bg-[#141022] text-white flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-8 h-8 text-emerald-400 animate-spin" />
        <div className="text-lg font-bold tracking-wide">PartBridge.io</div>
        <div className="text-xs text-slate-400">Connecting to industrial network & matching engine...</div>
      </div>
    );
  }

  return (
    <>
      <Layout
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        role={role}
        setRole={(r) => {
          setRole(r);
          notify(`Switched workspace view to ${r.toUpperCase()} role`);
        }}
        metrics={metrics}
        globalSearch={globalSearch}
        setGlobalSearch={setGlobalSearch}
        onQuickAction={{ refresh: () => { refreshAll(); notify('Live metrics synced'); } }}
      >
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
          <PartFinderView onRequestCreatedAndMatch={handleRequestCreatedAndMatch} />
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

        {activeTab === 'requests' && (
          <RequestsView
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

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-5 right-5 z-50 px-4 py-3 rounded-xl shadow-xl border text-xs font-bold flex items-center gap-2 transition ${
            toast.type === 'error'
              ? 'bg-rose-600 text-white border-rose-500'
              : 'bg-[#141022] text-white border-emerald-500/40'
          }`}
        >
          {toast.type === 'error' ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
          <span>{toast.msg}</span>
        </div>
      )}
    </>
  );
}

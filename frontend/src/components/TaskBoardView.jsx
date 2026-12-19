import React, { useState, useMemo } from 'react';
import {
  CheckSquare, Plus, Search, LayoutGrid, List, Trash2, CheckCircle2,
  Clock, Filter, User, Tag, X
} from 'lucide-react';
import { api, PRIORITY_STYLES, timeUntil } from '../lib/api';

const COLUMNS = [
  { id: 'todo', label: 'To Do', accent: 'border-t-slate-400', bg: 'bg-slate-50/70' },
  { id: 'in_progress', label: 'In Progress', accent: 'border-t-sky-500', bg: 'bg-sky-50/40' },
  { id: 'review', label: 'Review / QA', accent: 'border-t-violet-500', bg: 'bg-violet-50/40' },
  { id: 'blocked', label: 'Blocked', accent: 'border-t-rose-500', bg: 'bg-rose-50/40' },
  { id: 'done', label: 'Completed', accent: 'border-t-emerald-500', bg: 'bg-emerald-50/40' },
];

const CATEGORIES = [
  'procurement', 'engineering_review', 'stock_verification',
  'logistics', 'supplier_onboarding', 'maintenance', 'qa_compliance',
];

export default function TaskBoardView({ tasks, onRefresh }) {
  const [viewMode, setViewMode] = useState('kanban');
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [newTask, setNewTask] = useState({
    title: '',
    description: '',
    category: 'procurement',
    priority: 'high',
    assignee_name: 'Arjun Deshmukh',
    department: 'Maintenance',
    plant_cluster: 'MIDC Hingna',
    estimated_mins: 30,
  });

  const filtered = useMemo(() => {
    return (tasks || []).filter((t) => {
      if (priorityFilter && t.priority !== priorityFilter) return false;
      if (categoryFilter && t.category !== categoryFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${t.title} ${t.description} ${t.assignee_name} ${t.plant_cluster} ${(t.tags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, search, priorityFilter, categoryFilter]);

  async function handleCreateTask(e) {
    e.preventDefault();
    if (!newTask.title.trim()) return;
    await api.createTask({
      ...newTask,
      checklist: [
        { id: 'c1', text: 'Verify technical specification & owner', done: false },
        { id: 'c2', text: 'Log completion confirmation', done: false },
      ],
      tags: [newTask.category, newTask.plant_cluster.toLowerCase().replace(/\s+/g, '-')],
    });
    setShowCreate(false);
    setNewTask({
      title: '', description: '', category: 'procurement', priority: 'high',
      assignee_name: 'Arjun Deshmukh', department: 'Maintenance', plant_cluster: 'MIDC Hingna', estimated_mins: 30,
    });
    onRefresh();
  }

  async function handleStatusChange(task, status) {
    await api.updateTask(task.id, { status });
    onRefresh();
  }

  async function handleToggleChecklistItem(task, itemId) {
    const updated = (task.checklist || []).map((c) => (c.id === itemId ? { ...c, done: !c.done } : c));
    await api.updateTask(task.id, { checklist: updated });
    onRefresh();
  }

  async function handleDelete(taskId) {
    const taskObj = (tasks || []).find((t) => t.id === taskId);
    const label = taskObj?.title || taskId;
    if (!window.confirm(`Delete task "${label}"?\n\nThis action cannot be undone.`)) {
      return;
    }
    await api.deleteTask(taskId);
    setSelectedIds((prev) => prev.filter((id) => id !== taskId));
    onRefresh();
  }

  async function handleBulkStatus(status) {
    if (selectedIds.length === 0) return;
    await api.bulkUpdateTasks({ task_ids: selectedIds, status });
    setSelectedIds([]);
    onRefresh();
  }

  function toggleSelect(id) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  const openCount = (tasks || []).filter((t) => t.status !== 'done').length;
  const critCount = (tasks || []).filter((t) => t.priority === 'critical' && t.status !== 'done').length;
  const blockedCount = (tasks || []).filter((t) => t.status === 'blocked').length;
  const doneCountAll = (tasks || []).filter((t) => t.status === 'done').length;

  return (
    <div className="space-y-5">
      {/* Task KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="kpi-card border-t-[3px] border-t-sky-500 px-4 py-3.5">
          <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Open Tasks</div>
          <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{openCount}</div>
          <div className="text-[11px] text-slate-500">Across {COLUMNS.length - 1} active stages</div>
        </div>
        <div className="kpi-card border-t-[3px] border-t-rose-500 px-4 py-3.5">
          <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Critical Priority</div>
          <div className="text-2xl font-bold text-rose-600 mt-1 tabular-nums">{critCount}</div>
          <div className="text-[11px] text-slate-500">Immediate SLA attention</div>
        </div>
        <div className="kpi-card border-t-[3px] border-t-amber-500 px-4 py-3.5">
          <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Blocked Items</div>
          <div className="text-2xl font-bold text-amber-700 mt-1 tabular-nums">{blockedCount}</div>
          <div className="text-[11px] text-slate-500">Waiting on stock/approval</div>
        </div>
        <div className="kpi-card border-t-[3px] border-t-emerald-500 px-4 py-3.5">
          <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Completed</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">{doneCountAll}</div>
          <div className="text-[11px] text-slate-500">Logged to audit trail</div>
        </div>
      </div>

      {/* Header Toolbar */}
      <div className="surface-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search industrial tasks, owners, tags..."
              className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-emerald-500"
            />
          </div>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white font-bold text-slate-600"
          >
            <option value="">All Priorities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white font-bold text-slate-600"
          >
            <option value="">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>
            ))}
          </select>
          <span className="text-xs font-bold text-slate-400 inline-flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" /> {filtered.length} tasks
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200/80">
            <button
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${viewMode === 'kanban' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Board
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${viewMode === 'list' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}
            >
              <List className="w-3.5 h-3.5" /> Table
            </button>
          </div>
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#24211D] hover:bg-[#7D5A3B] text-[#F6F3EE] text-xs font-bold shadow-sm transition cursor-pointer"
          >
            <Plus className="w-4 h-4" /> New Task
          </button>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="luxury-dark-glass rounded-full px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs shadow">
          <span className="font-bold">{selectedIds.length} industrial task(s) selected</span>
          <div className="flex items-center gap-2">
            <button onClick={() => handleBulkStatus('in_progress')} className="px-3.5 py-1 rounded-full bg-[#7D5A3B] hover:bg-[#9B7550] text-white font-bold cursor-pointer">Move In Progress</button>
            <button onClick={() => handleBulkStatus('done')} className="px-3.5 py-1 rounded-full bg-[#F6F3EE] text-[#1D1B18] hover:bg-white font-bold cursor-pointer">Mark Completed</button>
            <button onClick={() => setSelectedIds([])} className="px-2 py-1 text-[#D8CBB8] hover:text-white cursor-pointer">Clear</button>
          </div>
        </div>
      )}

      {/* KANBAN BOARD VIEW */}
      {viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4 items-start">
          {COLUMNS.map((col) => {
            const colTasks = filtered.filter((t) => t.status === col.id);
            return (
              <div key={col.id} className={`rounded-2xl border border-slate-200 border-t-[3px] ${col.accent} ${col.bg} p-3 space-y-2.5 min-h-[260px]`}>
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-bold text-slate-800">{col.label}</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600">
                    {colTasks.length}
                  </span>
                </div>
                {colTasks.map((t) => {
                  const p = PRIORITY_STYLES[t.priority] || PRIORITY_STYLES.medium;
                  const doneCount = (t.checklist || []).filter((c) => c.done).length;
                  const totalCheck = (t.checklist || []).length;
                  return (
                    <div key={t.id} className="bg-white rounded-xl border border-slate-200 p-3 shadow-xs hover:shadow-md transition space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <label className="flex items-start gap-2 cursor-pointer min-w-0">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(t.id)}
                            onChange={() => toggleSelect(t.id)}
                            className="mt-0.5 rounded border-slate-300 text-emerald-600"
                          />
                          <span className={`text-xs font-bold leading-snug ${t.status === 'done' ? 'line-through text-slate-400' : 'text-slate-800'}`}>
                            {t.title}
                          </span>
                        </label>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${p.cls}`}>{p.label}</span>
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 capitalize">
                          {t.category.replace(/_/g, ' ')}
                        </span>
                      </div>

                      {totalCheck > 0 && (
                        <div className="space-y-1 pt-1 border-t border-slate-100">
                          {(t.checklist || []).slice(0, 2).map((c) => (
                            <button
                              key={c.id}
                              onClick={() => handleToggleChecklistItem(t, c.id)}
                              className="w-full text-left flex items-center gap-1.5 text-[10px] text-slate-600 hover:text-slate-900"
                            >
                              <CheckCircle2 className={`w-3 h-3 shrink-0 ${c.done ? 'text-emerald-600' : 'text-slate-300'}`} />
                              <span className={`truncate ${c.done ? 'line-through text-slate-400' : ''}`}>{c.text}</span>
                            </button>
                          ))}
                          <div className="text-[9px] text-slate-400 font-bold">{doneCount}/{totalCheck} steps complete</div>
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 text-[10px] text-slate-500">
                        <span className="truncate inline-flex items-center gap-1"><User className="w-3 h-3" /> {t.assignee_name.split(' ')[0]}</span>
                        <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" /> {timeUntil(t.due_date)}</span>
                      </div>

                      <div className="flex items-center gap-1 pt-1">
                        <select
                          value={t.status}
                          onChange={(e) => handleStatusChange(t, e.target.value)}
                          className="flex-1 text-[10px] font-bold bg-slate-50 border border-slate-200 rounded-lg px-1.5 py-1 text-slate-700"
                        >
                          {COLUMNS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                        </select>
                        <button onClick={() => handleDelete(t.id)} className="p-1 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600" title="Delete task">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
                {colTasks.length === 0 && (
                  <div className="text-center py-6 text-[11px] text-slate-400">No tasks</div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* LIST / TABLE VIEW */
        <div className="surface-card overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                <th className="p-3 w-8"></th>
                <th className="p-3 font-bold">Task</th>
                <th className="p-3 font-bold">Category</th>
                <th className="p-3 font-bold">Priority</th>
                <th className="p-3 font-bold">Assignee</th>
                <th className="p-3 font-bold">SLA Due</th>
                <th className="p-3 font-bold">Status</th>
                <th className="p-3 font-bold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((t) => {
                const p = PRIORITY_STYLES[t.priority] || PRIORITY_STYLES.medium;
                return (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="p-3">
                      <input type="checkbox" checked={selectedIds.includes(t.id)} onChange={() => toggleSelect(t.id)} />
                    </td>
                    <td className="p-3">
                      <div className="font-bold text-slate-900">{t.title}</div>
                      <div className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                        <Tag className="w-2.5 h-2.5" /> {t.plant_cluster} • {t.department}
                      </div>
                    </td>
                    <td className="p-3 capitalize text-slate-600">{t.category.replace(/_/g, ' ')}</td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${p.cls}`}>{p.label}</span>
                    </td>
                    <td className="p-3 text-slate-700 font-bold">{t.assignee_name}</td>
                    <td className="p-3 text-slate-500">{timeUntil(t.due_date)}</td>
                    <td className="p-3">
                      <select
                        value={t.status}
                        onChange={(e) => handleStatusChange(t, e.target.value)}
                        className="text-[11px] font-bold bg-slate-50 border border-slate-200 rounded-lg px-2 py-1"
                      >
                        {COLUMNS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                      </select>
                    </td>
                    <td className="p-3 text-right">
                      <button onClick={() => handleDelete(t.id)} className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Task Modal */}
      {showCreate && (
        <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateTask} className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <CheckSquare className="w-4 h-4 text-emerald-700" /> Create Industrial To-Do Task
              </h3>
              <button type="button" onClick={() => setShowCreate(false)} className="p-1 text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Task Title *</label>
                <input required value={newTask.title} onChange={(e) => setNewTask({ ...newTask, title: e.target.value })} placeholder="e.g., Verify bearing seal batch before shift 2" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Description</label>
                <textarea rows={2} value={newTask.description} onChange={(e) => setNewTask({ ...newTask, description: e.target.value })} className="w-full rounded-xl border border-slate-200 p-2.5 text-xs" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Category</label>
                  <select value={newTask.category} onChange={(e) => setNewTask({ ...newTask, category: e.target.value })} className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs bg-white">
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Priority</label>
                  <select value={newTask.priority} onChange={(e) => setNewTask({ ...newTask, priority: e.target.value })} className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs bg-white">
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Assignee</label>
                  <input value={newTask.assignee_name} onChange={(e) => setNewTask({ ...newTask, assignee_name: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Plant Cluster</label>
                  <input value={newTask.plant_cluster} onChange={(e) => setNewTask({ ...newTask, plant_cluster: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600">Cancel</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold">Create Task</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

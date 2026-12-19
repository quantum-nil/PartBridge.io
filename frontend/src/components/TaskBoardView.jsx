import { useWorkspace } from '../lib/WorkspaceContext';
import React, { useState, useMemo, useEffect } from 'react';
import {
  CheckSquare, Plus, Search, LayoutGrid, List, Trash2, CheckCircle2,
  Clock, Filter, User, Tag, X, Users, Repeat, Download, Zap, MessageSquare, Send, Calendar
} from 'lucide-react';
import { PRIORITY_STYLES, timeUntil } from '../lib/api';

const COLUMNS = [
  { id: 'todo', label: 'To Do', accent: 'border-t-[#8E8070]' },
  { id: 'in_progress', label: 'In Progress', accent: 'border-t-[#7D5A3B]' },
  { id: 'review', label: 'Review / QA', accent: 'border-t-[#5E4A36]' },
  { id: 'blocked', label: 'Blocked', accent: 'border-t-[#7A2E2E]' },
  { id: 'done', label: 'Completed', accent: 'border-t-[#24211D]' },
];

const CATEGORIES = [
  'procurement', 'engineering_review', 'stock_verification',
  'logistics', 'supplier_onboarding', 'maintenance', 'qa_compliance',
];

export default function TaskBoardView({ tasks, onRefresh }) {
  const { api } = useWorkspace();
  const [viewMode, setViewMode] = useState('kanban'); // kanban | list | workload | recurring
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [bannerMsg, setBannerMsg] = useState('');

  // Enterprise additions
  const [workload, setWorkload] = useState([]);
  const [recurring, setRecurring] = useState([]);
  const [commentTask, setCommentTask] = useState(null);
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');

  const [newTask, setNewTask] = useState({
    title: '', description: '', category: 'procurement', priority: 'high',
    assignee_name: 'Arjun Deshmukh', department: 'Maintenance', plant_cluster: 'MIDC Hingna', estimated_mins: 30,
  });

  useEffect(() => {
    if (viewMode === 'workload') api.getTaskWorkload().then(setWorkload).catch(() => {});
    if (viewMode === 'recurring') api.getRecurringTasks().then(setRecurring).catch(() => {});
  }, [viewMode, tasks]);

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
    if (!selectedIds.length) return;
    await api.bulkUpdateTasks({ task_ids: selectedIds, status });
    setSelectedIds([]);
    onRefresh();
  }

  async function handleEscalate() {
    const res = await api.escalateTasks();
    setBannerMsg(`SLA Check complete: ${res.escalated_count} overdue task(s) escalated to Critical.`);
    onRefresh();
  }

  async function handleTriggerRecurring(id) {
    const res = await api.triggerRecurringTask(id);
    setBannerMsg(`Created preventive maintenance task ${res.created_task_id}.`);
    api.getRecurringTasks().then(setRecurring);
    onRefresh();
  }

  async function openComments(task) {
    setCommentTask(task);
    setComments(await api.getTaskComments(task.id));
  }

  async function submitComment(e) {
    e.preventDefault();
    if (!commentTask || !newComment.trim()) return;
    await api.addTaskComment(commentTask.id, { author_name: 'Arjun Deshmukh', author_role: 'buyer', body: newComment.trim() });
    setNewComment('');
    setComments(await api.getTaskComments(commentTask.id));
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
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="kpi-card border-t-[3px] border-t-[#7D5A3B] px-4 py-3.5">
          <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#6E6254]">Open Tasks</div>
          <div className="text-2xl font-bold text-[#1D1B18] mt-1 tabular-nums">{openCount}</div>
          <div className="text-[11px] text-[#6E6254]">Across 4 active stages</div>
        </div>
        <div className="kpi-card border-t-[3px] border-t-[#7A2E2E] px-4 py-3.5">
          <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#6E6254]">Critical Priority</div>
          <div className="text-2xl font-bold text-[#6B2323] mt-1 tabular-nums">{critCount}</div>
          <div className="text-[11px] text-[#6E6254]">Immediate SLA attention</div>
        </div>
        <div className="kpi-card border-t-[3px] border-t-[#A38362] px-4 py-3.5">
          <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#6E6254]">Blocked Items</div>
          <div className="text-2xl font-bold text-[#7D5A3B] mt-1 tabular-nums">{blockedCount}</div>
          <div className="text-[11px] text-[#6E6254]">Waiting on stock/approval</div>
        </div>
        <div className="kpi-card border-t-[3px] border-t-[#24211D] px-4 py-3.5">
          <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#6E6254]">Completed</div>
          <div className="text-2xl font-bold text-[#1D1B18] mt-1 tabular-nums">{doneCountAll}</div>
          <div className="text-[11px] text-[#6E6254]">Logged to audit trail</div>
        </div>
      </div>

      {bannerMsg && (
        <div className="luxury-dark-glass rounded-full px-5 py-2.5 text-xs font-bold flex items-center justify-between">
          <span>{bannerMsg}</span>
          <button onClick={() => setBannerMsg('')} className="text-[#D8CBB8] hover:text-white cursor-pointer"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {/* Toolbar */}
      <div className="surface-card p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-[#6E6254] absolute left-3 top-1/2 -translate-y-1/2" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search tasks, owners, tags..." className="w-full pl-8 pr-3 py-2 rounded-full border border-[#1D1B18]/12 bg-white/75 text-xs focus:outline-none focus:border-[#7D5A3B]" />
          </div>
          <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="px-3 py-2 rounded-full border border-[#1D1B18]/12 text-xs bg-white/75 font-bold text-[#2E2923]">
            <option value="">All Priorities</option>
            <option value="critical">Critical</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
          </select>
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="px-3 py-2 rounded-full border border-[#1D1B18]/12 text-xs bg-white/75 font-bold text-[#2E2923]">
            <option value="">All Categories</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>)}
          </select>
          <span className="text-xs font-bold text-[#6E6254] inline-flex items-center gap-1 tabular-nums"><Filter className="w-3.5 h-3.5" /> {filtered.length}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex bg-[#1D1B18]/[0.06] p-1 rounded-full">
            {[
              { id: 'kanban', label: 'Board', icon: LayoutGrid },
              { id: 'list', label: 'Table', icon: List },
              { id: 'schedule', label: 'Schedule', icon: Calendar },
              { id: 'workload', label: 'Workload', icon: Users },
              { id: 'recurring', label: 'Recurring PM', icon: Repeat },
            ].map((v) => {
              const Icon = v.icon;
              return (
                <button key={v.id} onClick={() => setViewMode(v.id)} className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${viewMode === v.id ? 'bg-[#24211D] text-[#F6F3EE]' : 'text-[#4C453C]'}`}>
                  <Icon className="w-3 h-3" /> {v.label}
                </button>
              );
            })}
          </div>
          <button onClick={handleEscalate} title="Run SLA Escalation Check" className="inline-flex items-center gap-1 px-3 py-2 rounded-full border border-[#1D1B18]/15 bg-white/75 hover:bg-white text-[11px] font-bold text-[#24211D] cursor-pointer">
            <Zap className="w-3.5 h-3.5 text-[#7D5A3B]" /> Escalate SLA
          </button>
          <a href={api.tasksExportUrl()} download className="inline-flex items-center gap-1 px-3 py-2 rounded-full border border-[#1D1B18]/15 bg-white/75 hover:bg-white text-[11px] font-bold text-[#24211D]">
            <Download className="w-3.5 h-3.5 text-[#7D5A3B]" /> CSV
          </a>
          <button onClick={() => setShowCreate(true)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#24211D] hover:bg-[#7D5A3B] text-[#F6F3EE] text-xs font-bold shadow-sm transition cursor-pointer">
            <Plus className="w-4 h-4" /> New Task
          </button>
        </div>
      </div>

      {/* Bulk Bar */}
      {selectedIds.length > 0 && (
        <div className="luxury-dark-glass rounded-full px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs shadow">
          <span className="font-bold">{selectedIds.length} task(s) selected</span>
          <div className="flex items-center gap-2">
            <button onClick={() => handleBulkStatus('in_progress')} className="px-3.5 py-1 rounded-full bg-[#7D5A3B] text-white font-bold cursor-pointer">In Progress</button>
            <button onClick={() => handleBulkStatus('done')} className="px-3.5 py-1 rounded-full bg-[#F6F3EE] text-[#1D1B18] font-bold cursor-pointer">Mark Done</button>
            <button onClick={() => setSelectedIds([])} className="px-2 py-1 text-[#D8CBB8] cursor-pointer">Clear</button>
          </div>
        </div>
      )}

      {/* KANBAN */}
      {viewMode === 'kanban' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4 items-start">
          {COLUMNS.map((col) => {
            const colTasks = filtered.filter((t) => t.status === col.id);
            return (
              <div key={col.id} className={`surface-card border-t-[3px] ${col.accent} p-3 space-y-2.5 min-h-[260px]`}>
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-bold text-[#1D1B18]">{col.label}</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#1D1B18]/[0.06] text-[#24211D] tabular-nums">{colTasks.length}</span>
                </div>
                {colTasks.map((t) => {
                  const p = PRIORITY_STYLES[t.priority] || PRIORITY_STYLES.medium;
                  return (
                    <div key={t.id} className="bg-white/80 hover:bg-white rounded-2xl border border-white p-3 shadow-xs space-y-2 transition">
                      <label className="flex items-start gap-2 cursor-pointer">
                        <input type="checkbox" checked={selectedIds.includes(t.id)} onChange={() => toggleSelect(t.id)} className="mt-0.5" />
                        <span className={`text-xs font-bold leading-snug ${t.status === 'done' ? 'line-through text-[#8E8070]' : 'text-[#1D1B18]'}`}>{t.title}</span>
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full border ${p.cls}`}>{p.label}</span>
                        <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-[#1D1B18]/[0.05] text-[#5C5347] capitalize">{t.category.replace(/_/g, ' ')}</span>
                      </div>
                      {(t.checklist || []).slice(0, 2).map((c) => (
                        <button key={c.id} onClick={() => handleToggleChecklistItem(t, c.id)} className="w-full text-left flex items-center gap-1.5 text-[10px] text-[#5C5347] cursor-pointer">
                          <CheckCircle2 className={`w-3 h-3 shrink-0 ${c.done ? 'text-[#24211D]' : 'text-[#C9B49A]'}`} />
                          <span className={`truncate ${c.done ? 'line-through opacity-60' : ''}`}>{c.text}</span>
                        </button>
                      ))}
                      <div className="flex items-center justify-between pt-1.5 border-t border-[#1D1B18]/6 text-[10px] text-[#6E6254]">
                        <span className="truncate inline-flex items-center gap-1"><User className="w-3 h-3" /> {t.assignee_name.split(' ')[0]}</span>
                        <span className="inline-flex items-center gap-1 tabular-nums"><Clock className="w-3 h-3" /> {timeUntil(t.due_date)}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <select value={t.status} onChange={(e) => handleStatusChange(t, e.target.value)} className="flex-1 text-[10px] font-bold bg-[#F6F3EE] border border-[#1D1B18]/10 rounded-lg px-1.5 py-1">
                          {COLUMNS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                        </select>
                        <button onClick={() => openComments(t)} title="Comments & thread" className="p-1 rounded-lg hover:bg-[#1D1B18]/8 text-[#6E6254] cursor-pointer"><MessageSquare className="w-3.5 h-3.5" /></button>
                        <button onClick={() => handleDelete(t.id)} title="Delete" className="p-1 rounded-lg hover:bg-[#7A2E2E]/10 text-[#6E6254] hover:text-[#6B2323] cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}

      {/* TABLE */}
      {viewMode === 'list' && (
        <div className="surface-card overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-[#1D1B18]/[0.03] text-[10px] uppercase tracking-[0.12em] text-[#6E6254]">
                <th className="p-3 w-8"></th>
                <th className="p-3 font-bold">Task</th>
                <th className="p-3 font-bold">Priority</th>
                <th className="p-3 font-bold">Assignee</th>
                <th className="p-3 font-bold">SLA Due</th>
                <th className="p-3 font-bold">Status</th>
                <th className="p-3 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1D1B18]/[0.06]">
              {filtered.map((t) => {
                const p = PRIORITY_STYLES[t.priority] || PRIORITY_STYLES.medium;
                return (
                  <tr key={t.id} className="hover:bg-white/60">
                    <td className="p-3"><input type="checkbox" checked={selectedIds.includes(t.id)} onChange={() => toggleSelect(t.id)} /></td>
                    <td className="p-3">
                      <div className="font-bold text-[#1D1B18]">{t.title}</div>
                      <div className="text-[10px] text-[#6E6254] flex items-center gap-1"><Tag className="w-2.5 h-2.5" /> {t.plant_cluster} • {t.department}</div>
                    </td>
                    <td className="p-3"><span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${p.cls}`}>{p.label}</span></td>
                    <td className="p-3 font-bold text-[#24211D]">{t.assignee_name}</td>
                    <td className="p-3 text-[#6E6254] tabular-nums">{timeUntil(t.due_date)}</td>
                    <td className="p-3">
                      <select value={t.status} onChange={(e) => handleStatusChange(t, e.target.value)} className="text-[11px] font-bold bg-white/80 border border-[#1D1B18]/12 rounded-full px-2.5 py-1">
                        {COLUMNS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                      </select>
                    </td>
                    <td className="p-3 text-right whitespace-nowrap">
                      <button onClick={() => openComments(t)} className="p-1.5 text-[#6E6254] hover:text-[#1D1B18] cursor-pointer"><MessageSquare className="w-3.5 h-3.5" /></button>
                      <button onClick={() => handleDelete(t.id)} className="p-1.5 text-[#6E6254] hover:text-[#6B2323] cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* SCHEDULE / DUE-DATE AGENDA VIEW */}
      {viewMode === 'schedule' && (() => {
        const now = Date.now();
        const dayMs = 86400000;
        const groups = [
          { key: 'overdue', label: 'Overdue', accent: 'border-t-[#7A2E2E]', items: [] },
          { key: 'today', label: 'Due Within 24 Hours', accent: 'border-t-[#7D5A3B]', items: [] },
          { key: 'week', label: 'Next 7 Days', accent: 'border-t-[#A38362]', items: [] },
          { key: 'later', label: 'Later / Scheduled', accent: 'border-t-[#24211D]', items: [] },
        ];
        filtered
          .filter((t) => t.status !== 'done')
          .forEach((t) => {
            const dueMs = new Date(t.due_date).getTime();
            if (dueMs < now) groups[0].items.push(t);
            else if (dueMs - now <= dayMs) groups[1].items.push(t);
            else if (dueMs - now <= 7 * dayMs) groups[2].items.push(t);
            else groups[3].items.push(t);
          });
        return (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            {groups.map((g) => (
              <div key={g.key} className={`surface-card border-t-[3px] ${g.accent} p-4 space-y-2.5`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#1D1B18]">{g.label}</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#1D1B18]/[0.06] text-[#24211D] tabular-nums">
                    {g.items.length}
                  </span>
                </div>
                {g.items.length === 0 ? (
                  <div className="text-[11px] text-[#6E6254] py-4 text-center">No open tasks in this window</div>
                ) : (
                  g.items.map((t) => {
                    const p = PRIORITY_STYLES[t.priority] || PRIORITY_STYLES.medium;
                    return (
                      <div key={t.id} className="p-3 rounded-2xl bg-white/80 border border-white flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <div className="font-bold text-[#1D1B18] truncate">{t.title}</div>
                          <div className="text-[10.5px] text-[#6E6254] flex items-center gap-2 mt-0.5">
                            <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold border ${p.cls}`}>{p.label}</span>
                            <span>{t.assignee_name}</span>
                            <span className="tabular-nums">{timeUntil(t.due_date)}</span>
                          </div>
                        </div>
                        <button
                          onClick={() => handleStatusChange(t, 'done')}
                          className="px-3 py-1 rounded-full bg-[#24211D] hover:bg-[#7D5A3B] text-[#F6F3EE] text-[10px] font-bold shrink-0 cursor-pointer"
                        >
                          Done
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            ))}
          </div>
        );
      })()}

      {/* WORKLOAD VIEW */}
      {viewMode === 'workload' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {workload.map((w) => (
            <div key={w.assignee_name} className="kpi-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="font-bold text-sm text-[#1D1B18]">{w.assignee_name}</div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#24211D] text-[#F6F3EE] text-[10px] font-bold tabular-nums">{w.open} open</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="p-2 rounded-xl bg-white/70"><div className="font-bold text-[#6B2323] tabular-nums">{w.critical}</div><div className="text-[9.5px] text-[#6E6254]">Critical</div></div>
                <div className="p-2 rounded-xl bg-white/70"><div className="font-bold text-[#7D5A3B] tabular-nums">{w.blocked}</div><div className="text-[9.5px] text-[#6E6254]">Blocked</div></div>
                <div className="p-2 rounded-xl bg-white/70"><div className="font-bold text-[#1D1B18] tabular-nums">{w.done}</div><div className="text-[9.5px] text-[#6E6254]">Done</div></div>
              </div>
              <div className="text-[11px] text-[#6E6254]">Remaining est. load: <strong className="text-[#1D1B18] tabular-nums">{Math.round(w.remaining_mins / 60 * 10) / 10} hrs</strong></div>
            </div>
          ))}
        </div>
      )}

      {/* RECURRING PM SCHEDULES */}
      {viewMode === 'recurring' && (
        <div className="space-y-3">
          {recurring.map((r) => (
            <div key={r.id} className="kpi-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <Repeat className="w-4 h-4 text-[#7D5A3B]" />
                  <h4 className="text-sm font-bold text-[#1D1B18]">{r.title}</h4>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#1D1B18]/[0.06] text-[#24211D]">{r.cadence_label}</span>
                </div>
                <p className="text-xs text-[#6E6254] mt-1">{r.description}</p>
                <div className="text-[10.5px] text-[#7D5A3B] font-mono mt-1">{r.rrule} • Owner: {r.assignee_name}</div>
              </div>
              <button onClick={() => handleTriggerRecurring(r.id)} className="luxury-dark-glass px-4 py-2 rounded-full text-xs font-bold shrink-0 cursor-pointer">
                Run Now
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Task Comments Modal */}
      {commentTask && (
        <div className="fixed inset-0 bg-[#1D1B18]/45 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="luxury-glass-strong rounded-3xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#1D1B18] truncate pr-2">Thread: {commentTask.title}</h3>
              <button onClick={() => setCommentTask(null)} className="text-[#6E6254] cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="max-h-60 overflow-y-auto space-y-2">
              {comments.length === 0 ? (
                <div className="text-xs text-[#6E6254] text-center py-6">No comments yet. Add the first shift handoff note.</div>
              ) : comments.map((c) => (
                <div key={c.id} className="p-3 rounded-2xl bg-white/80 text-xs space-y-0.5">
                  <div className="font-bold text-[#1D1B18]">{c.author_name} <span className="text-[9.5px] uppercase text-[#7D5A3B]">({c.author_role})</span></div>
                  <div className="text-[#3A352E]">{c.body}</div>
                </div>
              ))}
            </div>
            <form onSubmit={submitComment} className="flex gap-2">
              <input value={newComment} onChange={(e) => setNewComment(e.target.value)} placeholder="Write update or shift handoff note..." className="flex-1 rounded-full border border-[#1D1B18]/15 bg-white px-3.5 py-2 text-xs" />
              <button type="submit" className="w-9 h-9 rounded-full bg-[#24211D] text-white flex items-center justify-center cursor-pointer"><Send className="w-3.5 h-3.5" /></button>
            </form>
          </div>
        </div>
      )}

      {/* Create Task Modal */}
      {showCreate && (
        <div className="fixed inset-0 bg-[#1D1B18]/45 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateTask} className="luxury-glass-strong rounded-3xl max-w-lg w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#1D1B18] flex items-center gap-2"><CheckSquare className="w-4 h-4 text-[#7D5A3B]" /> Create Industrial Task</h3>
              <button type="button" onClick={() => setShowCreate(false)} className="text-[#6E6254] cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-3 text-xs">
              <input required value={newTask.title} onChange={(e) => setNewTask({ ...newTask, title: e.target.value })} placeholder="Task title *" className="w-full rounded-xl border border-[#1D1B18]/15 bg-white px-3 py-2" />
              <textarea rows={2} value={newTask.description} onChange={(e) => setNewTask({ ...newTask, description: e.target.value })} placeholder="Description" className="w-full rounded-xl border border-[#1D1B18]/15 bg-white p-2.5" />
              <div className="grid grid-cols-2 gap-3">
                <select value={newTask.category} onChange={(e) => setNewTask({ ...newTask, category: e.target.value })} className="rounded-xl border border-[#1D1B18]/15 bg-white px-2.5 py-2">
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>)}
                </select>
                <select value={newTask.priority} onChange={(e) => setNewTask({ ...newTask, priority: e.target.value })} className="rounded-xl border border-[#1D1B18]/15 bg-white px-2.5 py-2">
                  <option value="critical">Critical</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
                </select>
                <input value={newTask.assignee_name} onChange={(e) => setNewTask({ ...newTask, assignee_name: e.target.value })} placeholder="Assignee" className="rounded-xl border border-[#1D1B18]/15 bg-white px-3 py-2" />
                <input value={newTask.plant_cluster} onChange={(e) => setNewTask({ ...newTask, plant_cluster: e.target.value })} placeholder="Cluster" className="rounded-xl border border-[#1D1B18]/15 bg-white px-3 py-2" />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-full border border-[#1D1B18]/15 text-xs font-bold cursor-pointer">Cancel</button>
              <button type="submit" className="px-5 py-2 rounded-full bg-[#24211D] hover:bg-[#7D5A3B] text-white text-xs font-bold cursor-pointer">Create Task</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

const API_BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  if (!res.ok) {
    let errText = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      errText = data.detail || JSON.stringify(data);
    } catch {
      errText = await res.text();
    }
    throw new Error(errText);
  }
  return res.json();
}

export const api = {
  health: () => request('/health'),
  getOrganisations: () => request('/organisations'),
  verifyOrganisation: (id, verification_status) =>
    request(`/organisations/${id}/verify`, {
      method: 'PATCH',
      body: JSON.stringify({ verification_status, actor_role: 'admin' }),
    }),
  createSupplier: (payload) =>
    request('/suppliers', { method: 'POST', body: JSON.stringify(payload) }),

  getInventory: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null)
    ).toString();
    return request(`/inventory${qs ? `?${qs}` : ''}`);
  },
  createInventory: (payload) =>
    request('/inventory', { method: 'POST', body: JSON.stringify(payload) }),
  updateInventory: (id, payload) =>
    request(`/inventory/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  confirmInventory: (id) =>
    request(`/inventory/${id}/confirm`, { method: 'POST' }),
  importInventoryCSV: (csv_text, supplier_org_id = 'org-sup-1') =>
    request('/inventory/csv', {
      method: 'POST',
      body: JSON.stringify({ csv_text, supplier_org_id }),
    }),

  parseText: (free_text, specs = {}) =>
    request('/parse', { method: 'POST', body: JSON.stringify({ free_text, specs }) }),

  getRequests: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== '' && v !== undefined)
    ).toString();
    return request(`/requests${qs ? `?${qs}` : ''}`);
  },
  getRequestDetail: (id) => request(`/requests/${id}`),
  createRequest: (payload) =>
    request('/requests', { method: 'POST', body: JSON.stringify(payload) }),
  updateRequestStatus: (id, status, actor_role = 'buyer') =>
    request(`/requests/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, actor_role }),
    }),
  runMatch: (requestId) =>
    request(`/requests/${requestId}/match`, { method: 'POST' }),
  getMatches: (requestId) => request(`/requests/${requestId}/matches`),

  getOffers: (status = '') => request(`/offers${status ? `?status=${status}` : ''}`),
  createOffer: (requestId, payload) =>
    request(`/requests/${requestId}/offers`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateOffer: (offerId, payload) =>
    request(`/offers/${offerId}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  getTasks: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== '' && v !== undefined)
    ).toString();
    return request(`/tasks${qs ? `?${qs}` : ''}`);
  },
  createTask: (payload) =>
    request('/tasks', { method: 'POST', body: JSON.stringify(payload) }),
  updateTask: (id, payload) =>
    request(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  bulkUpdateTasks: (payload) =>
    request('/tasks/bulk', { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteTask: (id) => request(`/tasks/${id}`, { method: 'DELETE' }),

  getMetrics: () => request('/admin/metrics'),
  getAudit: (limit = 40) => request(`/admin/audit?limit=${limit}`),
  runTests: () => request('/admin/run-tests', { method: 'POST' }),
};

export function formatINR(value) {
  if (value === null || value === undefined || value === '') return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(value));
}

export function timeUntil(isoStr) {
  if (!isoStr) return '—';
  const diffMs = new Date(isoStr).getTime() - Date.now();
  const absH = Math.abs(diffMs) / 3600000;
  if (absH < 1) return diffMs < 0 ? 'Overdue' : '<1h left';
  if (absH < 48) {
    const h = Math.round(absH);
    return diffMs < 0 ? `${h}h overdue` : `${h}h left`;
  }
  const d = Math.round(absH / 24);
  return diffMs < 0 ? `${d}d overdue` : `${d}d left`;
}

export function formatDateShort(isoStr) {
  if (!isoStr) return '—';
  return new Date(isoStr).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const CONDITION_LABELS = {
  new_oem: 'New OEM',
  new_aftermarket: 'Aftermarket',
  refurbished: 'Refurbished',
  reusable_inspected: 'Inspected Reusable',
};

export const URGENCY_STYLES = {
  production_stopped: { label: 'Production Stopped', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  high: { label: 'High Priority', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  medium: { label: 'Medium', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  low: { label: 'Low', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

export const PRIORITY_STYLES = {
  critical: { label: 'Critical', cls: 'bg-rose-50 text-rose-700 border-rose-200', dot: 'bg-rose-500' },
  high: { label: 'High', cls: 'bg-amber-50 text-amber-700 border-amber-200', dot: 'bg-amber-500' },
  medium: { label: 'Medium', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', dot: 'bg-emerald-500' },
  low: { label: 'Low', cls: 'bg-slate-100 text-slate-600 border-slate-200', dot: 'bg-slate-400' },
};

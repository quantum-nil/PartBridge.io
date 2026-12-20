const API_BASE = import.meta.env?.VITE_API_BASE_URL ||
  (import.meta.env?.DEV ? '/api' : 'https://caliber-api-3ngj.onrender.com/api');

export function getGoogleSsoLoginUrl() {
  return `${API_BASE}/auth/sso/login`;
}

export function getAuthToken() {
  try { return localStorage.getItem('pb_token') || ''; } catch { return ''; }
}
export function setAuthToken(token) {
  try {
    if (token) localStorage.setItem('pb_token', token);
    else localStorage.removeItem('pb_token');
  } catch { /* ignore */ }
}

async function request(path, options = {}) {
  const token = getAuthToken();
  const isForm = options.body instanceof FormData;
  const headers = {
    ...(isForm ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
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
  const ct = res.headers.get('content-type') || '';
  return ct.includes('application/json') ? res.json() : res.text();
}

export const api = {
  health: () => request('/health'),

  // Auth & RBAC
  login: (email, password) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  register: (payload) =>
    request('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  me: () => request('/auth/me'),
  googleSsoStatus: (options = {}) => request('/auth/sso/status', options),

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
  confirmAllStale: (maxAgeDays = 14) =>
    request(`/inventory/confirm-stale?max_age_days=${maxAgeDays}`, { method: 'POST' }),
  importInventoryCSV: (csv_text, supplier_org_id = 'org-sup-1') =>
    request('/inventory/csv', {
      method: 'POST',
      body: JSON.stringify({ csv_text, supplier_org_id }),
    }),

  // AI, OCR, Image Discovery & Logs
  parseText: (free_text, specs = {}) =>
    request('/parse', { method: 'POST', body: JSON.stringify({ free_text, specs }) }),
  visionScan: (payload) => request('/vision-scan', { method: 'POST', body: JSON.stringify(payload) }),
  aiInsight: (kind, data) => request('/ai/insight', { method: 'POST', body: JSON.stringify({ kind, data }) }),
  aiSuggest: (q, { limit = 18, useAi = false, signal } = {}) => {
    const qs = new URLSearchParams({ q: q || '', limit: String(limit), use_ai: useAi ? 'true' : 'false' }).toString();
    return request(`/ai/suggest?${qs}`, { signal });
  },
  universalSearch: (q, { manufacturer = '', category = '', limit = 20, signal } = {}) => {
    const params = { q: q || '', limit: String(limit) };
    if (manufacturer) params.manufacturer = manufacturer;
    if (category) params.category = category;
    return request(`/search/universal?${new URLSearchParams(params).toString()}`, { signal });
  },
  checkCompatibility: (query, part_id, specs = {}) =>
    request('/search/compatibility', { method: 'POST', body: JSON.stringify({ query, part_id, specs }) }),
  recordSearchFeedback: (payload) =>
    request('/search/feedback', { method: 'POST', body: JSON.stringify(payload) }),
  getAILogs: (limit = 30) => request(`/ai/logs?limit=${limit}`),
  ocrExtract: (raw_text) =>
    request('/ocr/extract', { method: 'POST', body: JSON.stringify({ raw_text }) }),
  imageDiscover: (file, hint_text = '') => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('hint_text', hint_text);
    return request('/discovery/image', { method: 'POST', body: fd });
  },

  // Attachments
  getAttachments: (entity_type = '', entity_id = '') => {
    const qs = new URLSearchParams(
      Object.entries({ entity_type, entity_id }).filter(([, v]) => v)
    ).toString();
    return request(`/attachments${qs ? `?${qs}` : ''}`);
  },
  uploadAttachment: (file, entity_type = 'organisation', entity_id = 'org-sup-3', category = 'kyb_document') => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('entity_type', entity_type);
    fd.append('entity_id', entity_id);
    fd.append('category', category);
    return request('/attachments', { method: 'POST', body: fd });
  },

  getRequestReviews: () => request('/request-reviews'),
  saveRequestReview: (requestId, supplierId, payload) =>
    request(`/requests/${requestId}/reviews/${supplierId}`, { method: 'PUT', body: JSON.stringify(payload) }),

  // Requests & Matches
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

  // Offers & Logistics Shipments
  getOffers: (status = '') => request(`/offers${status ? `?status=${status}` : ''}`),
  createOffer: (requestId, payload) =>
    request(`/requests/${requestId}/offers`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateOffer: (offerId, payload) =>
    request(`/offers/${offerId}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  getShipments: () => request('/shipments'),
  createShipment: (offerId, payload) =>
    request(`/offers/${offerId}/shipment`, { method: 'POST', body: JSON.stringify(payload) }),
  updateShipment: (shipmentId, payload) =>
    request(`/shipments/${shipmentId}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  // Industrial-Scale Tasks
  getTasks: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== '' && v !== undefined)
    ).toString();
    return request(`/tasks${qs ? `?${qs}` : ''}`);
  },
  getTasksPaged: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== '' && v !== undefined)
    ).toString();
    return request(`/tasks/paged${qs ? `?${qs}` : ''}`);
  },
  createTask: (payload) =>
    request('/tasks', { method: 'POST', body: JSON.stringify(payload) }),
  updateTask: (id, payload) =>
    request(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  bulkUpdateTasks: (payload) =>
    request('/tasks/bulk', { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteTask: (id) => request(`/tasks/${id}`, { method: 'DELETE' }),
  getTaskWorkload: () => request('/tasks/workload'),
  escalateTasks: () => request('/tasks/escalate', { method: 'POST' }),
  getRecurringTasks: () => request('/tasks/recurring'),
  createRecurringTask: (payload) =>
    request('/tasks/recurring', { method: 'POST', body: JSON.stringify(payload) }),
  triggerRecurringTask: (id) =>
    request(`/tasks/recurring/${id}/trigger`, { method: 'POST' }),
  getTaskComments: (id) => request(`/tasks/${id}/comments`),
  addTaskComment: (id, payload) =>
    request(`/tasks/${id}/comments`, { method: 'POST', body: JSON.stringify(payload) }),
  tasksExportUrl: () => `${API_BASE}/tasks/export.csv`,
  inventoryExportUrl: () => `${API_BASE}/inventory/export.csv`,
  auditExportUrl: () => `${API_BASE}/admin/audit/export.csv`,
  requestsExportUrl: () => `${API_BASE}/requests/export.csv`,
  offersExportUrl: () => `${API_BASE}/offers/export.csv`,

  // Notifications, Billing & Forecast
  getNotifications: (role = 'all') => request(`/notifications?role=${role}`),
  markNotificationRead: (id) => request(`/notifications/${id}/read`, { method: 'PATCH' }),
  testWebhook: (payload) =>
    request('/notifications/webhook-test', { method: 'POST', body: JSON.stringify(payload) }),
  getBilling: () => request('/billing'),
  upgradePlan: (org_id, plan_tier) =>
    request('/billing/upgrade', { method: 'POST', body: JSON.stringify({ org_id, plan_tier }) }),
  getForecast: () => request('/analytics/forecast'),

  getMetrics: () => request('/admin/metrics'),
  getSuppliersIntelligence: () => request('/suppliers/intelligence'),
  getDuplicateSuppliers: () => request('/suppliers/duplicates'),
  recommendSuppliers: (requestId, requireVerified = false) =>
    request(`/suppliers/recommend/${requestId}?require_verified=${requireVerified ? 'true' : 'false'}`),
  recordSupplierFeedback: (payload) =>
    request('/suppliers/recommend/feedback', { method: 'POST', body: JSON.stringify(payload) }),
  getAudit: (limit = 40) => request(`/admin/audit?limit=${limit}`),
  runTests: () => request('/admin/run-tests', { method: 'POST' }),
  getIntegrations: () => request('/system/integrations'),
  getMetricsSummary: () => request('/system/metrics-summary'),
  getOutbox: (limit = 30) => request(`/admin/outbox?limit=${limit}`),
  getSecurityPermissions: () => request('/security/permissions'),

  // Enterprise Procurement & RFQ Lifecycle (Prompt 06)
  getProcurementDashboard: () => request('/procurement/dashboard'),
  getProcurementRfqs: (limit = 50) => request(`/procurement/rfqs?limit=${limit}`),
  createProcurementRfq: (payload) =>
    request('/procurement/rfqs', { method: 'POST', body: JSON.stringify(payload) }),
  transitionProcurementRfq: (rfqId, payload) =>
    request(`/procurement/rfqs/${rfqId}/transition`, { method: 'POST', body: JSON.stringify(payload) }),
  compareProcurementQuotes: (rfqId) => request(`/procurement/rfqs/${rfqId}/compare`),
  submitProcurementQuote: (rfqId, payload) =>
    request(`/procurement/rfqs/${rfqId}/quotations`, { method: 'POST', body: JSON.stringify(payload) }),
  getPurchaseOrders: (limit = 50) => request(`/purchase-orders?limit=${limit}`),
  createPurchaseOrder: (payload) =>
    request('/purchase-orders', { method: 'POST', body: JSON.stringify(payload) }),
  getSupplierCertifications: (orgId) => request(`/suppliers/${encodeURIComponent(orgId)}/certifications`),
  addSupplierCertification: (orgId, payload) =>
    request(`/suppliers/${encodeURIComponent(orgId)}/certifications`, { method: 'POST', body: JSON.stringify(payload) }),
  updateSupplierCertification: (orgId, certId, payload) =>
    request(`/suppliers/${encodeURIComponent(orgId)}/certifications/${encodeURIComponent(certId)}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  // Maintenance & CMMS (Prompt 07)
  getMaintenanceAssets: () => request('/maintenance/assets'),
  createMaintenanceAsset: (payload) =>
    request('/maintenance/assets', { method: 'POST', body: JSON.stringify(payload) }),
  getMaintenanceWorkOrders: () => request('/maintenance/work-orders'),
  createMaintenanceWorkOrder: (payload) =>
    request('/maintenance/work-orders', { method: 'POST', body: JSON.stringify(payload) }),
  triggerWorkOrderProcurement: (woId) =>
    request(`/maintenance/work-orders/${woId}/trigger-procurement`, { method: 'POST' }),
  getMaintenanceAnalytics: () => request('/maintenance/analytics'),

  // Predictive Inventory Intelligence (Prompt 08)
  getInventoryAbcXyz: () => request('/inventory/abc-xyz'),
  getInventoryTransfers: () => request('/inventory/transfers'),
  optimizeInventoryBudget: (budgetInr = 50000, criticality = 'essential') =>
    request(`/inventory/optimize-budget?budget_inr=${budgetInr}&criticality=${criticality}`, { method: 'POST' }),
  runInventoryBacktest: (series, minTrain = 4) =>
    request('/inventory/backtest', { method: 'POST', body: JSON.stringify({ series, min_train: minTrain }) }),

  // Vendor & Spend Intelligence (Prompt 09)
  getSpendIntelligence: () => request('/spend/intelligence'),
  getSpendConsolidation: () => request('/spend/consolidation'),
  getSpendVendorRisks: () => request('/spend/vendor-risks'),

  // Multimodal AI Assistant & Evaluation (Prompt 10)
  getAiAssistantTools: () => request('/ai/assistant/tools'),
  askAiAssistant: (payload) =>
    request('/ai/assistant', { method: 'POST', body: JSON.stringify(payload) }),
  extractDocumentEvidence: (payload) =>
    request('/ai/document/extract', { method: 'POST', body: JSON.stringify(payload) }),
  getAiEvalMetrics: () => request('/ai/evaluation/metrics'),

  // ERP & Accounting Gateway (Prompt 11)
  getErpConnectors: () => request('/erp/connectors'),
  getErpLogs: (limit = 30) => request(`/erp/logs?limit=${limit}`),
  reconcileErp: (payload) =>
    request('/erp/reconcile', { method: 'POST', body: JSON.stringify(payload) }),

  saveAICorrection: (logId, corrections) =>
    request(`/ai/logs/${logId}/correction`, {
      method: 'PATCH',
      body: JSON.stringify({ corrections }),
    }),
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
  production_stopped: { label: 'Production Stopped', cls: 'bg-[#7A2E2E]/10 text-[#6B2323] border-[#7A2E2E]/25' },
  high: { label: 'High Priority', cls: 'bg-[#7D5A3B]/12 text-[#6B4A2E] border-[#7D5A3B]/30' },
  medium: { label: 'Medium', cls: 'bg-[#1D1B18]/[0.06] text-[#3A352E] border-[#1D1B18]/12' },
  low: { label: 'Low', cls: 'bg-white/60 text-[#6E6254] border-[#1D1B18]/10' },
};

export const PRIORITY_STYLES = {
  critical: { label: 'Critical', cls: 'bg-[#7A2E2E]/10 text-[#6B2323] border-[#7A2E2E]/25', dot: 'bg-[#7A2E2E]' },
  high: { label: 'High', cls: 'bg-[#7D5A3B]/12 text-[#6B4A2E] border-[#7D5A3B]/30', dot: 'bg-[#7D5A3B]' },
  medium: { label: 'Medium', cls: 'bg-[#1D1B18]/[0.06] text-[#3A352E] border-[#1D1B18]/12', dot: 'bg-[#3A352E]' },
  low: { label: 'Low', cls: 'bg-white/60 text-[#6E6254] border-[#1D1B18]/10', dot: 'bg-[#8E8070]' },
};

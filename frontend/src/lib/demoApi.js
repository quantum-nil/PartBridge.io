import fixture from './demoFixture.json' with { type: 'json' };

function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (quoted && text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = !quoted;
    } else if (ch === ',' && !quoted) { row.push(cell); cell = ''; }
    else if ((ch === '\n' || ch === '\r') && !quoted) {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); if (row.some((v) => v.trim())) rows.push(row);
      row = []; cell = '';
    } else cell += ch;
  }
  if (quoted) throw new Error('Unclosed CSV quote.');
  row.push(cell); if (row.some((v) => v.trim())) rows.push(row);
  return rows;
}

// A fresh, in-memory copy is created for each preview.
export function createDemoApi({ scanPhoto = async (payload, onProgress) => (await import('./demoVision.js')).scanDemoPhoto(payload, onProgress) } = {}) {
  const data = structuredClone(fixture);
  data.attachments = [];
  data.requestReviews = [];
  const comments = {};
  const id = (prefix) => prefix + '-' + crypto.randomUUID();
  const now = () => new Date().toISOString();
  const copy = (value) => structuredClone(value);
  const read = (key) => async () => copy(data[key]);
  const exportCsv = (key) => {
    const rows = data[key];
    const fields = [...new Set(rows.flatMap((row) => Object.keys(row)))].filter((field) =>
      rows.some((row) => ['string', 'number', 'boolean'].includes(typeof row[field])));
    const cell = (value) => '"' + String(value ?? '').replaceAll('"', '""') + '"';
    const csv = [fields.map(cell).join(','), ...rows.map((row) => fields.map((field) =>
      cell(typeof row[field] === 'object' ? JSON.stringify(row[field]) : row[field])).join(','))].join('\n');
    return 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv);
  };
  const add = (key, prefix, payload) => {
    const item = { ...payload, id: id(prefix), created_at: now(), updated_at: now() };
    data[key].unshift(item);
    return copy(item);
  };
  const update = (key, target, payload) => {
    const item = data[key].find((row) => row.id === target);
    if (!item) throw new Error('Sample record not found.');
    Object.assign(item, payload, { updated_at: now() });
    return copy(item);
  };
  const parse = (text, specs = {}) => {
    const mpn = text.match(/\b(?:\d{4}[-A-Z0-9]*|[A-Z]{2,}[-\d][A-Z\d-]+)\b/i)?.[0] || '';
    const values = { ...(mpn ? { mpn } : {}), ...specs };
    return {
      engine: 'demo_simulation', model_version: 'sample-preview',
      fields: Object.fromEntries(Object.entries(values).filter(([, v]) => v != null && v !== '').map(([k, v]) =>
        [k, { value: v, source: 'demo_sample', confidence: 0.8 }])),
      missing_critical_fields: [],
    };
  };
  const api = {
    getRequestReviews: read('requestReviews'),
    saveRequestReview: async (requestId, supplierId, payload) => {
      const req = data.requests.find((r) => r.id === requestId);
      const supplier = data.organisations.find((o) => o.id === supplierId);
      if (!req || !supplier) throw new Error('Request or supplier not found.');
      const row = { request_id: requestId, supplier_org_id: supplierId, request_title: req.title,
        buyer_name: req.buyer_name, supplier_name: supplier.legal_name, ...payload, updated_at: now() };
      const index = data.requestReviews.findIndex((r) => r.request_id === requestId && r.supplier_org_id === supplierId);
      if (index < 0) data.requestReviews.unshift(row);
      else data.requestReviews[index] = row;
      return copy(row);
    },
    getInventory: read('inventory'), getRequests: read('requests'), getOffers: read('offers'),
    getTasks: read('tasks'), getOrganisations: read('organisations'), getAudit: read('audit'),
    getMetrics: read('metrics'), getShipments: read('shipments'), getNotifications: read('notifications'),
    getRecurringTasks: read('recurring'), getTaskWorkload: read('workload'),
    getBilling: read('billing'), getForecast: read('forecast'), getAILogs: async () => [],
    getAttachments: read('attachments'),
    getIntegrations: async () => ({
      gemini: { status: 'demo', provider: 'simulation', env_keys: [] },
      inventory: { status: 'demo', provider: 'bundled sample data', env_keys: [] },
    }),
    createSupplier: async (p) => add('organisations', 'demo-org', { verification_status: 'pending', ...p }),
    saveAICorrection: async () => ({ saved: true, simulated: true }),
    confirmAllStale: async (days = 14) => {
      const stale = data.inventory.filter((row) => row.age_days > days);
      stale.forEach((row) => Object.assign(row, { age_days: 0, freshness_status: 'fresh', confirmed_at: now() }));
      return { confirmed_count: stale.length };
    },
    inventoryExportUrl: () => exportCsv('inventory'), auditExportUrl: () => exportCsv('audit'),
    requestsExportUrl: () => exportCsv('requests'), offersExportUrl: () => exportCsv('offers'),
    parseText: async (text, specs) => parse(text, specs),
    ocrExtract: async (text) => ({
      draft_count: 1, drafts: [{ row: 1, raw_line: text, mpn: '6205-2RS', canonical_name: 'Sample bearing',
        manufacturer: 'SKF', category: 'Bearings', quantity: 4, unit_price: 320, condition: 'new_oem',
        confidence: 0.9, needs_human_review: true }], warnings: ['Simulated preview result.'],
    }),
    visionScan: (payload, onProgress) => scanPhoto(payload, onProgress),
    imageDiscover: async () => ({
      detected_category: 'Bearings', confidence: 0.9, engine: 'demo_simulation',
      candidates: data.inventory.filter((p) => p.category === 'Bearings').slice(0, 3).map((p) => ({
        listing_id: p.id, canonical_name: p.canonical_name, mpn: p.mpn, supplier_name: p.supplier_name,
        visual_similarity_score: 0.9,
      })),
    }),
    aiInsight: async (kind) => ({ summary: 'Synthetic ' + kind + ' preview. Review the recorded values shown above.', model: 'demo simulation' }),
    runMatch: async (requestId) => {
      if (!data.matches[requestId]) {
        const request = data.requests.find((r) => r.id === requestId);
        const source = data.requests.find((r) => r.id !== requestId && r.mpn === request?.mpn);
        data.matches[requestId] = copy(data.matches[source?.id] || {
          ranked: [], excluded_or_review: [], total_evaluated: data.inventory.length, eligible_count: 0, excluded_count: 0,
        });
      }
      return copy(data.matches[requestId]);
    },
    getMatches: async (requestId) => copy(data.matches[requestId] || { ranked: [], excluded_or_review: [] }),
    getRequestDetail: async (requestId) => copy(data.requests.find((r) => r.id === requestId)),
    createRequest: async (p) => add('requests', 'demo-req', { status: 'open', specs: {}, offer_count: 0, match_count: 0, ...p }),
    updateRequestStatus: async (target, status) => update('requests', target, { status }),
    createInventory: async (p) => add('inventory', 'demo-listing', {
      supplier_org_id: 'org-sup-1', supplier_name: 'Sample Supplier', cluster: 'Sample Cluster',
      currency: 'INR', attributes: {}, status: 'active', freshness_status: 'fresh', age_days: 0, ...p,
    }),
    updateInventory: async (target, p) => update('inventory', target, p),
    confirmInventory: async (target) => update('inventory', target, { confirmed_at: now(), age_days: 0, freshness_status: 'fresh' }),
    importInventoryCSV: async (text) => {
      const [headers = [], ...rows] = parseCsv(text);
      let imported_count = 0, error_count = 0;
      for (const row of rows) {
        const item = Object.fromEntries(headers.map((key, i) => [key.trim(), (row[i] || '').trim()]));
        if (!item.mpn || !item.canonical_name || !Number.isFinite(Number(item.quantity)) || Number(item.quantity) < 0) {
          error_count++; continue;
        }
        await api.createInventory({ ...item, quantity: Number(item.quantity), unit_price: Number(item.unit_price) || 0 });
        imported_count++;
      }
      return { imported_count, error_count };
    },
    createOffer: async (requestId, p) => {
      const listing = data.inventory.find((l) => l.id === p.listing_id);
      const req = data.requests.find((r) => r.id === requestId);
      if (!listing || !req) throw new Error('Request or listing not found.');
      const supplier = data.organisations.find((o) => o.id === listing.supplier_org_id);
      req.offer_count = (req.offer_count || 0) + 1;
      if (['open', 'matched'].includes(req.status)) req.status = 'enquired';
      return add('offers', 'demo-offer', { request_id: requestId, supplier_org_id: listing.supplier_org_id,
        supplier_name: supplier?.legal_name, request_title: req.title, buyer_name: req.buyer_name,
        buyer_org_id: req.buyer_org_id, canonical_name: listing.canonical_name, mpn: listing.mpn,
        currency: 'INR', status: 'quoted', ...p });
    },
    updateOffer: async (target, p) => update('offers', target, p),
    createShipment: async (offerId, p) => add('shipments', 'demo-shipment', { offer_id: offerId, status: 'label_created', ...p }),
    updateShipment: async (target, p) => update('shipments', target, p),
    createTask: async (p) => add('tasks', 'demo-task', { status: 'todo', checklist: [], tags: [], ...p }),
    updateTask: async (target, p) => update('tasks', target, p),
    deleteTask: async (target) => { data.tasks = data.tasks.filter((t) => t.id !== target); return { ok: true }; },
    bulkUpdateTasks: async ({ task_ids = [], ...p }) => { task_ids.forEach((target) => update('tasks', target, p)); return { updated: task_ids.length }; },
    getTasksPaged: async () => ({ items: copy(data.tasks), total: data.tasks.length }),
    escalateTasks: async () => ({ escalated_count: 0 }),
    createRecurringTask: async (p) => add('recurring', 'demo-recurring', p),
    triggerRecurringTask: async (target) => {
      const template = data.recurring.find((row) => row.id === target);
      if (!template) throw new Error('Sample template not found.');
      const task = add('tasks', 'demo-task', { ...template, status: 'todo', checklist: [], tags: [] });
      return { created_task_id: task.id };
    },
    getTaskComments: async (target) => copy(comments[target] || []),
    addTaskComment: async (target, p) => { const row = { ...p, id: id('demo-comment'), created_at: now() }; (comments[target] ||= []).push(row); return copy(row); },
    verifyOrganisation: async (target, verification_status) => update('organisations', target, { verification_status }),
    markNotificationRead: async (target) => update('notifications', target, { is_read: true }),
    testWebhook: async () => {
      add('notifications', 'demo-notification', { title: 'Sample webhook test', body: 'Simulated delivery only.', severity: 'info', is_read: false, target_role: 'admin' });
      return { simulated: true };
    },
    uploadAttachment: async (file, entity_type, entity_id, category) =>
      add('attachments', 'demo-attachment', { original_filename: file.name, entity_type, entity_id, category, size_bytes: file.size }),
    upgradePlan: async (orgId, tier) => {
      const subscription = data.billing.subscriptions.find((s) => s.org_id === orgId);
      const plan = data.billing.plans[tier];
      if (!subscription || !plan) throw new Error('Sample plan not found.');
      Object.assign(subscription, { plan_tier: tier, monthly_price_inr: plan.price_inr, listing_limit: plan.listing_limit, ai_quota_monthly: plan.ai_quota_monthly });
      return { simulated: true };
    },
    runTests: async () => {
      const checks = [
        ['Inventory records', data.inventory.length > 0], ['Requests', data.requests.length > 0],
        ['Offers', data.offers.length > 0], ['Tasks', data.tasks.length > 0],
        ['Organisations', data.organisations.length > 0], ['Match results', Object.keys(data.matches).length > 0],
        ['Notifications', data.notifications.length > 0], ['Recurring templates', data.recurring.length > 0],
      ];
      const tests = checks.map(([name, passed], index) => ({
        id: 'demo-' + index, name: 'Demo · ' + name, passed, detail: 'Checks bundled preview records only.',
      }));
      const passed = tests.filter((t) => t.passed).length;
      return { passed, total: tests.length, score_pct: 100 * passed / tests.length, tests };
    },
    tasksExportUrl: () => 'data:text/csv;charset=utf-8,' + encodeURIComponent(
      ['Title,Status,Priority', ...data.tasks.map((t) => [t.title, t.status, t.priority].map((v) => '"' + String(v || '').replaceAll('"', '""') + '"').join(','))].join('\n')
    ),
  };
  return api;
}

export function createMemoryStorage(seed = {}) {
  const values = new Map(Object.entries(seed).map(([key, value]) => [key, JSON.stringify(value)]));
  return {
    getItem: (key) => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
}

export function createDemoStorage() {
  const date = new Date().toISOString().slice(0, 10);
  return createMemoryStorage({
    'partbridge_studio_v1_equipment': [{ id: 'demo-machine-1', name: 'Sample Conveyor 2', line: 'Line 2', partId: 'lst-01' }],
    'partbridge_studio_v1_maintenance-history': [{ id: 'demo-service-1', equipmentId: 'demo-machine-1', date, notes: 'Sample inspection', quantity: 1, partId: 'lst-01' }],
    'partbridge_studio_v1_service-plans': [{ id: 'demo-plan-1', equipmentId: 'demo-machine-1', name: 'Sample Conveyor 2', last: date, days: 30 }],
    'partbridge_studio_v1_bom-lines': [{ partId: 'lst-01', qty: 2 }],
    'partbridge_studio_v1_reorder-limits': [{ partId: 'lst-01', min: 15, target: 25 }],
    'partbridge_studio_v1_downtime': [{ id: 'demo-stop-1', equipmentId: 'demo-machine-1', date, minutes: 30, reason: 'Sample inspection' }],
  });
}

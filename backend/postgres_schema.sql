-- PartBridge.io Canonical Production PostgreSQL Schema
-- Preserves all existing PartBridge tables and adds enterprise MRO domains:
--   Organization, Identity/RBAC, Industrial Catalog, Supplier Intelligence,
--   Procurement (PO/GRN/Invoice), Inventory & Stock Movements, Maintenance/Assets,
--   ERP Integrations, Audit, Outbox, Background Jobs, and Row-Level Security (RLS).

CREATE EXTENSION IF NOT EXISTS pg_trgm;
-- CREATE EXTENSION IF NOT EXISTS vector; -- Enable when pgvector is installed

-- 1. ORGANIZATION
CREATE TABLE IF NOT EXISTS organisations (
    id TEXT PRIMARY KEY,
    legal_name TEXT NOT NULL,
    type TEXT NOT NULL,
    verification_status TEXT NOT NULL DEFAULT 'pending',
    address TEXT NOT NULL,
    cluster TEXT NOT NULL,
    lat DOUBLE PRECISION NOT NULL,
    lon DOUBLE PRECISION NOT NULL,
    response_reliability DOUBLE PRECISION NOT NULL DEFAULT 0.80,
    median_response_mins INTEGER NOT NULL DEFAULT 35,
    gst_code TEXT,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS organization_settings (
    org_id TEXT PRIMARY KEY REFERENCES organisations(id),
    currency TEXT NOT NULL DEFAULT 'INR',
    default_uom TEXT NOT NULL DEFAULT 'pcs',
    allow_negative_stock BOOLEAN NOT NULL DEFAULT FALSE,
    po_approval_threshold NUMERIC(14,2) NOT NULL DEFAULT 50000.00,
    settings_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS organization_sites (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL REFERENCES organisations(id),
    site_code TEXT NOT NULL,
    name TEXT NOT NULL,
    cluster TEXT NOT NULL,
    address TEXT NOT NULL DEFAULT '',
    lat DOUBLE PRECISION,
    lon DOUBLE PRECISION,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (org_id, site_code)
);

-- 2. IDENTITY & RBAC
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL REFERENCES organisations(id),
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL,
    mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS roles (
    id TEXT PRIMARY KEY,
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS permissions (
    id TEXT PRIMARY KEY,
    code TEXT UNIQUE NOT NULL,
    description TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS role_permissions (
    role_id TEXT NOT NULL REFERENCES roles(id),
    permission_id TEXT NOT NULL REFERENCES permissions(id),
    PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS memberships (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL REFERENCES organisations(id),
    user_id TEXT NOT NULL REFERENCES users(id),
    role_code TEXT NOT NULL,
    site_id TEXT REFERENCES organization_sites(id),
    status TEXT NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (org_id, user_id)
);

CREATE TABLE IF NOT EXISTS auth_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id),
    org_id TEXT,
    role TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    user_agent TEXT,
    created_at BIGINT NOT NULL,
    expires_at BIGINT NOT NULL,
    revoked_at BIGINT,
    rotated_from TEXT
);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions (user_id, revoked_at);

-- 3. INDUSTRIAL CATALOG
CREATE TABLE IF NOT EXISTS manufacturers (
    id TEXT PRIMARY KEY,
    name TEXT UNIQUE NOT NULL,
    normalized_name TEXT UNIQUE NOT NULL,
    website TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS part_categories (
    id TEXT PRIMARY KEY,
    parent_id TEXT REFERENCES part_categories(id),
    name TEXT UNIQUE NOT NULL,
    default_ved TEXT NOT NULL DEFAULT 'essential'
);

CREATE TABLE IF NOT EXISTS parts (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL,
    canonical_name TEXT NOT NULL,
    manufacturer TEXT NOT NULL,
    mpn TEXT NOT NULL,
    normalized_mpn TEXT,
    uom TEXT NOT NULL DEFAULT 'pcs',
    description TEXT NOT NULL DEFAULT '',
    machine_compatibility TEXT NOT NULL DEFAULT '',
    aliases_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    provenance TEXT NOT NULL DEFAULT 'manual',
    search_tsv TSVECTOR GENERATED ALWAYS AS (
        to_tsvector('english', coalesce(mpn,'') || ' ' || coalesce(canonical_name,'') || ' ' || coalesce(manufacturer,'') || ' ' || coalesce(category,'') || ' ' || coalesce(description,''))
    ) STORED,
    -- embedding vector(768), -- Optional pgvector embedding column
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_parts_mpn_trgm ON parts USING gin (mpn gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_parts_name_trgm ON parts USING gin (canonical_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_parts_tsv ON parts USING gin (search_tsv);
CREATE INDEX IF NOT EXISTS idx_parts_category ON parts (category);
-- CREATE INDEX IF NOT EXISTS idx_parts_embedding_hnsw ON parts USING hnsw (embedding vector_cosine_ops);

CREATE TABLE IF NOT EXISTS part_aliases (
    id TEXT PRIMARY KEY,
    part_id TEXT NOT NULL REFERENCES parts(id),
    alias TEXT NOT NULL,
    normalized_alias TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'manual',
    UNIQUE (part_id, normalized_alias)
);
CREATE INDEX IF NOT EXISTS idx_part_aliases_norm ON part_aliases (normalized_alias);

CREATE TABLE IF NOT EXISTS part_cross_references (
    id TEXT PRIMARY KEY,
    part_id TEXT NOT NULL REFERENCES parts(id),
    equivalent_part_id TEXT NOT NULL REFERENCES parts(id),
    relation_type TEXT NOT NULL DEFAULT 'equivalent',
    confidence NUMERIC(5,4) NOT NULL DEFAULT 0.8000,
    verified_by TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (part_id <> equivalent_part_id)
);

-- 4. WAREHOUSES, INVENTORY & STOCK MOVEMENTS
CREATE TABLE IF NOT EXISTS warehouses (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL REFERENCES organisations(id),
    site_id TEXT REFERENCES organization_sites(id),
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    UNIQUE (org_id, code)
);

CREATE TABLE IF NOT EXISTS inventory_listings (
    id TEXT PRIMARY KEY,
    supplier_org_id TEXT NOT NULL REFERENCES organisations(id),
    part_id TEXT NOT NULL REFERENCES parts(id),
    warehouse_id TEXT REFERENCES warehouses(id),
    quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    uom TEXT NOT NULL DEFAULT 'pcs',
    unit_price NUMERIC(14,2),
    currency TEXT NOT NULL DEFAULT 'INR',
    condition TEXT NOT NULL DEFAULT 'new_oem',
    status TEXT NOT NULL DEFAULT 'active',
    bin_location TEXT,
    warranty_months INTEGER DEFAULT 0,
    is_private BOOLEAN NOT NULL DEFAULT FALSE,
    version INTEGER NOT NULL DEFAULT 1, -- Optimistic concurrency token
    confirmed_at TIMESTAMPTZ,
    deleted_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    notes TEXT
);
CREATE INDEX IF NOT EXISTS idx_listings_org_status ON inventory_listings (supplier_org_id, status);
CREATE INDEX IF NOT EXISTS idx_listings_part ON inventory_listings (part_id);

CREATE TABLE IF NOT EXISTS stock_movements (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL REFERENCES organisations(id),
    listing_id TEXT NOT NULL REFERENCES inventory_listings(id),
    part_id TEXT NOT NULL REFERENCES parts(id),
    movement_type TEXT NOT NULL CHECK (movement_type IN ('receipt','issue','adjustment','reservation','release','transfer_in','transfer_out','return')),
    qty_delta INTEGER NOT NULL,
    qty_before INTEGER NOT NULL,
    qty_after INTEGER NOT NULL CHECK (qty_after >= 0),
    unit_cost NUMERIC(14,2),
    reference_type TEXT,
    reference_id TEXT,
    idempotency_key TEXT UNIQUE,
    actor_id TEXT NOT NULL DEFAULT 'system',
    reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_stock_movements_listing ON stock_movements (listing_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_movements_part ON stock_movements (part_id, created_at DESC);

CREATE TABLE IF NOT EXISTS reorder_policies (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL REFERENCES organisations(id),
    part_id TEXT NOT NULL REFERENCES parts(id),
    criticality TEXT NOT NULL DEFAULT 'essential' CHECK (criticality IN ('vital','essential','desirable')),
    lead_time_days NUMERIC(6,2) NOT NULL DEFAULT 5.00,
    safety_stock INTEGER NOT NULL DEFAULT 0 CHECK (safety_stock >= 0),
    reorder_point INTEGER NOT NULL DEFAULT 0 CHECK (reorder_point >= 0),
    eoq INTEGER NOT NULL DEFAULT 1 CHECK (eoq >= 1),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (org_id, part_id)
);

CREATE TABLE IF NOT EXISTS inventory_forecasts (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL REFERENCES organisations(id),
    part_id TEXT NOT NULL REFERENCES parts(id),
    model_name TEXT NOT NULL CHECK (model_name IN ('croston','sba','tsb','ets')),
    model_version TEXT NOT NULL,
    forecast_per_period NUMERIC(14,4) NOT NULL,
    mae NUMERIC(14,4),
    generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. PROCUREMENT: REQUESTS, OFFERS, PO, GRN, INVOICES
CREATE TABLE IF NOT EXISTS requests (
    id TEXT PRIMARY KEY,
    buyer_org_id TEXT NOT NULL REFERENCES organisations(id),
    created_by TEXT,
    part_id TEXT REFERENCES parts(id),
    title TEXT NOT NULL,
    category TEXT,
    mpn TEXT,
    manufacturer TEXT,
    free_text TEXT,
    specs_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    uom TEXT NOT NULL DEFAULT 'pcs',
    urgency TEXT NOT NULL DEFAULT 'medium',
    delivery_cluster TEXT,
    status TEXT NOT NULL DEFAULT 'open',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_requests_org_status ON requests (buyer_org_id, status);
CREATE INDEX IF NOT EXISTS idx_requests_mpn_trgm ON requests USING gin (mpn gin_trgm_ops);

CREATE TABLE IF NOT EXISTS offers (
    id TEXT PRIMARY KEY,
    request_id TEXT NOT NULL REFERENCES requests(id),
    listing_id TEXT REFERENCES inventory_listings(id),
    supplier_org_id TEXT NOT NULL REFERENCES organisations(id),
    quantity_offered INTEGER NOT NULL CHECK (quantity_offered > 0),
    price_optional NUMERIC(14,2),
    currency TEXT NOT NULL DEFAULT 'INR',
    lead_time_hours INTEGER,
    message TEXT,
    status TEXT NOT NULL DEFAULT 'submitted',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_offers_req ON offers (request_id);
CREATE INDEX IF NOT EXISTS idx_offers_supplier ON offers (supplier_org_id);

CREATE TABLE IF NOT EXISTS purchase_orders (
    id TEXT PRIMARY KEY,
    po_number TEXT NOT NULL,
    buyer_org_id TEXT NOT NULL REFERENCES organisations(id),
    supplier_org_id TEXT NOT NULL REFERENCES organisations(id),
    request_id TEXT REFERENCES requests(id),
    offer_id TEXT REFERENCES offers(id),
    currency TEXT NOT NULL DEFAULT 'INR',
    total_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00 CHECK (total_amount >= 0),
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','pending_approval','approved','issued','partially_received','received','cancelled')),
    idempotency_key TEXT UNIQUE,
    approved_by TEXT,
    approved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (buyer_org_id, po_number)
);

CREATE TABLE IF NOT EXISTS purchase_order_items (
    id TEXT PRIMARY KEY,
    po_id TEXT NOT NULL REFERENCES purchase_orders(id),
    part_id TEXT REFERENCES parts(id),
    mpn TEXT,
    description TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    uom TEXT NOT NULL DEFAULT 'pcs',
    unit_price NUMERIC(14,2) NOT NULL CHECK (unit_price >= 0),
    line_total NUMERIC(14,2) NOT NULL CHECK (line_total >= 0)
);

CREATE TABLE IF NOT EXISTS goods_receipts (
    id TEXT PRIMARY KEY,
    grn_number TEXT NOT NULL,
    po_id TEXT NOT NULL REFERENCES purchase_orders(id),
    buyer_org_id TEXT NOT NULL REFERENCES organisations(id),
    received_by TEXT NOT NULL,
    notes TEXT,
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (buyer_org_id, grn_number)
);

CREATE TABLE IF NOT EXISTS invoices (
    id TEXT PRIMARY KEY,
    invoice_number TEXT NOT NULL,
    po_id TEXT NOT NULL REFERENCES purchase_orders(id),
    supplier_org_id TEXT NOT NULL REFERENCES organisations(id),
    amount NUMERIC(14,2) NOT NULL CHECK (amount >= 0),
    currency TEXT NOT NULL DEFAULT 'INR',
    match_status TEXT NOT NULL DEFAULT 'unmatched' CHECK (match_status IN ('unmatched','matched','discrepancy','approved')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (supplier_org_id, invoice_number)
);

-- 6. MAINTENANCE & ASSETS
CREATE TABLE IF NOT EXISTS assets (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL REFERENCES organisations(id),
    site_id TEXT REFERENCES organization_sites(id),
    asset_code TEXT NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'general',
    criticality TEXT NOT NULL DEFAULT 'essential' CHECK (criticality IN ('vital','essential','desirable')),
    manufacturer TEXT,
    model TEXT,
    serial_number TEXT,
    status TEXT NOT NULL DEFAULT 'operational',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (org_id, asset_code)
);

CREATE TABLE IF NOT EXISTS maintenance_work_orders (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL REFERENCES organisations(id),
    asset_id TEXT REFERENCES assets(id),
    title TEXT NOT NULL,
    priority TEXT NOT NULL DEFAULT 'medium',
    status TEXT NOT NULL DEFAULT 'open',
    linked_request_id TEXT REFERENCES requests(id),
    assigned_to TEXT,
    due_date DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. ENTERPRISE GOVERNANCE, INTEGRATIONS & OUTBOX
CREATE TABLE IF NOT EXISTS erp_connections (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL REFERENCES organisations(id),
    provider TEXT NOT NULL CHECK (provider IN ('sap_odata','tally_prime','zoho_books','netsuite','custom_rest')),
    status TEXT NOT NULL DEFAULT 'disabled',
    config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    last_sync_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (org_id, provider)
);

CREATE TABLE IF NOT EXISTS integration_events (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL REFERENCES organisations(id),
    provider TEXT NOT NULL,
    event_type TEXT NOT NULL,
    external_event_id TEXT NOT NULL,
    payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    status TEXT NOT NULL DEFAULT 'received',
    processed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (provider, external_event_id)
);

CREATE TABLE IF NOT EXISTS audit_events (
    id BIGSERIAL PRIMARY KEY,
    actor_id TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    action TEXT NOT NULL,
    details_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_events (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_ts ON audit_events (timestamp DESC);

CREATE TABLE IF NOT EXISTS outbox_events (
    id TEXT PRIMARY KEY,
    event_type TEXT NOT NULL,
    aggregate_type TEXT NOT NULL,
    aggregate_id TEXT NOT NULL,
    idempotency_key TEXT NOT NULL UNIQUE,
    payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    status TEXT NOT NULL DEFAULT 'pending',
    attempts INTEGER NOT NULL DEFAULT 0,
    max_attempts INTEGER NOT NULL DEFAULT 5,
    last_error TEXT,
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    processed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_outbox_pending ON outbox_events (status, next_attempt_at);

CREATE TABLE IF NOT EXISTS background_jobs (
    id TEXT PRIMARY KEY,
    job_type TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'queued',
    payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    attempts INTEGER NOT NULL DEFAULT 0,
    last_error TEXT,
    scheduled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    finished_at TIMESTAMPTZ
);

-- 8. ROW-LEVEL SECURITY (RLS)
-- Per-request transaction setup: SELECT set_config('app.current_org_id', '<org_id>', true);
ALTER TABLE requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE requests FORCE ROW LEVEL SECURITY;
ALTER TABLE inventory_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_listings FORCE ROW LEVEL SECURITY;
ALTER TABLE offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE offers FORCE ROW LEVEL SECURITY;
ALTER TABLE stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_movements FORCE ROW LEVEL SECURITY;
ALTER TABLE purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_orders FORCE ROW LEVEL SECURITY;
ALTER TABLE assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE assets FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS requests_tenant_isolation ON requests;
CREATE POLICY requests_tenant_isolation ON requests
    USING (current_setting('app.current_org_id', true) IS NULL OR buyer_org_id = current_setting('app.current_org_id', true));

DROP POLICY IF EXISTS inventory_tenant_isolation ON inventory_listings;
CREATE POLICY inventory_tenant_isolation ON inventory_listings
    USING (is_private = FALSE OR current_setting('app.current_org_id', true) IS NULL OR supplier_org_id = current_setting('app.current_org_id', true));

DROP POLICY IF EXISTS offers_tenant_isolation ON offers;
CREATE POLICY offers_tenant_isolation ON offers
    USING (current_setting('app.current_org_id', true) IS NULL OR supplier_org_id = current_setting('app.current_org_id', true));

DROP POLICY IF EXISTS stock_movements_tenant_isolation ON stock_movements;
CREATE POLICY stock_movements_tenant_isolation ON stock_movements
    USING (current_setting('app.current_org_id', true) IS NULL OR org_id = current_setting('app.current_org_id', true));

DROP POLICY IF EXISTS purchase_orders_tenant_isolation ON purchase_orders;
CREATE POLICY purchase_orders_tenant_isolation ON purchase_orders
    USING (current_setting('app.current_org_id', true) IS NULL OR buyer_org_id = current_setting('app.current_org_id', true) OR supplier_org_id = current_setting('app.current_org_id', true));

DROP POLICY IF EXISTS assets_tenant_isolation ON assets;
CREATE POLICY assets_tenant_isolation ON assets
    USING (current_setting('app.current_org_id', true) IS NULL OR org_id = current_setting('app.current_org_id', true));

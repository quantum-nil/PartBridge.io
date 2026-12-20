-- PartBridge.io Production PostgreSQL Schema
-- Includes: pg_trgm GIN indexes, tsvector FTS, optional pgvector HNSW,
-- Row-Level Security (RLS) keyed on app.current_org_id, auth_sessions & transactional outbox.

CREATE EXTENSION IF NOT EXISTS pg_trgm;
-- CREATE EXTENSION IF NOT EXISTS vector; -- Enable when pgvector is installed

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
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL REFERENCES organisations(id),
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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

CREATE TABLE IF NOT EXISTS parts (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL,
    canonical_name TEXT NOT NULL,
    manufacturer TEXT NOT NULL,
    mpn TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    machine_compatibility TEXT NOT NULL DEFAULT '',
    aliases_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    search_tsv TSVECTOR GENERATED ALWAYS AS (
        to_tsvector('english', coalesce(mpn,'') || ' ' || coalesce(canonical_name,'') || ' ' || coalesce(manufacturer,'') || ' ' || coalesce(category,'') || ' ' || coalesce(description,''))
    ) STORED,
    -- embedding vector(768), -- Optional pgvector embedding column
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_parts_mpn_trgm ON parts USING gin (mpn gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_parts_name_trgm ON parts USING gin (canonical_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_parts_tsv ON parts USING gin (search_tsv);
-- CREATE INDEX IF NOT EXISTS idx_parts_embedding_hnsw ON parts USING hnsw (embedding vector_cosine_ops);

CREATE TABLE IF NOT EXISTS inventory_listings (
    id TEXT PRIMARY KEY,
    supplier_org_id TEXT NOT NULL REFERENCES organisations(id),
    part_id TEXT NOT NULL REFERENCES parts(id),
    quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    unit_price DOUBLE PRECISION,
    currency TEXT NOT NULL DEFAULT 'INR',
    condition TEXT NOT NULL DEFAULT 'new_oem',
    status TEXT NOT NULL DEFAULT 'active',
    bin_location TEXT,
    warranty_months INTEGER DEFAULT 0,
    is_private BOOLEAN NOT NULL DEFAULT FALSE,
    confirmed_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    notes TEXT
);
CREATE INDEX IF NOT EXISTS idx_listings_org_status ON inventory_listings (supplier_org_id, status);
CREATE INDEX IF NOT EXISTS idx_listings_part ON inventory_listings (part_id);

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
    price_optional DOUBLE PRECISION,
    currency TEXT NOT NULL DEFAULT 'INR',
    lead_time_hours INTEGER,
    message TEXT,
    status TEXT NOT NULL DEFAULT 'submitted',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_offers_req ON offers (request_id);
CREATE INDEX IF NOT EXISTS idx_offers_supplier ON offers (supplier_org_id);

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

-- Row-Level Security (RLS) for multi-tenant isolation
-- Set per-request inside transaction: SELECT set_config('app.current_org_id', '<org_id>', true);
ALTER TABLE requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE offers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS requests_tenant_isolation ON requests;
CREATE POLICY requests_tenant_isolation ON requests
    USING (current_setting('app.current_org_id', true) IS NULL OR buyer_org_id = current_setting('app.current_org_id', true));

DROP POLICY IF EXISTS inventory_tenant_isolation ON inventory_listings;
CREATE POLICY inventory_tenant_isolation ON inventory_listings
    USING (is_private = FALSE OR current_setting('app.current_org_id', true) IS NULL OR supplier_org_id = current_setting('app.current_org_id', true));

DROP POLICY IF EXISTS offers_tenant_isolation ON offers;
CREATE POLICY offers_tenant_isolation ON offers
    USING (current_setting('app.current_org_id', true) IS NULL OR supplier_org_id = current_setting('app.current_org_id', true));

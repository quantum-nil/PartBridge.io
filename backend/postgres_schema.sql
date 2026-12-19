-- PartBridge.io Production PostgreSQL Schema Reference (with pg_trgm & optional pgvector)
CREATE EXTENSION IF NOT EXISTS pg_trgm;
-- CREATE EXTENSION IF NOT EXISTS vector; -- Uncomment when enabling semantic embedding column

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

CREATE TABLE IF NOT EXISTS parts (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL,
    canonical_name TEXT NOT NULL,
    manufacturer TEXT NOT NULL,
    mpn TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    aliases_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    -- embedding vector(768), -- Optional pgvector embedding column
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_parts_mpn_trgm ON parts USING gin (mpn gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_parts_name_trgm ON parts USING gin (canonical_name gin_trgm_ops);

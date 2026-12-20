# PartBridge.io — Algorithm Registry

Every implemented algorithm, its mathematical basis, inputs, outputs, parameters, and limitations.

## 1. Hybrid Spare-Parts Retrieval (`backend/hybrid_search.py`)

### 1.1 Okapi BM25
- **Purpose:** Lexical relevance ranking across part names, MPNs, manufacturers, aliases, descriptions, requests, tasks, offers, and shipments.
- **Formula:**
  $$\text{BM25}(D, Q) = \sum_{t \in Q} \text{IDF}(t) \cdot \frac{f(t, D) \cdot (k_1 + 1)}{f(t, D) + k_1 \cdot \left(1 - b + b \cdot \frac{|D|}{\text{avgdl}}\right)}$$
  where $\text{IDF}(t) = \ln\left(\frac{N - n(t) + 0.5}{n(t) + 0.5} + 1\right)$.
- **Defaults:** $k_1 = 1.5$, $b = 0.75$.
- **Limitations:** Exact normalized token matching; complemented by trigram & prefix scorers for partial words and typos.

### 1.2 Character 3-Gram (Trigram) Jaccard Similarity
- **Purpose:** Prefix, partial-MPN (`620`, `dee`), and typo tolerance (`bering` → `bearing`) mirroring PostgreSQL `pg_trgm`.
- **Formula:**
  $$J(A, B) = \frac{|G_3(A) \cap G_3(B)|}{|G_3(A) \cup G_3(B)|}$$
  where $G_3(s)$ is the set of padded character 3-grams of normalized lowercase text `s`.
- **Limitations:** In-memory scan for local SQLite; production PostgreSQL uses GIN `gin_trgm_ops` indexes (`backend/postgres_schema.sql`).

### 1.3 Reciprocal Rank Fusion (RRF)
- **Purpose:** Rank-invariant fusion of multiple heterogeneous retrieval channels (exact/prefix MPN, BM25, trigram similarity, optional Gemini semantic expansion).
- **Formula:**
  $$\text{RRF}(d) = \sum_{c \in C} \frac{w_c}{k + \text{rank}_c(d)}$$
- **Defaults:** $k = 60$.
- **Outputs:** Combined `rrf_score`, per-channel rank breakdown, `match_reason`, and measured `latency_ms`.

## 2. Intermittent-Demand Forecasting & Inventory Optimization (`backend/forecasting.py`)

### 2.1 Croston's Method
- **Purpose:** Forecast lumpy / intermittent spare-parts demand (many zero-demand periods).
- **Equations:** On non-zero demand period $t$ with size $z_t$ and inter-arrival gap $p_t$:
  $$\hat{z}_t = \alpha z_t + (1 - \alpha)\hat{z}_{t-1}, \quad \hat{p}_t = \alpha p_t + (1 - \alpha)\hat{p}_{t-1}, \quad \hat{d}_t = \frac{\hat{z}_t}{\hat{p}_t}$$
- **Defaults:** $\alpha = 0.1$.

### 2.2 Syntetos-Boylan Approximation (SBA)
- **Purpose:** Bias-corrected variant of Croston's estimator.
- **Formula:**
  $$\hat{d}_t^{\text{SBA}} = \left(1 - \frac{\alpha}{2}\right) \frac{\hat{z}_t}{\hat{p}_t}$$

### 2.3 Teunter-Syntetos-Babai (TSB)
- **Purpose:** Obsolescence-aware forecasting that updates demand probability $P_t$ every period (including zero-demand periods).
- **Equations:**
  $$P_t = \beta I_t + (1 - \beta) P_{t-1}, \quad \hat{d}_t^{\text{TSB}} = P_t \cdot \hat{z}_t$$
- **Defaults:** $\alpha = 0.15, \beta = 0.15$.

### 2.4 Criticality-Based Safety Stock, ROP & EOQ
- **Safety Stock:** $SS = Z \cdot \sigma_d \cdot \sqrt{L}$ (where $Z$ maps from VED criticality: Vital `2.33` / 99%, Essential `1.65` / 95%, Desirable `1.28` / 90%).
- **Reorder Point:** $ROP = \hat{d}_{\text{day}} \cdot L + SS$.
- **Economic Order Quantity:** $EOQ = \sqrt{\frac{2 \cdot D_{\text{annual}} \cdot S}{H}}$ (minimum 1 unit).

### 2.5 Multi-Criteria Supplier Offer Optimizer
- **Purpose:** Rank and allocate quantities across candidate offers respecting full-quantity constraints, unit cost, lead time, supplier reliability, and verification status.
- **Method:** Min-max normalized weighted utility score + greedy constrained allocation (deterministic, zero external solver dependency; compatible with future OR-Tools MILP backend).

## 3. Existing Matching & Safety Algorithms (`backend/matching.py`, `backend/ai_services.py`)
- **7-Stage Hybrid Part Matching:** Hard exclusion filters (zero stock, critical bore/voltage conflict), MPN normalization, weighted scoring (attribute match, stock confidence, freshness, verification, Haversine distance, response reliability).
- **Haversine Distance:** Great-circle distance (km) between industrial cluster coordinates.
- **Prompt-Injection Sanitization:** Control-char stripping + marker redaction + Pydantic schema validation before accepting any LLM JSON output.

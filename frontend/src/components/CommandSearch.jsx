import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, Search, Loader2, Package, FileText, CheckSquare, Building2, Tag, Truck, X } from 'lucide-react';
import { api } from '../lib/api';

function highlightText(text, query) {
  const str = String(text || '');
  const q = String(query || '').trim();
  if (!str || !q) return str;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const firstToken = q.split(/\s+/).filter(Boolean)[0] || q;
  const pattern = new RegExp(`(${q.split(/\s+/).filter(Boolean).length > 1 ? escaped + '|' + firstToken.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : escaped})`, 'ig');
  const parts = str.split(pattern);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <mark key={idx} className="bg-[#7D5A3B]/20 text-[#1D1B18] rounded px-0.5 font-bold">
        {part}
      </mark>
    ) : (
      part
    )
  );
}

function localInstantFilter(q, inventory, requests, tasks) {
  const lower = q.toLowerCase();
  const norm = lower.replace(/[^a-z0-9]/g, '');
  const tokens = lower.split(/\s+/).filter(Boolean);
  const matches = [];

  for (const x of inventory) {
    const mpn = String(x.mpn || '');
    const mpnL = mpn.toLowerCase();
    const mpnN = mpnL.replace(/[^a-z0-9]/g, '');
    const name = String(x.canonical_name || '');
    const blob = `${mpn} ${name} ${x.manufacturer || ''} ${x.category || ''} ${x.supplier_name || ''} ${x.bin_location || ''} ${x.cluster || ''}`.toLowerCase();
    let score = 0;
    let reason = '';
    if (norm && mpnN === norm) { score = 1000; reason = 'Exact MPN'; }
    else if (norm && mpnN.startsWith(norm)) { score = 860; reason = 'MPN prefix'; }
    else if (name.toLowerCase().startsWith(lower)) { score = 740; reason = 'Name starts with'; }
    else if (name.toLowerCase().split(/[\s\-/]+/).some((w) => w.startsWith(lower))) { score = 680; reason = 'Word prefix'; }
    else if (blob.includes(lower) || (tokens.length > 1 && tokens.every((t) => blob.includes(t)))) { score = 500; reason = 'Keyword match'; }
    if (score > 0) {
      matches.push({
        id: `part-${x.id}`,
        entity_id: x.id,
        type: 'part',
        title: name || mpn,
        subtitle: `${x.manufacturer || ''} · ${mpn} · ${x.supplier_name || ''}`.replace(/^[\s·]+|[\s·]+$/g, ''),
        mpn,
        quantity: x.quantity,
        cluster: x.cluster || '',
        score,
        match_reason: reason,
      });
    }
  }
  for (const x of requests) {
    const blob = `${x.title || ''} ${x.mpn || ''} ${x.delivery_cluster || ''} ${x.category || ''}`.toLowerCase();
    if (blob.includes(lower) || (tokens.length > 1 && tokens.every((t) => blob.includes(t)))) {
      matches.push({
        id: `req-${x.id}`,
        entity_id: x.id,
        type: 'request',
        title: x.title,
        subtitle: `Request · ${x.mpn || 'No MPN'} · ${x.status || ''}`,
        mpn: x.mpn || '',
        raw: x,
        score: 480,
        match_reason: 'Request match',
      });
    }
  }
  for (const x of tasks) {
    const blob = `${x.title || ''} ${x.assignee_name || ''} ${x.department || ''}`.toLowerCase();
    if (blob.includes(lower) || (tokens.length > 1 && tokens.every((t) => blob.includes(t)))) {
      matches.push({
        id: `task-${x.id}`,
        entity_id: x.id,
        type: 'task',
        title: x.title,
        subtitle: `Task · ${x.assignee_name || 'Unassigned'} · ${x.status || ''}`,
        score: 450,
        match_reason: 'Task match',
      });
    }
  }
  matches.sort((a, b) => b.score - a.score);
  return matches.slice(0, 20);
}

const TYPE_META = {
  part: { label: 'Part', Icon: Package, cls: 'bg-[#24211D]/8 text-[#24211D]' },
  request: { label: 'Request', Icon: FileText, cls: 'bg-[#7D5A3B]/12 text-[#6B4A2E]' },
  task: { label: 'Task', Icon: CheckSquare, cls: 'bg-[#2F5D4A]/12 text-[#234A3A]' },
  supplier: { label: 'Supplier', Icon: Building2, cls: 'bg-[#4C453C]/12 text-[#3A352E]' },
  offer: { label: 'Offer', Icon: Tag, cls: 'bg-[#7D5A3B]/15 text-[#5C4128]' },
  shipment: { label: 'Shipment', Icon: Truck, cls: 'bg-[#24211D]/10 text-[#1D1B18]' },
};

const COMPAT_BADGES = {
  exact_verified_match: { label: 'Exact MPN', cls: 'bg-[#2F5D4A]/15 text-[#1F4A38] border-[#2F5D4A]/25' },
  potential_compatible_alternative: { label: 'Alt · Verify', cls: 'bg-[#7D5A3B]/15 text-[#5C4128] border-[#7D5A3B]/30' },
  similar_unverified: { label: 'Unverified', cls: 'bg-[#1D1B18]/8 text-[#4C453C] border-[#1D1B18]/15' },
  insufficient_information: { label: 'Specs Needed', cls: 'bg-[#1D1B18]/8 text-[#6E6254] border-[#1D1B18]/15' },
  incompatible: { label: 'Incompatible', cls: 'bg-[#7A2E2E]/12 text-[#6B2323] border-[#7A2E2E]/25' },
};

export default function CommandSearch({
  inventory = [],
  requests = [],
  tasks = [],
  navigate,
  setGlobalSearch,
  onSelectRequest,
}) {
  const dialog = useRef(null);
  const input = useRef(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [searchMode, setSearchMode] = useState('workspace'); // 'workspace' | 'universal'
  const [typeFilter, setTypeFilter] = useState('all');
  const [remoteData, setRemoteData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const show = () => setOpen(true);
    const key = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        show();
      }
    };
    window.addEventListener('keydown', key);
    window.addEventListener('partbridge:command', show);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('partbridge:command', show);
    };
  }, []);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      input.current?.focus();
    }
    if (!open && d.open) {
      d.close();
      setQuery('');
      setRemoteData(null);
      setTypeFilter('all');
      setActiveIndex(0);
    }
  }, [open]);

  const q = query.trim();

  // Instant live backend search from the 1st character (cancels stale requests cleanly)
  useEffect(() => {
    if (!open || !q) {
      setRemoteData(null);
      setLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = searchMode === 'universal'
          ? await api.universalSearch(q, { limit: 20, signal: controller.signal })
          : await api.aiSuggest(q, { limit: 24, useAi: false, signal: controller.signal });
        if (!controller.signal.aborted) {
          setRemoteData(res);
          setActiveIndex(0);
        }
      } catch {
        // Ignore abort / network errors; local instant filter keeps results responsive
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 60);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, open, searchMode]);

  // Trigger Gemini AI semantic boost on demand or softly when sparse
  async function runGeminiBoost(targetQuery = q) {
    if (!targetQuery || targetQuery.length < 2) return;
    setAiLoading(true);
    try {
      const res = await api.aiSuggest(targetQuery, { limit: 24, useAi: true });
      setRemoteData(res);
      setActiveIndex(0);
    } catch {
      // Keep local results silently
    } finally {
      setAiLoading(false);
    }
  }

  const instantFallback = useMemo(
    () => (q ? localInstantFilter(q, inventory, requests, tasks) : []),
    [q, inventory, requests, tasks]
  );

  const allResults = remoteData?.query === q ? remoteData.results || [] : instantFallback;
  const counts = useMemo(() => {
    if (remoteData?.query === q && remoteData.counts) return remoteData.counts;
    return {
      part: allResults.filter((r) => r.type === 'part').length,
      request: allResults.filter((r) => r.type === 'request').length,
      task: allResults.filter((r) => r.type === 'task').length,
      supplier: allResults.filter((r) => r.type === 'supplier').length,
      offer: allResults.filter((r) => r.type === 'offer').length,
      shipment: allResults.filter((r) => r.type === 'shipment').length,
    };
  }, [remoteData, q, allResults]);

  const filtered = typeFilter === 'all' ? allResults : allResults.filter((r) => r.type === typeFilter);

  function executeItem(item) {
    if (q && api.recordSearchFeedback) {
      api.recordSearchFeedback({
        query_text: q,
        returned_ids: allResults.slice(0, 15).map((r) => String(r.part_id || r.entity_id || r.id)),
        selected_id: String(item.part_id || item.entity_id || item.id),
        compatibility_verdict: item.compatibility?.verdict || null,
        latency_ms: remoteData?.latency_ms ?? null,
        source: searchMode === 'universal' ? 'universal_search' : 'command_search',
      }).catch(() => {});
    }
    setOpen(false);
    if (item.type === 'part') {
      setGlobalSearch?.(item.mpn || item.title);
      navigate?.('inventory');
    } else if (item.type === 'request') {
      const found = item.raw || requests.find((r) => r.id === item.entity_id);
      if (onSelectRequest && found) onSelectRequest(found);
      else navigate?.('requests');
    } else if (item.type === 'task') {
      navigate?.('tasks');
    } else if (item.type === 'offer' || item.type === 'shipment') {
      navigate?.('offers');
    } else if (item.type === 'supplier') {
      setGlobalSearch?.(item.title);
      navigate?.('inventory');
    }
  }

  function handleKeyDown(e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(Math.max(0, filtered.length - 1), i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && filtered[activeIndex]) {
      e.preventDefault();
      executeItem(filtered[activeIndex]);
    }
  }

  return (
    <dialog
      ref={dialog}
      onCancel={() => setOpen(false)}
      onClose={() => setOpen(false)}
      className="command-dialog w-[min(680px,94vw)] rounded-[24px] p-0 overflow-hidden shadow-2xl border border-[#1D1B18]/15 bg-[#FAF8F4]/95 backdrop-blur-xl"
      aria-label="AI Smart Search"
    >
      <div className="p-4 border-b border-[#1D1B18]/10 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1D1B18]">
            <Sparkles className="w-3.5 h-3.5 text-[#7D5A3B]" />
            <span>AI Smart Search</span>
            <div className="inline-flex rounded-full bg-[#1D1B18]/[0.06] p-0.5 ml-1">
              <button
                type="button"
                onClick={() => setSearchMode('workspace')}
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold transition cursor-pointer ${searchMode === 'workspace' ? 'bg-[#24211D] text-[#F6F3EE]' : 'text-[#6E6254]'}`}
              >
                Workspace
              </button>
              <button
                type="button"
                onClick={() => setSearchMode('universal')}
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold transition cursor-pointer ${searchMode === 'universal' ? 'bg-[#7D5A3B] text-[#F6F3EE]' : 'text-[#6E6254]'}`}
              >
                Universal + Compat
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-1 rounded-full hover:bg-[#1D1B18]/8 text-[#4C453C] cursor-pointer"
            aria-label="Close search"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2 rounded-2xl border border-[#1D1B18]/15 bg-white px-3 py-2 focus-within:border-[#7D5A3B]">
          <Search className="w-4 h-4 text-[#6E6254] shrink-0" />
          <input
            ref={input}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Try: d, g, dee, 62, 620, deep groove, or describe a problem..."
            aria-label="Search parts, requests, tasks or suppliers"
            className="w-full bg-transparent text-sm text-[#1D1B18] focus:outline-none"
          />
          {(loading || aiLoading) && <Loader2 className="w-4 h-4 animate-spin text-[#7D5A3B] shrink-0" />}
          {q && (
            <button
              type="button"
              onClick={() => runGeminiBoost(q)}
              disabled={aiLoading || q.length < 2}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#24211D] text-[#F6F3EE] text-[10px] font-bold hover:bg-[#7D5A3B] transition shrink-0 disabled:opacity-50 cursor-pointer"
              title="Use Gemini AI to expand synonyms & related parts"
            >
              <Sparkles className="w-3 h-3" /> Ask AI
            </button>
          )}
        </div>

        {q && (
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: `All (${allResults.length})` },
              { id: 'part', label: `Parts (${counts.part || 0})` },
              { id: 'request', label: `Requests (${counts.request || 0})` },
              { id: 'task', label: `Tasks (${counts.task || 0})` },
              { id: 'offer', label: `Offers (${counts.offer || 0})` },
              { id: 'shipment', label: `Shipments (${counts.shipment || 0})` },
              { id: 'supplier', label: `Suppliers (${counts.supplier || 0})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => { setTypeFilter(tab.id); setActiveIndex(0); }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                  typeFilter === tab.id
                    ? 'bg-[#24211D] text-[#F6F3EE]'
                    : 'bg-white/75 border border-[#1D1B18]/10 text-[#4C453C] hover:bg-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        {remoteData?.ai_used && remoteData?.query === q && (
          <div className="rounded-xl bg-[#7D5A3B]/10 border border-[#7D5A3B]/25 px-3 py-2 text-[11px] text-[#4C3623] space-y-1">
            <div className="font-bold flex items-center gap-1">
              <Sparkles className="w-3 h-3" /> Gemini AI Hint
            </div>
            {remoteData.ai_summary && <p className="leading-snug">{remoteData.ai_summary}</p>}
            {remoteData.expanded_terms?.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {remoteData.expanded_terms.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setQuery(t)}
                    className="px-2 py-0.5 rounded-full bg-white/80 border border-[#7D5A3B]/20 text-[10px] font-bold hover:bg-white cursor-pointer"
                  >
                    + {t}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="max-h-[56vh] overflow-y-auto p-2">
        {!q && (
          <div className="p-5 text-center space-y-2">
            <p className="text-xs text-[#6E6254]">
              Start typing even <strong>1 character</strong> (e.g., <code className="px-1 bg-white rounded">d</code>,{' '}
              <code className="px-1 bg-white rounded">g</code>, <code className="px-1 bg-white rounded">62</code>,{' '}
              <code className="px-1 bg-white rounded">dee</code>) to filter parts, requests, tasks & suppliers live.
            </p>
            <div className="flex flex-wrap justify-center gap-1.5 pt-1">
              {['d', 'dee', '620', '6205', 'g', 'GRF'].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => setQuery(sample)}
                  className="px-2.5 py-1 rounded-full bg-white border border-[#1D1B18]/12 text-[11px] font-mono text-[#3A352E] hover:border-[#7D5A3B] cursor-pointer"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>
        )}

        {q && !filtered.length && !loading && (
          <div className="p-6 text-center space-y-2">
            <p className="text-xs text-[#6E6254]">No direct matches for &ldquo;{q}&rdquo;.</p>
            <button
              type="button"
              onClick={() => runGeminiBoost(q)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#7D5A3B] text-[#F6F3EE] text-[11px] font-bold hover:bg-[#24211D] transition cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" /> Try Gemini AI Semantic Search
            </button>
          </div>
        )}

        {filtered.length > 0 && (
          <ul className="space-y-1">
            {filtered.map((item, idx) => {
              const meta = TYPE_META[item.type] || TYPE_META.part;
              const Icon = meta.Icon;
              const active = idx === activeIndex;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => executeItem(item)}
                    className={`w-full text-left flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl transition cursor-pointer ${
                      active ? 'bg-[#1D1B18]/[0.07]' : 'hover:bg-[#1D1B18]/[0.04]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className={`p-1.5 rounded-lg shrink-0 mt-0.5 ${meta.cls}`}>
                        <Icon className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#1D1B18] truncate">
                          {highlightText(item.title, q)}
                        </div>
                        <div className="text-[11px] text-[#6E6254] truncate">
                          {highlightText(item.subtitle, q)}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.compatibility?.verdict && COMPAT_BADGES[item.compatibility.verdict] && (
                        <span
                          title={(item.compatibility.conflicts || item.compatibility.reasons || []).join(' · ')}
                          className={`text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded border ${COMPAT_BADGES[item.compatibility.verdict].cls}`}
                        >
                          {COMPAT_BADGES[item.compatibility.verdict].label}
                        </span>
                      )}
                      {item.type === 'part' && typeof item.quantity === 'number' && (
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full tabular-nums ${
                            item.quantity > 0 ? 'bg-[#2F5D4A]/12 text-[#234A3A]' : 'bg-[#7A2E2E]/10 text-[#6B2323]'
                          }`}
                        >
                          {item.quantity > 0 ? `${item.quantity} in stock` : 'Catalog / 0'}
                        </span>
                      )}
                      {item.match_reason && (
                        <span className="text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-white border border-[#1D1B18]/10 text-[#6E6254]">
                          {item.match_reason}
                        </span>
                      )}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="px-4 py-2 border-t border-[#1D1B18]/10 bg-white/50 flex items-center justify-between text-[10px] text-[#6E6254]">
        <span>↑↓ navigate · Enter open · Esc close</span>
        <span>Ctrl/⌘ + K anywhere</span>
      </div>
    </dialog>
  );
}

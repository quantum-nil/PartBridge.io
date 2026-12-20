import React, { useEffect, useRef, useState } from 'react';
import { Search, Sparkles, Loader2, X } from 'lucide-react';
import { api } from '../lib/api';

function highlightMatch(text, query) {
  const s = String(text || '');
  const q = String(query || '').trim();
  if (!s || !q) return s;
  const escaped = q.split(/\s+/)[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!escaped) return s;
  const parts = s.split(new RegExp(`(${escaped})`, 'ig'));
  return parts.map((p, i) =>
    i % 2 === 1 ? (
      <mark key={i} className="bg-[#7D5A3B]/20 text-[#1D1B18] rounded px-0.5 font-bold">
        {p}
      </mark>
    ) : (
      p
    )
  );
}

/**
 * Reusable instant keystroke-by-keystroke AI Smart Search input.
 * Fires from the very 1st character (e.g. 'd', 'g', 'dee', '62', '620')
 * with optional Gemini semantic expansion via the Ask AI button.
 */
export default function SmartSearchInput({
  value = '',
  onChange,
  onSelect,
  placeholder = 'Search...',
  entityType = null, // 'part' | 'request' | 'task' | 'offer' | 'shipment' | 'supplier' | null
  className = '',
  inputClassName = '',
}) {
  const wrapRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [aiSummary, setAiSummary] = useState('');
  const [aiTerms, setAiTerms] = useState([]);
  const [loading, setLoading] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);

  const q = value.trim();

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!open || !q) {
      setItems([]);
      setLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await api.aiSuggest(q, { limit: 16, useAi: false, signal: controller.signal });
        if (!controller.signal.aborted) {
          const all = res.results || [];
          setItems(entityType ? all.filter((x) => x.type === entityType) : all);
          setAiSummary(res.ai_used ? res.ai_summary || '' : '');
          setAiTerms(res.ai_used ? res.expanded_terms || [] : []);
          setActiveIdx(0);
        }
      } catch {
        // Ignore abort errors on rapid typing
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 60);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, open, entityType]);

  async function askGemini() {
    if (!q || q.length < 2) return;
    setAiLoading(true);
    setOpen(true);
    try {
      const res = await api.aiSuggest(q, { limit: 16, useAi: true });
      const all = res.results || [];
      setItems(entityType ? all.filter((x) => x.type === entityType) : all);
      setAiSummary(res.ai_summary || '');
      setAiTerms(res.expanded_terms || []);
      setActiveIdx(0);
    } catch {
      // Keep existing local matches
    } finally {
      setAiLoading(false);
    }
  }

  function choose(item) {
    setOpen(false);
    if (onSelect) {
      onSelect(item);
    } else {
      onChange?.(item.mpn || item.title);
    }
  }

  function handleKeyDown(e) {
    if (!open || !items.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(items.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && items[activeIdx]) {
      e.preventDefault();
      choose(items[activeIdx]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <Search className="w-3.5 h-3.5 text-[#6E6254] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        value={value}
        onFocus={() => q && setOpen(true)}
        onChange={(e) => {
          onChange?.(e.target.value);
          setOpen(true);
        }}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className={`w-full pl-8 pr-16 py-2 rounded-full border border-[#1D1B18]/12 bg-white/75 text-xs focus:outline-none focus:border-[#7D5A3B] ${inputClassName}`}
      />
      <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
        {(loading || aiLoading) && <Loader2 className="w-3 h-3 animate-spin text-[#7D5A3B]" />}
        {q && (
          <button
            type="button"
            onClick={askGemini}
            disabled={aiLoading || q.length < 2}
            title="Expand search with Gemini AI"
            className="p-1 rounded-full bg-[#24211D] text-[#F6F3EE] hover:bg-[#7D5A3B] transition disabled:opacity-40 cursor-pointer"
          >
            <Sparkles className="w-2.5 h-2.5" />
          </button>
        )}
        {q && (
          <button
            type="button"
            onClick={() => {
              onChange?.('');
              setItems([]);
              setOpen(false);
            }}
            title="Clear search"
            className="p-0.5 rounded-full hover:bg-[#1D1B18]/10 text-[#6E6254] cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {open && q && (items.length > 0 || aiSummary || aiLoading) && (
        <div className="absolute z-30 left-0 right-0 min-w-[260px] mt-1.5 rounded-2xl border border-[#1D1B18]/15 bg-[#FAF8F4]/98 backdrop-blur-xl shadow-xl p-1.5 space-y-1 max-h-72 overflow-y-auto">
          {aiSummary && (
            <div className="px-2.5 py-1.5 rounded-xl bg-[#7D5A3B]/10 border border-[#7D5A3B]/20 text-[10px] text-[#4C3623]">
              <span className="font-bold inline-flex items-center gap-1 mr-1">
                <Sparkles className="w-2.5 h-2.5" /> AI:
              </span>
              {aiSummary}
              {aiTerms.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-1">
                  {aiTerms.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        onChange?.(t);
                        setOpen(true);
                      }}
                      className="px-1.5 py-0.5 rounded-full bg-white border border-[#7D5A3B]/20 font-bold cursor-pointer hover:bg-[#7D5A3B]/10"
                    >
                      + {t}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {items.slice(0, 8).map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onMouseEnter={() => setActiveIdx(idx)}
              onClick={() => choose(item)}
              className={`w-full text-left flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl transition cursor-pointer ${
                idx === activeIdx ? 'bg-[#1D1B18]/[0.07]' : 'hover:bg-[#1D1B18]/[0.04]'
              }`}
            >
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-[#1D1B18] truncate">
                  {highlightMatch(item.title, q)}
                </div>
                <div className="text-[10px] text-[#6E6254] truncate">
                  {highlightMatch(item.subtitle, q)}
                </div>
              </div>
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-white border border-[#1D1B18]/10 text-[#6E6254] shrink-0">
                {item.type === 'part' && typeof item.quantity === 'number'
                  ? item.quantity > 0
                    ? `${item.quantity} qty`
                    : 'Cat'
                  : item.match_reason}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

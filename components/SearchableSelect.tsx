'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, X } from 'lucide-react';

interface Props {
  options: string[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  inputClass?: string;
  inputStyle?: React.CSSProperties;
}

// A search-to-filter dropdown that only accepts values picked from `options`
// (no free typing an arbitrary value in) — used for fields like school,
// college, university, current city and hometown where we want people
// picking from a known list of Bangladeshi institutions/districts instead
// of typing their own text.
export function SearchableSelect({ options, value, onChange, placeholder, inputClass, inputStyle }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlight, setHighlight] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const filtered = (query.trim() ? options.filter((o) => o.toLowerCase().includes(query.trim().toLowerCase())) : options).slice(0, 200);

  useEffect(() => {
    setHighlight(0);
  }, [query, open]);

  useEffect(() => {
    if (open && listRef.current) {
      const el = listRef.current.querySelector(`[data-idx="${highlight}"]`) as HTMLElement | null;
      el?.scrollIntoView({ block: 'nearest' });
    }
  }, [highlight, open]);

  function pick(v: string) {
    onChange(v);
    setOpen(false);
    setQuery('');
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setOpen(true);
      return;
    }
    if (!open) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlight((h) => Math.min(h + 1, filtered.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlight((h) => Math.max(h - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[highlight]) pick(filtered[highlight]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <div
        className={`${inputClass || ''} flex items-center gap-2 cursor-text`}
        style={inputStyle}
        onClick={() => setOpen(true)}
      >
        <input
          className="flex-1 min-w-0 bg-transparent outline-none"
          placeholder={value ? undefined : placeholder || 'Search…'}
          value={open ? query : value}
          readOnly={!open}
          onFocus={() => setOpen(true)}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
        />
        {value && (
          <button
            type="button"
            aria-label="Clear"
            className="oc-muted shrink-0"
            onClick={(e) => {
              e.stopPropagation();
              pick('');
            }}
          >
            <X size={14} />
          </button>
        )}
        <ChevronDown size={14} className="oc-muted shrink-0" />
      </div>

      {open && (
        <div
          ref={listRef}
          className="absolute z-20 mt-1 w-full max-h-56 overflow-y-auto rounded-lg border shadow-lg"
          style={{ background: 'var(--oc-paper)', borderColor: 'var(--oc-line)' }}
        >
          {filtered.length === 0 && (
            <div className="px-3 py-2 text-sm oc-muted">No matches</div>
          )}
          {filtered.map((opt, idx) => (
            <div
              key={opt}
              data-idx={idx}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(opt);
              }}
              onMouseEnter={() => setHighlight(idx)}
              className="px-3 py-2 text-sm cursor-pointer"
              style={{
                background: idx === highlight ? 'var(--oc-hover, rgba(0,0,0,0.06))' : undefined,
                color: opt === value ? 'var(--oc-primary, inherit)' : 'var(--oc-ink)',
                fontWeight: opt === value ? 600 : 400,
              }}
            >
              {opt}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

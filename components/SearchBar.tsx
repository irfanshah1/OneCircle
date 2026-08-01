'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search, X as XIcon, Loader2 } from 'lucide-react';

interface QuickUser {
  id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  is_verified?: boolean;
}

// How long to wait after the last keystroke before firing the request.
// Fast enough to feel instant, slow enough not to fire on every keypress.
const DEBOUNCE_MS = 200;
const MIN_CHARS = 1;

// Session lives in an httpOnly cookie, bridged to an Authorization header by
// middleware.ts - don't read a stale localStorage token, nothing writes it.
function authHeaders(): Record<string, string> {
  return {};
}

export function SearchBar({ variant = 'desktop' }: { variant?: 'desktop' | 'mobile' }) {
  const router = useRouter();
  const [value, setValue] = useState('');
  const [results, setResults] = useState<QuickUser[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

  const runSearch = useCallback(async (q: string) => {
    // Cancel whatever's still in flight - only the newest keystroke's
    // request should ever be allowed to update the UI, so results always
    // match what's currently typed instead of flickering to a stale answer.
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const requestId = ++requestIdRef.current;

    setLoading(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&type=quick&limit=6`, {
        headers: authHeaders(),
        signal: controller.signal,
      });
      if (requestId !== requestIdRef.current) return; // superseded by a newer keystroke
      if (!res.ok) {
        setResults([]);
        return;
      }
      const data = await res.json();
      setResults(Array.isArray(data.users) ? data.users : []);
    } catch (e: any) {
      if (e?.name !== 'AbortError') setResults([]);
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const q = value.trim();

    if (q.length < MIN_CHARS) {
      abortRef.current?.abort();
      setResults([]);
      setLoading(false);
      return;
    }

    debounceRef.current = setTimeout(() => runSearch(q), DEBOUNCE_MS);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [value, runSearch]);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const goToResults = (q: string) => {
    if (!q.trim()) return;
    setOpen(false);
    inputRef.current?.blur();
    router.push(`/search?q=${encodeURIComponent(q.trim())}`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    goToResults(value);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || results.length === 0) {
      if (e.key === 'Enter') handleSubmit(e as any);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => (i <= 0 ? results.length - 1 : i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIndex >= 0 && results[activeIndex]) {
        setOpen(false);
        router.push(`/profile/${results[activeIndex].username}`);
      } else {
        goToResults(value);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
      inputRef.current?.blur();
    }
  };

  const showDropdown = open && value.trim().length >= MIN_CHARS;

  return (
    <div ref={containerRef} className="relative w-full">
      <form onSubmit={handleSubmit} role="search">
        <label htmlFor={`search-${variant}`} className="sr-only">Search OneCircle</label>
        <div className="relative">
          {loading ? (
            <Loader2 className="absolute left-3.5 top-1/2 -translate-y-1/2 animate-spin" size={17} style={{ color: 'var(--oc-ink-muted)' }} />
          ) : (
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2" size={17} style={{ color: 'var(--oc-ink-muted)' }} />
          )}
          <input
            ref={inputRef}
            id={`search-${variant}`}
            type="search"
            autoComplete="off"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setActiveIndex(-1);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={handleKeyDown}
            placeholder="Search OneCircle"
            className="oc-search-pill w-full pl-10 pr-9 py-2 text-sm"
          />
          {value && (
            <button
              type="button"
              onClick={() => {
                setValue('');
                setResults([]);
                inputRef.current?.focus();
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full flex items-center justify-center"
              style={{ background: 'var(--oc-ink-muted)', opacity: 0.5 }}
              aria-label="Clear search"
            >
              <XIcon size={12} color="white" />
            </button>
          )}
        </div>
      </form>

      {showDropdown && (
        <div
          className="absolute left-0 right-0 mt-1.5 oc-card overflow-hidden z-50"
          style={{ maxHeight: 420, overflowY: 'auto' }}
          role="listbox"
        >
          {results.length === 0 && !loading ? (
            <p className="px-4 py-6 text-sm text-center oc-muted">No results for "{value.trim()}"</p>
          ) : (
            <ul>
              {results.map((u, i) => (
                <li key={u.id}>
                  <Link
                    href={`/profile/${u.username}`}
                    onClick={() => setOpen(false)}
                    onMouseEnter={() => setActiveIndex(i)}
                    className="flex items-center gap-3 px-3.5 py-2.5"
                    style={{ background: activeIndex === i ? 'var(--oc-line)' : 'transparent' }}
                  >
                    <span className="w-9 h-9 rounded-full overflow-hidden shrink-0" style={{ background: 'var(--oc-line)' }}>
                      <img src={u.avatar_url || '/placeholder-user.svg'} alt="" className="w-full h-full object-cover" />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-medium text-sm truncate" style={{ color: 'var(--oc-ink)' }}>{u.display_name}</span>
                      <span className="block text-xs oc-muted truncate">@{u.username}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          {value.trim().length >= MIN_CHARS && (
            <button
              type="button"
              onClick={() => goToResults(value)}
              className="w-full text-left px-3.5 py-2.5 text-sm font-medium"
              style={{ color: 'var(--oc-violet)', borderTop: results.length ? '1px solid var(--oc-line)' : undefined }}
            >
              See all results for "{value.trim()}"
            </button>
          )}
        </div>
      )}
    </div>
  );
}

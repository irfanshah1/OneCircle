'use client';

import React, { useEffect, useState } from 'react';
import { Link as LinkIcon } from 'lucide-react';
import { chatFetch } from '@/lib/chatDevice';
import { normalizeUrl } from '@/lib/linkify';

interface PreviewData {
  url: string;
  title: string;
  description: string | null;
  image: string | null;
  siteName: string;
}

// Session-lived cache so re-rendering the same message (or viewing the same
// link in a note) doesn't refetch the preview every time.
const previewCache = new Map<string, PreviewData>();

export function LinkPreviewCard({ url, compact }: { url: string; compact?: boolean }) {
  const normalized = normalizeUrl(url);
  const [data, setData] = useState<PreviewData | null>(previewCache.get(normalized) || null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(!previewCache.has(normalized));

  useEffect(() => {
    if (previewCache.has(normalized)) return;
    let cancelled = false;
    setLoading(true);
    chatFetch(`/api/link-preview?url=${encodeURIComponent(normalized)}`)
      .then(async ({ res }) => {
        if (cancelled) return;
        if (!res.ok) {
          setFailed(true);
          return;
        }
        const json = await res.json();
        previewCache.set(normalized, json);
        setData(json);
      })
      .catch(() => !cancelled && setFailed(true))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [normalized]);

  if (failed) return null;

  if (loading && !data) {
    return (
      <a
        href={normalized}
        target="_blank"
        rel="noopener noreferrer nofollow"
        className="flex items-center gap-2 rounded-xl overflow-hidden mt-1.5"
        style={{ background: 'var(--oc-paper)', border: '1px solid var(--oc-line)', padding: '8px 10px' }}
      >
        <span className="oc-skeleton w-8 h-8 rounded-lg shrink-0" />
        <span className="oc-skeleton h-3 flex-1 rounded" />
      </a>
    );
  }

  if (!data) return null;

  return (
    <a
      href={normalized}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="block rounded-xl overflow-hidden mt-1.5"
      style={{ background: 'var(--oc-paper)', color: 'var(--oc-ink)', border: '1px solid var(--oc-line)', maxWidth: compact ? 220 : 260 }}
      onClick={(e) => e.stopPropagation()}
    >
      {data.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={data.image} alt="" className="w-full object-cover" style={{ height: compact ? 90 : 120 }} />
      ) : (
        <div className="w-full flex items-center justify-center" style={{ height: 56, background: 'var(--oc-line)' }}>
          <LinkIcon size={18} className="oc-muted" />
        </div>
      )}
      <div className="px-2.5 py-2">
        <p className="text-[10px] uppercase font-semibold oc-muted truncate">{data.siteName}</p>
        <p className="text-xs font-semibold truncate">{data.title}</p>
        {data.description && !compact && (
          <p className="text-[11px] oc-muted line-clamp-2 mt-0.5">{data.description}</p>
        )}
      </div>
    </a>
  );
}

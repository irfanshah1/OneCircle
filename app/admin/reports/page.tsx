'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Loader2, ExternalLink, Flag } from 'lucide-react';

interface ReportRow {
  id: number;
  target_type: string;
  target_id: number;
  reason: string;
  details: string | null;
  status: 'pending' | 'reviewed' | 'resolved' | 'dismissed';
  admin_note: string | null;
  reviewed_at: string | null;
  created_at: string;
  reporter_id: number;
  reporter_username: string;
  reporter_display_name: string;
  reporter_avatar_url: string | null;
  reviewer_username: string | null;
}

const STATUS_FILTERS = ['pending', 'reviewed', 'resolved', 'dismissed'] as const;
const STATUS_COLORS: Record<string, string> = {
  pending: '#E6484B',
  reviewed: '#F59E0B',
  resolved: '#14B8A6',
  dismissed: 'var(--oc-ink-muted)',
};

const TARGET_LINK: Record<string, (id: number) => string | null> = {
  post: (id) => `/feed?post=${id}`,
  user: () => null, // resolved via username lookup isn't available here; open reporter/target via admin later
  comment: () => null,
  message: () => null,
  circle: (id) => `/circles/${id}`,
};

function reasonLabel(reason: string) {
  return reason.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
}

function AdminReportsPageInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const status = searchParams.get('status') || 'pending';

  const [reports, setReports] = useState<ReportRow[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/reports?status=${status}`);
      if (res.ok) {
        const data = await res.json();
        setReports(data.reports || []);
        setCounts(data.counts || {});
      }
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    load();
  }, [load]);

  const updateStatus = async (id: number, newStatus: string) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/reports/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        setReports((prev) => prev.filter((r) => r.id !== id || status === 'all'));
      }
    } finally {
      setBusyId(null);
    }
  };

  const setStatusFilter = (s: string) => {
    router.push(`/admin/reports?status=${s}`);
  };

  return (
    <div>
      <h1 className="font-display font-bold text-2xl mb-1" style={{ color: 'var(--oc-ink)' }}>
        Reports
      </h1>
      <p className="text-sm oc-muted mb-5">
        Posts, comments, users, messages, and circles reported by the community.
      </p>

      <div className="flex gap-2 mb-5 overflow-x-auto pb-1">
        {STATUS_FILTERS.map((s) => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className="px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap capitalize"
            style={{
              background: status === s ? 'var(--oc-violet)' : 'var(--oc-line)',
              color: status === s ? '#FFFFFF' : 'var(--oc-ink)',
            }}
          >
            {s} {counts[s] ? `(${counts[s]})` : ''}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="animate-spin" size={24} style={{ color: 'var(--oc-violet)' }} />
        </div>
      ) : reports.length === 0 ? (
        <div className="oc-card p-8 text-center">
          <Flag size={28} className="oc-muted mx-auto mb-3" />
          <p className="text-sm oc-muted">No {status} reports.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {reports.map((r) => {
            const link = TARGET_LINK[r.target_type]?.(r.target_id) || null;
            return (
              <div key={r.id} className="oc-card p-4">
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full shrink-0"
                      style={{ background: 'var(--oc-line)', color: 'var(--oc-ink)' }}
                    >
                      {r.target_type}
                    </span>
                    <span
                      className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full shrink-0"
                      style={{ background: `${STATUS_COLORS[r.status]}1A`, color: STATUS_COLORS[r.status] }}
                    >
                      {r.status}
                    </span>
                    <span className="text-xs oc-muted truncate">#{r.target_id}</span>
                  </div>
                  <span className="text-xs oc-muted shrink-0">
                    {new Date(r.created_at).toLocaleDateString()}
                  </span>
                </div>

                <p className="text-sm font-semibold mb-0.5" style={{ color: 'var(--oc-ink)' }}>
                  {reasonLabel(r.reason)}
                </p>
                {r.details && <p className="text-sm oc-muted mb-2">{r.details}</p>}

                <p className="text-xs oc-muted mb-3">
                  Reported by{' '}
                  <span className="font-medium" style={{ color: 'var(--oc-ink)' }}>
                    @{r.reporter_username}
                  </span>
                  {r.reviewer_username && (
                    <>
                      {' '}
                      · reviewed by <span style={{ color: 'var(--oc-ink)' }}>@{r.reviewer_username}</span>
                    </>
                  )}
                </p>

                <div className="flex flex-wrap gap-2">
                  {link && (
                    <a href={link} target="_blank" rel="noreferrer" className="oc-btn-ghost text-xs flex items-center gap-1">
                      <ExternalLink size={12} />
                      View
                    </a>
                  )}
                  {r.status !== 'resolved' && (
                    <button
                      onClick={() => updateStatus(r.id, 'resolved')}
                      disabled={busyId === r.id}
                      className="oc-btn-primary text-xs px-3 py-1.5"
                    >
                      Mark resolved
                    </button>
                  )}
                  {r.status !== 'reviewed' && r.status === 'pending' && (
                    <button
                      onClick={() => updateStatus(r.id, 'reviewed')}
                      disabled={busyId === r.id}
                      className="oc-btn-ghost text-xs px-3 py-1.5"
                    >
                      Mark reviewed
                    </button>
                  )}
                  {r.status !== 'dismissed' && (
                    <button
                      onClick={() => updateStatus(r.id, 'dismissed')}
                      disabled={busyId === r.id}
                      className="oc-btn-ghost text-xs px-3 py-1.5"
                    >
                      Dismiss
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// useSearchParams() opts the component that calls it out of static
// rendering unless it's wrapped in Suspense - without this boundary,
// `next build` fails to prerender /admin/reports entirely, which breaks
// the whole page (data never loads, status tabs never respond to clicks).
export default function AdminReportsPage() {
  return (
    <Suspense fallback={null}>
      <AdminReportsPageInner />
    </Suspense>
  );
}

'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Loader2, BadgeCheck, ExternalLink } from 'lucide-react';

type DocumentType = 'nid' | 'birth_certificate' | 'driving_license';
type VerificationStatus = 'pending' | 'approved' | 'rejected' | 'revoked';

interface VerificationRow {
  id: number;
  user_id: number;
  document_type: DocumentType;
  document_front_url: string;
  document_back_url: string | null;
  full_name_on_document: string;
  status: VerificationStatus;
  payment_status: string | null;
  admin_note: string | null;
  reviewed_at: string | null;
  created_at: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  user_is_verified: number | boolean;
  reviewer_username: string | null;
}

const STATUS_FILTERS: VerificationStatus[] = ['pending', 'approved', 'rejected', 'revoked'];
const STATUS_COLORS: Record<string, string> = {
  pending: '#F59E0B',
  approved: '#14B8A6',
  rejected: '#E6484B',
  revoked: 'var(--oc-ink-muted)',
};
const DOC_LABELS: Record<DocumentType, string> = {
  nid: 'National ID (NID)',
  birth_certificate: 'Birth Certificate',
  driving_license: 'Driving License',
};

function AdminVerificationsPageInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const status = searchParams.get('status') || 'pending';

  const [requests, setRequests] = useState<VerificationRow[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/verifications?status=${status}`);
      if (res.ok) {
        const data = await res.json();
        setRequests(data.requests || []);
        setCounts(data.counts || {});
      }
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    load();
  }, [load]);

  const updateStatus = async (id: number, newStatus: VerificationStatus) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/verifications/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus, adminNote: noteDrafts[id] || undefined }),
      });
      if (res.ok) {
        setRequests((prev) => prev.filter((r) => r.id !== id || status === 'all'));
      }
    } finally {
      setBusyId(null);
    }
  };

  const setStatusFilter = (s: string) => {
    router.push(`/admin/verifications?status=${s}`);
  };

  return (
    <div>
      <h1 className="font-display font-bold text-2xl mb-1" style={{ color: 'var(--oc-ink)' }}>
        Verifications
      </h1>
      <p className="text-sm oc-muted mb-5">
        Review submitted ID documents and grant or revoke the blue verification tick.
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
      ) : requests.length === 0 ? (
        <div className="oc-card p-8 text-center">
          <BadgeCheck size={28} className="oc-muted mx-auto mb-3" />
          <p className="text-sm oc-muted">No {status} verification requests.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {requests.map((r) => (
            <div key={r.id} className="oc-card p-4">
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={r.avatar_url || '/placeholder-user.svg'}
                    alt=""
                    className="w-10 h-10 rounded-full object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <a
                      href={`/profile/${r.username}`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-sm flex items-center gap-1 truncate"
                      style={{ color: 'var(--oc-ink)' }}
                    >
                      {r.display_name}
                      {!!r.user_is_verified && <BadgeCheck size={14} style={{ color: '#1D9BF0' }} />}
                      <ExternalLink size={11} className="oc-muted shrink-0" />
                    </a>
                    <p className="text-xs oc-muted truncate">@{r.username}</p>
                  </div>
                </div>
                <span
                  className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full shrink-0"
                  style={{ background: `${STATUS_COLORS[r.status]}1A`, color: STATUS_COLORS[r.status] }}
                >
                  {r.status}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 mb-3">
                <a href={r.document_front_url} target="_blank" rel="noreferrer" className="block">
                  <img
                    src={r.document_front_url}
                    alt="Document front"
                    className="w-full aspect-[3/2] object-cover rounded-lg border"
                    style={{ borderColor: 'var(--oc-line)' }}
                  />
                </a>
                {r.document_back_url ? (
                  <a href={r.document_back_url} target="_blank" rel="noreferrer" className="block">
                    <img
                      src={r.document_back_url}
                      alt="Document back"
                      className="w-full aspect-[3/2] object-cover rounded-lg border"
                      style={{ borderColor: 'var(--oc-line)' }}
                    />
                  </a>
                ) : (
                  <div
                    className="w-full aspect-[3/2] rounded-lg border flex items-center justify-center text-xs oc-muted"
                    style={{ borderColor: 'var(--oc-line)' }}
                  >
                    No back side
                  </div>
                )}
              </div>

              <div className="text-xs oc-muted mb-1">
                <span className="font-semibold" style={{ color: 'var(--oc-ink)' }}>
                  {DOC_LABELS[r.document_type]}
                </span>{' '}
                · submitted as{' '}
                <span className="font-medium" style={{ color: 'var(--oc-ink)' }}>
                  {r.full_name_on_document}
                </span>
              </div>
              <p className="text-xs oc-muted mb-3">
                Submitted {new Date(r.created_at).toLocaleDateString()}
                {r.reviewer_username && (
                  <>
                    {' '}
                    · reviewed by <span style={{ color: 'var(--oc-ink)' }}>@{r.reviewer_username}</span>
                  </>
                )}
              </p>

              {r.admin_note && r.status !== 'pending' && (
                <p className="text-xs oc-muted mb-3 italic">Note: {r.admin_note}</p>
              )}

              {r.status === 'pending' && (
                <input
                  type="text"
                  placeholder="Admin note (optional, shown to user if rejected)"
                  value={noteDrafts[r.id] || ''}
                  onChange={(e) => setNoteDrafts((prev) => ({ ...prev, [r.id]: e.target.value }))}
                  className="oc-input w-full text-xs mb-3"
                />
              )}

              <div className="flex flex-wrap gap-2">
                {r.status !== 'approved' && (
                  <button
                    onClick={() => updateStatus(r.id, 'approved')}
                    disabled={busyId === r.id}
                    className="oc-btn-primary text-xs px-3 py-1.5"
                  >
                    Approve
                  </button>
                )}
                {r.status !== 'rejected' && r.status === 'pending' && (
                  <button
                    onClick={() => updateStatus(r.id, 'rejected')}
                    disabled={busyId === r.id}
                    className="oc-btn-ghost text-xs px-3 py-1.5"
                  >
                    Reject
                  </button>
                )}
                {r.status === 'approved' && (
                  <button
                    onClick={() => updateStatus(r.id, 'revoked')}
                    disabled={busyId === r.id}
                    className="oc-btn-ghost text-xs px-3 py-1.5"
                  >
                    Revoke
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// useSearchParams() opts the component that calls it out of static
// rendering unless it's wrapped in Suspense - without this boundary,
// `next build` fails to prerender /admin/verifications entirely, which
// breaks the whole page (data never loads, status tabs never respond).
export default function AdminVerificationsPage() {
  return (
    <Suspense fallback={null}>
      <AdminVerificationsPageInner />
    </Suspense>
  );
}

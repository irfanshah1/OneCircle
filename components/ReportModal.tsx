'use client';

import React, { useState } from 'react';
import { X, Flag } from 'lucide-react';

// Session lives in an httpOnly cookie (sent automatically by the browser
// and bridged to an Authorization header by middleware.ts).

export type ReportTargetType = 'post' | 'comment' | 'user' | 'message' | 'circle';

const REASONS: { value: string; label: string }[] = [
  { value: 'spam', label: 'Spam' },
  { value: 'harassment', label: 'Harassment or bullying' },
  { value: 'hate_speech', label: 'Hate speech' },
  { value: 'nudity', label: 'Nudity or sexual content' },
  { value: 'violence', label: 'Violence or dangerous content' },
  { value: 'misinformation', label: 'False information' },
  { value: 'impersonation', label: 'Impersonation' },
  { value: 'self_harm', label: 'Self-harm' },
  { value: 'other', label: 'Something else' },
];

interface ReportModalProps {
  targetType: ReportTargetType;
  targetId: number;
  onClose: () => void;
}

// Generic report dialog - drop it in from a post/comment/profile/message
// "..." menu with the right targetType/targetId. Submits to POST
// /api/reports, which lands in the admin `reports` queue.
export function ReportModal({ targetType, targetId, onClose }: ReportModalProps) {
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const submit = async () => {
    if (!reason) {
      setError('Choose a reason');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetType, targetId, reason, details }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to submit report');
      setDone(true);
    } catch (err: any) {
      setError(err.message || 'Failed to submit report');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-4"
      style={{ background: 'rgba(20, 18, 30, 0.5)' }}
      onClick={onClose}
    >
      <div
        className="oc-card w-full max-w-sm p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Flag size={18} style={{ color: 'var(--oc-danger, #E6484B)' }} />
            <h2 className="font-display font-bold text-lg" style={{ color: 'var(--oc-ink)' }}>
              Report {targetType}
            </h2>
          </div>
          <button onClick={onClose} className="oc-muted hover:opacity-70">
            <X size={18} />
          </button>
        </div>

        {done ? (
          <div className="py-4 text-center">
            <p className="text-sm" style={{ color: 'var(--oc-ink)' }}>
              Thanks - our team will review this.
            </p>
            <button onClick={onClose} className="oc-btn-primary w-full mt-4">
              Close
            </button>
          </div>
        ) : (
          <>
            <p className="text-sm oc-muted mb-3">Why are you reporting this?</p>
            <div className="space-y-1.5 mb-3 max-h-52 overflow-y-auto">
              {REASONS.map((r) => (
                <label
                  key={r.value}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer text-sm"
                  style={{
                    background: reason === r.value ? 'rgba(109, 74, 255, 0.08)' : 'transparent',
                    color: 'var(--oc-ink)',
                  }}
                >
                  <input
                    type="radio"
                    name="report-reason"
                    value={r.value}
                    checked={reason === r.value}
                    onChange={() => setReason(r.value)}
                  />
                  {r.label}
                </label>
              ))}
            </div>
            <textarea
              placeholder="Add details (optional)"
              value={details}
              onChange={(e) => setDetails(e.target.value.slice(0, 500))}
              rows={3}
              className="oc-input w-full text-sm resize-none mb-3"
            />
            {error && (
              <div
                className="text-sm px-3 py-2 rounded-lg mb-3"
                style={{ background: 'rgba(230, 72, 75, 0.08)', color: 'var(--oc-danger, #E6484B)' }}
              >
                {error}
              </div>
            )}
            <button
              onClick={submit}
              disabled={submitting || !reason}
              className="oc-btn-primary w-full"
            >
              {submitting ? 'Submitting…' : 'Submit report'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

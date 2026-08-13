'use client';

import React, { useEffect, useRef, useState } from 'react';
import { BadgeCheck, ShieldCheck, Upload, Loader2, Clock, XCircle, SkipForward } from 'lucide-react';

type DocumentType = 'nid' | 'birth_certificate' | 'driving_license';

interface LatestRequest {
  id: number;
  document_type: DocumentType;
  status: 'pending' | 'approved' | 'rejected' | 'revoked';
  admin_note: string | null;
  created_at: string;
  reviewed_at: string | null;
}

interface VerificationStatus {
  isVerified: boolean;
  verifiedAt: string | null;
  latestRequest: LatestRequest | null;
}

const DOC_LABELS: Record<DocumentType, string> = {
  nid: 'National ID (NID)',
  birth_certificate: 'Birth Certificate',
  driving_license: 'Driving License',
};

// Settings > Verification: entirely optional, skippable. Lets a user
// upload their NID/birth certificate for review; an admin approving it
// from /admin/verifications is what grants the blue tick on their profile.
export function VerificationTab() {
  const [status, setStatus] = useState<VerificationStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  const [documentType, setDocumentType] = useState<DocumentType>('nid');
  const [fullName, setFullName] = useState('');
  const [frontFile, setFrontFile] = useState<File | null>(null);
  const [backFile, setBackFile] = useState<File | null>(null);
  const [frontPreview, setFrontPreview] = useState<string | null>(null);
  const [backPreview, setBackPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const frontInputRef = useRef<HTMLInputElement>(null);
  const backInputRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/verification');
      if (res.ok) setStatus(await res.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const pickFile = (side: 'front' | 'back', file: File | null) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    if (side === 'front') {
      setFrontFile(file);
      setFrontPreview(url);
    } else {
      setBackFile(file);
      setBackPreview(url);
    }
  };

  const upload = async (file: File): Promise<string> => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('type', 'verification');
    const res = await fetch('/api/upload', { method: 'POST', body: formData });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to upload document');
    return data.url;
  };

  const submit = async () => {
    setError('');
    if (!frontFile) {
      setError('Upload the front of your document');
      return;
    }
    if (!fullName.trim()) {
      setError('Enter the full name exactly as printed on the document');
      return;
    }
    setSubmitting(true);
    try {
      const frontUrl = await upload(frontFile);
      const backUrl = backFile ? await upload(backFile) : '';

      const res = await fetch('/api/verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentType, frontUrl, backUrl, fullName: fullName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to submit');

      setShowForm(false);
      setFrontFile(null);
      setBackFile(null);
      setFrontPreview(null);
      setBackPreview(null);
      setFullName('');
      await load();
    } catch (err: any) {
      setError(err.message || 'Failed to submit');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="animate-spin" size={24} style={{ color: 'var(--oc-violet)' }} />
      </div>
    );
  }

  const pending = status?.latestRequest?.status === 'pending';
  const rejected = status?.latestRequest?.status === 'rejected';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display font-bold text-lg mb-1" style={{ color: 'var(--oc-ink)' }}>
          Get verified
        </h2>
        <p className="text-sm oc-muted">
          Upload a government-issued NID or birth certificate to get a blue tick on your profile.
          This is completely optional and can be done any time - you can skip it and come back later.
        </p>
      </div>

      {status?.isVerified ? (
        <div
          className="flex items-center gap-3 p-4 rounded-xl"
          style={{ background: 'rgba(29, 155, 240, 0.08)' }}
        >
          <BadgeCheck size={28} style={{ color: '#1D9BF0' }} />
          <div>
            <p className="font-semibold text-sm" style={{ color: 'var(--oc-ink)' }}>
              Your account is verified
            </p>
            {status.verifiedAt && (
              <p className="text-xs oc-muted">
                Verified on {new Date(status.verifiedAt).toLocaleDateString()}
              </p>
            )}
          </div>
        </div>
      ) : pending ? (
        <div className="flex items-center gap-3 p-4 rounded-xl" style={{ background: 'var(--oc-line)' }}>
          <Clock size={22} className="oc-muted" />
          <div>
            <p className="font-semibold text-sm" style={{ color: 'var(--oc-ink)' }}>
              Verification pending review
            </p>
            <p className="text-xs oc-muted">
              You submitted your {DOC_LABELS[status!.latestRequest!.document_type]} - our team will review it soon.
            </p>
          </div>
        </div>
      ) : (
        <>
          {rejected && (
            <div
              className="flex items-start gap-3 p-4 rounded-xl"
              style={{ background: 'rgba(230, 72, 75, 0.08)' }}
            >
              <XCircle size={22} style={{ color: 'var(--oc-danger, #E6484B)' }} className="shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-sm" style={{ color: 'var(--oc-ink)' }}>
                  Your last submission wasn't approved
                </p>
                {status?.latestRequest?.admin_note && (
                  <p className="text-xs oc-muted mt-0.5">{status.latestRequest.admin_note}</p>
                )}
                <p className="text-xs oc-muted mt-0.5">You're welcome to submit again below.</p>
              </div>
            </div>
          )}

          {!showForm ? (
            <div className="flex gap-3">
              <button onClick={() => setShowForm(true)} className="oc-btn-primary flex items-center gap-2">
                <ShieldCheck size={16} />
                Start verification
              </button>
            </div>
          ) : (
            <div className="oc-card p-4 space-y-4">
              <div>
                <label className="text-xs font-semibold oc-muted mb-1.5 block">Document type</label>
                <select
                  value={documentType}
                  onChange={(e) => setDocumentType(e.target.value as DocumentType)}
                  className="oc-input w-full"
                >
                  <option value="nid">National ID (NID)</option>
                  <option value="birth_certificate">Birth Certificate</option>
                  <option value="driving_license">Driving License</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold oc-muted mb-1.5 block">
                  Full name (exactly as printed on the document)
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="oc-input w-full"
                  placeholder="e.g. Md. Irfan Hossain"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold oc-muted mb-1.5 block">Front side</label>
                  <button
                    type="button"
                    onClick={() => frontInputRef.current?.click()}
                    className="w-full aspect-[3/2] rounded-lg border-2 border-dashed flex items-center justify-center overflow-hidden"
                    style={{ borderColor: 'var(--oc-line)' }}
                  >
                    {frontPreview ? (
                      <img src={frontPreview} alt="Front" className="w-full h-full object-cover" />
                    ) : (
                      <Upload size={20} className="oc-muted" />
                    )}
                  </button>
                  <input
                    ref={frontInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => pickFile('front', e.target.files?.[0] || null)}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold oc-muted mb-1.5 block">Back side (optional)</label>
                  <button
                    type="button"
                    onClick={() => backInputRef.current?.click()}
                    className="w-full aspect-[3/2] rounded-lg border-2 border-dashed flex items-center justify-center overflow-hidden"
                    style={{ borderColor: 'var(--oc-line)' }}
                  >
                    {backPreview ? (
                      <img src={backPreview} alt="Back" className="w-full h-full object-cover" />
                    ) : (
                      <Upload size={20} className="oc-muted" />
                    )}
                  </button>
                  <input
                    ref={backInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => pickFile('back', e.target.files?.[0] || null)}
                  />
                </div>
              </div>

              {error && (
                <div
                  className="text-sm px-3 py-2 rounded-lg"
                  style={{ background: 'rgba(230, 72, 75, 0.08)', color: 'var(--oc-danger, #E6484B)' }}
                >
                  {error}
                </div>
              )}

              <div className="flex gap-2">
                <button onClick={submit} disabled={submitting} className="oc-btn-primary flex-1">
                  {submitting ? 'Submitting…' : 'Submit for review'}
                </button>
                <button onClick={() => setShowForm(false)} className="oc-btn-ghost">
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center gap-1.5 text-xs oc-muted pt-1">
            <SkipForward size={14} />
            You can skip this any time - it doesn't affect the rest of your account.
          </div>
        </>
      )}
    </div>
  );
}

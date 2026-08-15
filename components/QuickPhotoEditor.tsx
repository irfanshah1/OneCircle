'use client';

import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { ImagePositionPicker } from './ImagePositionPicker';

interface Props {
  kind: 'avatar' | 'cover';
  userId: number;
  authHeaders: () => Record<string, string>;
  initialUrl: string | null;
  initialPosX: number;
  initialPosY: number;
  onClose: () => void;
  onSaved: (url: string, posX: number, posY: number) => void;
}

/**
 * Facebook's "click your photo -> upload + drag to reposition" flow,
 * scoped to just the avatar or just the cover so it can be triggered
 * straight from the profile header instead of going through every tab of
 * ProfileEditModal. Saves with the same PUT /api/users/:id the full edit
 * modal uses (only the relevant field trio is sent, the API only touches
 * fields present in the body).
 */
export function QuickPhotoEditor({ kind, userId, authHeaders, initialUrl, initialPosX, initialPosY, onClose, onSaved }: Props) {
  const [url, setUrl] = useState(initialUrl || '');
  const [posX, setPosX] = useState(initialPosX);
  const [posY, setPosY] = useState(initialPosY);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('type', kind === 'avatar' ? 'avatars' : 'covers');
      const res = await fetch('/api/upload', { method: 'POST', headers: authHeaders(), body: form });
      if (!res.ok) throw new Error('Upload failed');
      const data = await res.json();
      setUrl(data.url);
      setPosX(50);
      setPosY(50);
    } catch {
      setError('Upload failed. Try a different photo.');
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    if (!url) {
      setError('Choose a photo first.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const fieldBase = kind === 'avatar' ? 'avatar' : 'cover';
      const res = await fetch(`/api/users/${userId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({
          user: {
            [`${fieldBase}_url`]: url,
            [`${fieldBase}_position_x`]: posX,
            [`${fieldBase}_position_y`]: posY,
          },
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'Failed to save');
      }
      onSaved(url, posX, posY);
      onClose();
    } catch (e: any) {
      setError(e.message || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center p-4" onClick={onClose}>
      <div className="oc-card w-full max-w-sm p-5" onClick={(e) => e.stopPropagation()}>
        <h2 className="font-display font-semibold mb-1" style={{ color: 'var(--oc-ink)' }}>
          {kind === 'avatar' ? 'Profile picture' : 'Cover photo'}
        </h2>
        <p className="text-xs oc-muted mb-3">
          {url ? 'Drag the photo to reposition it, or choose a new one.' : 'Choose a photo to get started.'}
        </p>

        {url ? (
          <div className={kind === 'avatar' ? 'w-32 mx-auto' : 'w-full'}>
            <ImagePositionPicker
              src={url}
              posX={posX}
              posY={posY}
              onChange={(x, y) => {
                setPosX(x);
                setPosY(y);
              }}
              height={kind === 'avatar' ? 128 : 140}
              rounded={kind === 'avatar'}
            />
          </div>
        ) : (
          <div
            className="w-full rounded-lg flex items-center justify-center text-sm oc-muted"
            style={{ height: 140, background: 'var(--oc-line)' }}
          >
            No photo yet
          </div>
        )}

        <label className="oc-btn-ghost inline-block mt-3 px-3 py-1.5 text-xs cursor-pointer">
          {uploading ? <Loader2 size={14} className="animate-spin inline" /> : `Choose ${kind === 'avatar' ? 'photo' : 'cover'}`}
          <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])} />
        </label>

        {error && <p className="text-sm mt-3" style={{ color: 'var(--oc-danger)' }}>{error}</p>}

        <div className="flex gap-2 mt-4">
          <button type="button" onClick={onClose} className="oc-btn-ghost flex-1 py-2 text-sm">
            Cancel
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving || uploading || !url}
            className="oc-btn-primary flex-1 py-2 text-sm flex items-center justify-center gap-2"
          >
            {saving ? <Loader2 size={16} className="animate-spin" /> : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}

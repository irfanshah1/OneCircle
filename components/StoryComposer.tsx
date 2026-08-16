'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Plus, Loader2 } from 'lucide-react';
import { AudienceSelector, type AudienceValue } from './AudienceSelector';

const DEFAULT_AUDIENCE: AudienceValue = { visibility: 'friends', userIds: [], listIds: [] };

/**
 * "Add to your story" modal - upload a photo, choose who can see it
 * (same AudienceSelector posts use, so story privacy follows the exact
 * same public/friends/only_me/specific/except rules), optional caption,
 * share. Pulled out of StoriesTray so the exact same flow can be launched
 * from other places (the profile page's "Add to story" button) without
 * duplicating the upload/post logic in two components.
 */
export function StoryComposer({ onClose, onPosted }: { onClose: () => void; onPosted: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [audience, setAudience] = useState<AudienceValue>(DEFAULT_AUDIENCE);
  const [posting, setPosting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [isLocked, setIsLocked] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Default to whatever audience the user picked last time, matching
  // Facebook's "remembers your last story audience" behavior. Locked
  // profiles can't story Public, so a stale 'public' default gets
  // downgraded to Friends here too (server still clamps independently).
  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const locked = !!d?.user?.isLocked;
        setIsLocked(locked);
        const v = d?.user?.defaultStoryPrivacy;
        if (v) {
          setAudience({ visibility: locked && v === 'public' ? 'friends' : v, userIds: [], listIds: [] });
        }
      })
      .catch(() => {});
  }, []);

  const close = () => {
    if (preview) URL.revokeObjectURL(preview);
    onClose();
  };

  const handlePickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };

  const submitStory = async () => {
    if (!file) {
      setCreateError('Choose a photo first.');
      return;
    }

    setPosting(true);
    setCreateError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('type', 'stories');
      const uploadRes = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });
      if (!uploadRes.ok) {
        const d = await uploadRes.json().catch(() => ({}));
        setCreateError(d.error || 'Failed to upload image');
        return;
      }
      const { url } = await uploadRes.json();

      const storyRes = await fetch('/api/stories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mediaUrl: url,
          caption: caption.trim() || null,
          visibility: audience.visibility,
          userIds: audience.userIds,
          listIds: audience.listIds,
        }),
      });
      if (!storyRes.ok) {
        const d = await storyRes.json().catch(() => ({}));
        setCreateError(d.error || 'Failed to post story');
        return;
      }

      onPosted();
      close();
    } catch {
      setCreateError('Something went wrong — check your connection.');
    } finally {
      setPosting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center p-4" onClick={close}>
      <div className="oc-card w-full max-w-sm p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display font-semibold" style={{ color: 'var(--oc-ink)' }}>
            Add to your story
          </h2>
          <AudienceSelector value={audience} onChange={setAudience} disablePublic={isLocked} />
        </div>

        {preview ? (
          <div className="relative rounded-lg overflow-hidden bg-gray-100 mb-3">
            <img src={preview} alt="Selected" className="w-full max-h-72 object-contain" />
            <button
              type="button"
              onClick={() => {
                setFile(null);
                if (preview) URL.revokeObjectURL(preview);
                setPreview(null);
              }}
              className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center text-sm"
            >
              ×
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="oc-btn-ghost w-full py-8 mb-3 flex flex-col items-center gap-2"
          >
            <Plus size={24} />
            Choose a photo
          </button>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={handlePickFile}
          className="hidden"
        />

        <input
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder="Add a caption (optional)"
          className="oc-input w-full px-4 py-2 text-sm mb-3"
        />

        {createError && (
          <p className="text-sm mb-3" style={{ color: 'var(--oc-danger)' }}>{createError}</p>
        )}

        <div className="flex gap-2">
          <button type="button" onClick={close} className="oc-btn-ghost flex-1 py-2 text-sm">
            Cancel
          </button>
          <button
            type="button"
            onClick={submitStory}
            disabled={!file || posting}
            className="oc-btn-primary flex-1 py-2 text-sm flex items-center justify-center gap-2"
          >
            {posting ? <Loader2 size={16} className="animate-spin" /> : 'Share'}
          </button>
        </div>
      </div>
    </div>
  );
}

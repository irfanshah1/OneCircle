'use client';

import React, { useRef, useState } from 'react';
import { Plus, Loader2 } from 'lucide-react';

/**
 * "Add to your story" modal - upload a photo, optional caption, share.
 * Pulled out of StoriesTray so the exact same flow can be launched from
 * other places (the profile page's "Add to story" button) without
 * duplicating the upload/post logic in two components.
 */
export function StoryComposer({ onClose, onPosted }: { onClose: () => void; onPosted: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [posting, setPosting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
        body: JSON.stringify({ mediaUrl: url, caption: caption.trim() || null }),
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
        <h2 className="font-display font-semibold mb-3" style={{ color: 'var(--oc-ink)' }}>
          Add to your story
        </h2>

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

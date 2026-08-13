'use client';

import React, { useEffect, useState, useRef } from 'react';
import { Plus, Loader2 } from 'lucide-react';
import type { User } from '@/hooks/useAuth';
import { useActiveStatusPolling } from '@/lib/activeStatus';
import { Skeleton } from './Skeleton';

interface StoryGroup {
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  has_unseen: boolean;
  stories: { id: number; media_url: string; caption: string | null }[];
}

export function StoriesTray({ user }: { user: User | null }) {
  const [groups, setGroups] = useState<StoryGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeGroup, setActiveGroup] = useState<StoryGroup | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [posting, setPosting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchStories = async () => {
    try {
      // Session lives in an httpOnly cookie, bridged to an Authorization
      // header by middleware.ts - don't read a stale localStorage token.
      const res = await fetch('/api/stories');
      if (res.ok) {
        setGroups(await res.json());
      }
    } catch {
      // Fail quietly - stories are a nice-to-have, not core feed functionality
    } finally {
      setLoading(false);
    }
  };

  // Same shared polling clock as the active-status system and notifications -
  // fires immediately, then every few seconds while the tab is visible, so a
  // friend's newly-shared story shows up in the tray on its own.
  useActiveStatusPolling(fetchStories);

  const openCreate = () => {
    setCreateError(null);
    setShowCreate(true);
  };

  const closeCreate = () => {
    setShowCreate(false);
    setFile(null);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
    setCaption('');
    setCreateError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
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

      closeCreate();
      fetchStories();
    } catch {
      setCreateError('Something went wrong — check your connection.');
    } finally {
      setPosting(false);
    }
  };

  if (loading) {
    // Reserve the tray's real footprint with a skeleton instead of
    // rendering nothing - returning null here was why the stories row used
    // to visibly "pop in" a beat after the rest of the feed had already
    // settled (the composer and first posts render immediately since they
    // come from the server-rendered initial page, but stories are always a
    // client-only fetch). Same shape/sizing as the one in FeedSkeleton so
    // there's zero layout shift when the real tray swaps in.
    return (
      <div className="oc-card mb-4 p-3">
        <div className="flex gap-2.5 overflow-hidden">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="flex-shrink-0 w-28 h-48 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="oc-card mb-4 p-3">
      <div className="flex gap-2.5 overflow-x-auto pb-1">
        {/* "Create story" tile */}
        <button
          type="button"
          onClick={openCreate}
          className="relative flex-shrink-0 w-28 h-48 rounded-xl overflow-hidden group"
          style={{ background: 'var(--oc-line)' }}
        >
          <img
            src={user?.avatarUrl || '/placeholder-user.svg'}
            alt=""
            className="absolute inset-x-0 top-0 h-28 w-full object-cover"
            style={{ objectPosition: `${user?.avatarPositionX ?? 50}% ${user?.avatarPositionY ?? 50}%` }}
          />
          <div className="absolute inset-x-0 bottom-0 h-20" style={{ background: 'var(--oc-paper-raised)' }} />
          <div
            className="absolute left-1/2 -translate-x-1/2 bottom-9 w-9 h-9 rounded-full flex items-center justify-center border-4"
            style={{ background: 'var(--oc-violet)', borderColor: 'var(--oc-paper-raised)' }}
          >
            <Plus size={18} className="text-white" />
          </div>
          <span
            className="absolute inset-x-0 bottom-2 text-center text-xs font-semibold px-1"
            style={{ color: 'var(--oc-ink)' }}
          >
            Create story
          </span>
        </button>

        {groups.map((g) => {
          const previewMedia = g.stories[0]?.media_url;
          return (
            <button
              key={g.user_id}
              onClick={() => setActiveGroup(g)}
              className="relative flex-shrink-0 w-28 h-48 rounded-xl overflow-hidden"
              style={{ background: '#000' }}
            >
              {previewMedia && (
                <img src={previewMedia} alt="" className="absolute inset-0 w-full h-full object-cover opacity-90" />
              )}
              <div
                className="absolute inset-0"
                style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0.05) 0%, rgba(0,0,0,0) 35%, rgba(0,0,0,0.65) 100%)' }}
              />
              <div
                className="absolute top-2 left-2 w-9 h-9 rounded-full p-[2.5px]"
                style={{ background: g.has_unseen ? 'var(--oc-violet)' : 'var(--oc-line)' }}
              >
                <div className="w-full h-full rounded-full overflow-hidden border-2" style={{ borderColor: '#000' }}>
                  <img src={g.avatar_url || '/placeholder-user.svg'} alt="" className="w-full h-full object-cover" />
                </div>
              </div>
              <span className="absolute inset-x-0 bottom-2 text-center text-xs font-semibold text-white px-1.5 truncate">
                {g.display_name}
              </span>
            </button>
          );
        })}
      </div>

      {/* Create-story modal */}
      {showCreate && (
        <div
          className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center p-4"
          onClick={closeCreate}
        >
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
              <button type="button" onClick={closeCreate} className="oc-btn-ghost flex-1 py-2 text-sm">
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
      )}

      {/* Simple full-screen story viewer */}
      {activeGroup && (
        <div
          className="fixed inset-0 bg-black/90 z-[100] flex items-center justify-center"
          onClick={() => setActiveGroup(null)}
        >
          <div className="relative max-w-md w-full mx-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 mb-2 px-1">
              <div className="w-8 h-8 rounded-full overflow-hidden bg-gray-700">
                {activeGroup.avatar_url && (
                  <img src={activeGroup.avatar_url} alt="" className="w-full h-full object-cover" />
                )}
              </div>
              <span className="text-white font-semibold text-sm">{activeGroup.display_name}</span>
              <button
                className="ml-auto text-white text-xl px-2"
                onClick={() => setActiveGroup(null)}
              >
                ×
              </button>
            </div>
            <img
              src={activeGroup.stories[0]?.media_url}
              alt=""
              className="w-full max-h-[80vh] object-contain rounded-lg bg-black"
            />
            {activeGroup.stories[0]?.caption && (
              <p className="text-white text-center mt-2">{activeGroup.stories[0].caption}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

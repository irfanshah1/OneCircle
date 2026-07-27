'use client';

import React, { useEffect, useState, useRef } from 'react';
import { Plus, Loader2 } from 'lucide-react';
import type { User } from '@/hooks/useAuth';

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

  useEffect(() => {
    fetchStories();
  }, []);

  const fetchStories = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/stories', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        setGroups(await res.json());
      }
    } catch {
      // Fail quietly - stories are a nice-to-have, not core feed functionality
    } finally {
      setLoading(false);
    }
  };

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
    const token = localStorage.getItem('token');
    if (!token) {
      setCreateError('You need to be logged in.');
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
        headers: { Authorization: `Bearer ${token}` },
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
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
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

  if (loading) return null;

  return (
    <div className="oc-card mb-4 p-3">
      <div className="flex gap-3 overflow-x-auto pb-1">
        {/* "Your story" / add-story tile */}
        <button
          type="button"
          onClick={openCreate}
          className="flex-shrink-0 flex flex-col items-center gap-1 w-16"
        >
          <div className="relative">
            <div className="w-14 h-14 rounded-full bg-gray-200 flex items-center justify-center overflow-hidden border-2 border-gray-200">
              {user?.avatarUrl ? (
                <img src={user.avatarUrl} alt="" className="w-full h-full object-cover" />
              ) : (
                <span className="text-gray-500 font-bold">{user?.displayName?.[0]}</span>
              )}
            </div>
            <div
              className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full flex items-center justify-center border-2 border-white"
              style={{ background: 'var(--oc-violet)' }}
            >
              <Plus size={12} className="text-white" />
            </div>
          </div>
          <span className="text-xs oc-muted truncate w-full text-center">Your story</span>
        </button>

        {groups.map((g) => (
          <button
            key={g.user_id}
            onClick={() => setActiveGroup(g)}
            className="flex-shrink-0 flex flex-col items-center gap-1 w-16"
          >
            <div className={g.has_unseen ? 'oc-orbit-ring w-14 h-14' : 'oc-orbit-ring oc-orbit-ring--seen w-14 h-14'}>
              <span className="oc-orbit-inner w-full h-full flex">
                <div className="w-full h-full rounded-full overflow-hidden bg-gray-100">
                  {g.avatar_url ? (
                    <img src={g.avatar_url} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-500 font-bold">
                      {g.display_name?.[0]}
                    </div>
                  )}
                </div>
              </span>
            </div>
            <span className="text-xs oc-muted truncate w-full text-center">{g.display_name}</span>
          </button>
        ))}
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

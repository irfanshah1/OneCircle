'use client';

import React, { useCallback, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Trash2, Eye, X } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useSWRLite } from '@/hooks/useSWRLite';
import { Header } from '@/components/Header';

interface ArchivedStory {
  id: string;
  media_url: string;
  caption: string | null;
  visibility: string;
  view_count: number;
  created_at: string;
  expires_at: string;
  is_expired: boolean;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

/**
 * Story Archive - every story the user has ever posted, active or
 * expired, same idea as Facebook's Archive tab. Deliberately doesn't
 * reuse the interactive StoryViewer here: /api/stories/[id]/view and
 * /api/stories/[id]/react both scope to expires_at > NOW(), so an expired
 * story can't be "viewed" the normal way - this page shows a lightweight
 * lightbox instead, just the media/caption/stats.
 */
export default function StoryArchivePage() {
  const router = useRouter();
  const { user, logout, isAuthenticated } = useAuth();
  const [lightbox, setLightbox] = useState<ArchivedStory | null>(null);
  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  const { data, refresh } = useSWRLite<{ stories: ArchivedStory[] }>(
    isAuthenticated ? 'stories:mine' : null,
    useCallback(async () => {
      const res = await fetch('/api/stories/mine');
      if (!res.ok) return { stories: [] };
      return res.json();
    }, [])
  );

  const stories = data?.stories || [];

  const deleteStory = async (id: string) => {
    if (!confirm('Delete this story? This cannot be undone.')) return;
    const res = await fetch(`/api/stories/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setLightbox(null);
      refresh();
    }
  };

  return (
    <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
      <Header user={user} onLogout={handleLogout} />

      <div className="max-w-[900px] mx-auto px-3 py-6">
        <div className="flex items-center gap-3 mb-5">
          <Link href="/stories" className="oc-muted hover:text-inherit">
            <ArrowLeft size={20} />
          </Link>
          <h1 className="font-display text-2xl font-bold" style={{ color: 'var(--oc-ink)' }}>
            Story Archive
          </h1>
        </div>

        {stories.length === 0 ? (
          <div className="oc-card p-10 text-center">
            <p className="oc-muted text-sm">You haven't posted any stories yet.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {stories.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setLightbox(s)}
                className="relative rounded-lg overflow-hidden aspect-[9/16] bg-gray-200 group"
              >
                <img src={s.media_url} alt="" className="w-full h-full object-cover" />
                <div
                  className="absolute inset-x-0 bottom-0 p-2"
                  style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.7) 100%)' }}
                >
                  <p className="text-white text-xs font-medium">{formatDate(s.created_at)}</p>
                  <p className="text-white/80 text-[11px] flex items-center gap-1">
                    <Eye size={11} /> {s.view_count}
                  </p>
                </div>
                {s.is_expired && (
                  <span className="absolute top-1.5 left-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-black/60 text-white">
                    Expired
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {lightbox && (
        <div
          className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
        >
          <div className="relative max-w-sm w-full" onClick={(e) => e.stopPropagation()}>
            {/* Close button matches the same top-right in-frame placement/style
                as StoryViewer's header X, so closing a story looks and behaves
                the same whether it's opened here or from the live tray. */}
            <button
              type="button"
              onClick={() => setLightbox(null)}
              aria-label="Close"
              className="absolute top-1.5 right-1.5 z-10 text-white p-1.5 hover:bg-black/30 rounded-full"
            >
              <X size={22} />
            </button>
            <img src={lightbox.media_url} alt="" className="w-full max-h-[75vh] object-contain rounded-lg bg-black" />
            {lightbox.caption && <p className="text-white text-center mt-2 text-sm">{lightbox.caption}</p>}
            <div className="flex items-center justify-between mt-3">
              <p className="text-white/80 text-xs">
                {formatDate(lightbox.created_at)} · {lightbox.view_count} view{lightbox.view_count === 1 ? '' : 's'}
                {lightbox.is_expired ? ' · Expired' : ''}
              </p>
              <button
                type="button"
                onClick={() => deleteStory(lightbox.id)}
                className="flex items-center gap-1 text-red-400 text-xs font-medium"
              >
                <Trash2 size={14} /> Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

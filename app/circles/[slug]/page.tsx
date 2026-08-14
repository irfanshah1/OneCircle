'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { Header } from '@/components/Header';
import { useInfiniteFeed, useLoadMoreSentinel } from '@/hooks/useInfiniteFeed';
import { useQueryClient } from '@tanstack/react-query';
import { MoreHorizontal, Flag } from 'lucide-react';
import { ReportModal } from '@/components/ReportModal';

type Tab = 'posts' | 'announcements' | 'members' | 'media' | 'rules' | 'about';

function TimeAgo({ date }: { date: string }) {
  const d = new Date(date + (date.includes('Z') ? '' : 'Z'));
  const diff = (Date.now() - d.getTime()) / 1000;
  let label = 'just now';
  if (diff > 86400) label = `${Math.floor(diff / 86400)}d`;
  else if (diff > 3600) label = `${Math.floor(diff / 3600)}h`;
  else if (diff > 60) label = `${Math.floor(diff / 60)}m`;
  return <span className="text-xs text-gray-500">{label}</span>;
}

export default function CircleDetailPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const { user, isAuthenticated, loading: authLoading, logout } = useAuth();

  const [circle, setCircle] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('posts');
  const [showCircleMenu, setShowCircleMenu] = useState(false);
  const [showReport, setShowReport] = useState(false);

  const queryClient = useQueryClient();
  const onlyPinned = tab === 'announcements';
  // Same shared hook the global feed and profile timeline use - this is
  // also the fix for a real bug where this tab silently capped out at 10
  // posts forever (the old loadPosts() only ever fetched page 1, and
  // nothing here ever called it again with an offset).
  const {
    posts,
    isLoading: postsLoading,
    isFetchingNextPage,
    fetchNextPage,
    hasNextPage,
  } = useInfiniteFeed({
    queryKey: ['feed', 'circle', circle?.id, onlyPinned] as const,
    url: circle?.id ? `/api/circles/${circle.id}/posts` : '',
    extraParams: onlyPinned ? { pinned: 'true' } : {},
    enabled: !!circle?.id && canSeeContent && (tab === 'posts' || tab === 'announcements'),
  });
  const loadMorePosts = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);
  const postsSentinelRef = useLoadMoreSentinel(loadMorePosts, !!hasNextPage);
  const refreshPosts = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['feed', 'circle', circle?.id] });
  }, [queryClient, circle?.id]);

  const [composerText, setComposerText] = useState('');
  const [posting, setPosting] = useState(false);

  const [members, setMembers] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [media, setMedia] = useState<any[]>([]);

  const isMember = circle?.myStatus === 'active';
  const isStaff = ['owner', 'admin', 'moderator'].includes(circle?.myRole);
  const isAdmin = ['owner', 'admin'].includes(circle?.myRole);
  // Mirrors the server's canViewCirclePosts (lib/circles.ts): a public
  // circle's posts/media are visible to anyone, but a private/secret
  // circle's are only visible to active members. Pending/no membership
  // must not fire these fetches - the API correctly 403s them, but
  // firing anyway spams the console with failed requests on every load
  // and every tab-visibility refetch.
  const canSeeContent = !!circle && (circle.privacy === 'public' || isMember);

  const loadCircle = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/circles/${params.slug}`);
      const data = await res.json();
      if (!res.ok) {
        setCircle(null);
      } else {
        setCircle(data);
      }
    } finally {
      setLoading(false);
    }
  }, [params.slug]);

  const loadMembers = useCallback(async () => {
    if (!circle?.id) return;
    const res = await fetch(`/api/circles/${circle.id}/members`);
    const data = await res.json();
    setMembers(Array.isArray(data) ? data : []);
  }, [circle?.id]);

  const loadRequests = useCallback(async () => {
    if (!circle?.id || !isAdmin) return;
    const res = await fetch(`/api/circles/${circle.id}/requests`);
    const data = await res.json();
    setRequests(Array.isArray(data) ? data : []);
  }, [circle?.id, isAdmin]);

  const loadMedia = useCallback(async () => {
    if (!circle?.id || !canSeeContent) return;
    const res = await fetch(`/api/circles/${circle.id}/media`);
    const data = await res.json();
    setMedia(Array.isArray(data) ? data : []);
  }, [circle?.id, canSeeContent]);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      router.push('/login');
      return;
    }
    loadCircle();
  }, [authLoading, isAuthenticated, router, loadCircle]);

  useEffect(() => {
    if (!circle?.id) return;
    // Posts/announcements now fetch themselves via useInfiniteFeed above -
    // it's keyed off `tab`/`onlyPinned` already, so switching tabs
    // automatically fetches (and caches) the right list.
    if (tab === 'members') loadMembers();
    if (tab === 'media') loadMedia();
  }, [tab, circle?.id, loadMembers, loadMedia]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const join = async () => {
    const res = await fetch(`/api/circles/${circle.id}/join`, { method: 'POST' });
    const data = await res.json();
    if (res.ok) loadCircle();
    else alert(data.error || 'Failed to join');
  };

  const leave = async () => {
    if (!confirm('Leave this circle?')) return;
    const res = await fetch(`/api/circles/${circle.id}/leave`, { method: 'POST' });
    const data = await res.json();
    if (res.ok) loadCircle();
    else alert(data.error || 'Failed to leave');
  };

  const submitPost = async () => {
    if (!composerText.trim()) return;
    setPosting(true);
    try {
      const res = await fetch(`/api/circles/${circle.id}/posts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: composerText.trim() }),
      });
      if (res.ok) {
        setComposerText('');
        refreshPosts();
      }
    } finally {
      setPosting(false);
    }
  };

  const togglePin = async (postId: number) => {
    const res = await fetch(`/api/circles/${circle.id}/posts/${postId}/pin`, { method: 'POST' });
    if (res.ok) refreshPosts();
  };

  const handleRequest = async (userId: number, action: 'approve' | 'reject') => {
    const res = await fetch(`/api/circles/${circle.id}/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, action }),
    });
    if (res.ok) {
      loadRequests();
      loadCircle();
    }
  };

  const changeRole = async (userId: number, role: string) => {
    const res = await fetch(`/api/circles/${circle.id}/members`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, role }),
    });
    if (res.ok) loadMembers();
    else {
      const d = await res.json();
      alert(d.error || 'Failed to update role');
    }
  };

  const removeMember = async (userId: number, ban = false) => {
    if (!confirm(ban ? 'Ban this member?' : 'Remove this member?')) return;
    const res = await fetch(`/api/circles/${circle.id}/members?userId=${userId}${ban ? '&ban=true' : ''}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      loadMembers();
      loadCircle();
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
        <Header user={user} onLogout={() => { logout(); router.push('/login'); }} />
        <p className="text-center py-10 text-gray-500">Loading circle...</p>
      </div>
    );
  }

  if (!circle) {
    return (
      <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
        <Header user={user} onLogout={() => { logout(); router.push('/login'); }} />
        <p className="text-center py-10 text-gray-500">Circle not found.</p>
      </div>
    );
  }

  const tabs: { key: Tab; label: string }[] = [
    { key: 'posts', label: 'Posts' },
    { key: 'announcements', label: 'Announcements' },
    { key: 'members', label: 'Members' },
    { key: 'media', label: 'Media' },
    { key: 'rules', label: 'Rules' },
    { key: 'about', label: 'About' },
  ];

  return (
    <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
      <Header user={user} onLogout={() => { logout(); router.push('/login'); }} />
      <main className="max-w-4xl mx-auto py-6 px-4">
        <div className="bg-white rounded-lg shadow overflow-hidden mb-4">
          <div
            className="h-40 bg-gradient-to-r from-blue-500 to-indigo-500 bg-cover bg-center"
            style={circle.cover_image_url ? { backgroundImage: `url(${circle.cover_image_url})` } : undefined}
          />
          <div className="p-5">
            <div className="flex items-start justify-between flex-wrap gap-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-blue-50 text-blue-600 capitalize">
                    {circle.type}
                  </span>
                  <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 capitalize">
                    {circle.privacy}
                  </span>
                </div>
                <h1 className="text-xl font-bold text-gray-900">{circle.name}</h1>
                <p className="text-sm text-gray-500 mt-1">
                  {circle.member_count} {circle.member_count === 1 ? 'member' : 'members'} · Created by{' '}
                  {circle.owner_display_name}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {!isMember && circle.myStatus !== 'pending' && (
                  <button onClick={join} className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2 rounded-lg">
                    {circle.privacy === 'public' ? 'Join Circle' : 'Request to Join'}
                  </button>
                )}
                {circle.myStatus === 'pending' && (
                  <span className="text-sm text-amber-600 font-medium px-3 py-2">Request pending</span>
                )}
                {isMember && circle.myRole !== 'owner' && (
                  <button onClick={leave} className="border border-gray-300 text-gray-700 text-sm font-medium px-4 py-2 rounded-lg">
                    Leave
                  </button>
                )}
                <div className="relative">
                  <button
                    onClick={() => setShowCircleMenu((m) => !m)}
                    className="border border-gray-300 text-gray-500 rounded-lg p-2 hover:bg-gray-50"
                    aria-label="More options"
                  >
                    <MoreHorizontal size={18} />
                  </button>
                  {showCircleMenu && (
                    <div className="absolute right-0 top-full mt-1 w-40 bg-white border border-gray-200 rounded-lg shadow-lg z-20">
                      <button
                        onClick={() => { setShowReport(true); setShowCircleMenu(false); }}
                        className="flex items-center gap-2 w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-gray-100"
                      >
                        <Flag size={14} />
                        Report circle
                      </button>
                    </div>
                  )}
                </div>
                {isAdmin && requests.length > 0 && (
                  <span className="text-xs bg-red-100 text-red-700 font-medium px-2 py-1 rounded-full">
                    {requests.length} pending request{requests.length > 1 ? 's' : ''}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="flex gap-1 mb-4 border-b border-gray-200 overflow-x-auto bg-white rounded-t-lg px-2">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-3 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 -mb-px ${
                tab === t.key ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500'
              }`}
            >
              {t.label}
              {t.key === 'members' && isAdmin && requests.length > 0 ? ` (${requests.length})` : ''}
            </button>
          ))}
        </div>

        {!canSeeContent ? (
          <div className="bg-white rounded-lg shadow p-6 text-center text-gray-500 text-sm">
            Join this circle to see its content.
          </div>
        ) : (
          <>
            {(tab === 'posts' || tab === 'announcements') && (
              <div>
                {tab === 'posts' && isMember && (
                  <div className="bg-white rounded-lg shadow p-4 mb-4">
                    <textarea
                      value={composerText}
                      onChange={(e) => setComposerText(e.target.value)}
                      placeholder={`Share something with ${circle.name}...`}
                      rows={3}
                      className="w-full border border-gray-200 rounded-lg p-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <div className="flex justify-end mt-2">
                      <button
                        onClick={submitPost}
                        disabled={posting || !composerText.trim()}
                        className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-medium px-4 py-2 rounded-lg"
                      >
                        {posting ? 'Posting...' : 'Post'}
                      </button>
                    </div>
                  </div>
                )}

                {postsLoading ? (
                  <p className="text-sm text-gray-500">Loading posts...</p>
                ) : posts.length === 0 ? (
                  <p className="text-sm text-gray-500">
                    {tab === 'announcements' ? 'No pinned announcements yet.' : 'No posts yet. Be the first to share!'}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {posts.map((p) => (
                      <div key={p.id} className="bg-white rounded-lg shadow p-4">
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-2">
                            <img
                              src={p.avatar_url || '/placeholder-user.svg'}
                              alt={p.username}
                              className="w-9 h-9 rounded-full object-cover"
                            />
                            <div>
                              <p className="text-sm font-semibold text-gray-900">{p.display_name}</p>
                              <TimeAgo date={p.created_at} />
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {p.is_pinned ? (
                              <span className="text-xs bg-amber-100 text-amber-700 font-medium px-2 py-0.5 rounded-full">
                                📌 Announcement
                              </span>
                            ) : null}
                            {isStaff && (
                              <button
                                onClick={() => togglePin(p.id)}
                                className="text-xs text-blue-600 font-medium"
                              >
                                {p.is_pinned ? 'Unpin' : 'Pin'}
                              </button>
                            )}
                          </div>
                        </div>
                        {p.content && <p className="text-sm text-gray-800 whitespace-pre-wrap">{p.content}</p>}
                        {p.media_url && (
                          <img src={p.media_url} alt="" className="mt-2 rounded-lg max-h-96 w-full object-cover" />
                        )}
                        <div className="flex gap-4 mt-3 pt-3 border-t border-gray-100 text-xs text-gray-500">
                          <span>{p.likes_count} reactions</span>
                          <span>{p.comments_count} comments</span>
                          <span>{p.share_count} shares</span>
                        </div>
                      </div>
                    ))}
                    <div ref={postsSentinelRef} style={{ height: 1 }} />
                    {isFetchingNextPage && (
                      <p className="text-center text-xs text-gray-400 py-2">Loading more…</p>
                    )}
                  </div>
                )}
              </div>
            )}

            {tab === 'members' && (
              <div className="space-y-4">
                {isAdmin && requests.length > 0 && (
                  <div className="bg-white rounded-lg shadow p-4">
                    <h3 className="text-sm font-semibold text-gray-900 mb-3">Join requests</h3>
                    <div className="space-y-2">
                      {requests.map((r) => (
                        <div key={r.user_id} className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <img src={r.avatar_url || '/placeholder-user.svg'} className="w-8 h-8 rounded-full object-cover" alt="" />
                            <span className="text-sm text-gray-800">{r.display_name}</span>
                          </div>
                          <div className="flex gap-2">
                            <button
                              onClick={() => handleRequest(r.user_id, 'approve')}
                              className="text-xs bg-blue-600 text-white px-3 py-1.5 rounded-lg font-medium"
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => handleRequest(r.user_id, 'reject')}
                              className="text-xs border border-gray-300 text-gray-700 px-3 py-1.5 rounded-lg font-medium"
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="bg-white rounded-lg shadow p-4">
                  <h3 className="text-sm font-semibold text-gray-900 mb-3">Members ({members.length})</h3>
                  <div className="space-y-2">
                    {members.map((m) => (
                      <div key={m.user_id} className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <img src={m.avatar_url || '/placeholder-user.svg'} className="w-8 h-8 rounded-full object-cover" alt="" />
                          <div>
                            <p className="text-sm text-gray-800">{m.display_name}</p>
                            <p className="text-xs text-gray-500 capitalize">{m.role}</p>
                          </div>
                        </div>
                        {isAdmin && m.role !== 'owner' && m.user_id !== user?.id && (
                          <div className="flex items-center gap-2">
                            <select
                              value={m.role}
                              onChange={(e) => changeRole(m.user_id, e.target.value)}
                              className="text-xs border border-gray-200 rounded-lg px-2 py-1"
                            >
                              <option value="member">Member</option>
                              <option value="moderator">Moderator</option>
                              {circle.myRole === 'owner' && <option value="admin">Admin</option>}
                            </select>
                            <button
                              onClick={() => removeMember(m.user_id)}
                              className="text-xs text-red-600 font-medium"
                            >
                              Remove
                            </button>
                            <button
                              onClick={() => removeMember(m.user_id, true)}
                              className="text-xs text-red-800 font-medium"
                            >
                              Ban
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'media' && (
              <div className="bg-white rounded-lg shadow p-4">
                {media.length === 0 ? (
                  <p className="text-sm text-gray-500">No photos or videos shared yet.</p>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {media.map((m, i) => (
                      <div key={i} className="aspect-square rounded-lg overflow-hidden bg-gray-100">
                        {m.media_type === 'video' ? (
                          <video src={m.media_url} className="w-full h-full object-cover" />
                        ) : (
                          <img src={m.media_url} alt="" className="w-full h-full object-cover" />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'rules' && (
              <div className="bg-white rounded-lg shadow p-4">
                {(!circle.rules || circle.rules.length === 0) ? (
                  <p className="text-sm text-gray-500">This circle hasn't posted any rules yet.</p>
                ) : (
                  <ol className="list-decimal list-inside space-y-3">
                    {circle.rules.map((r: any, i: number) => (
                      <li key={r.id || i} className="text-sm text-gray-800">
                        <span className="font-medium">{r.title}</span>
                        {r.description && <p className="text-gray-500 text-xs mt-0.5 ml-5">{r.description}</p>}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            )}

            {tab === 'about' && (
              <div className="bg-white rounded-lg shadow p-4 space-y-3 text-sm text-gray-700">
                <p>{circle.description || 'No description yet.'}</p>
                <div className="grid grid-cols-2 gap-3 text-xs text-gray-500 pt-3 border-t border-gray-100">
                  <p>Type: <span className="capitalize font-medium text-gray-700">{circle.type}</span></p>
                  <p>Privacy: <span className="capitalize font-medium text-gray-700">{circle.privacy}</span></p>
                  <p>Members: <span className="font-medium text-gray-700">{circle.member_count}</span></p>
                  <p>Created: <span className="font-medium text-gray-700">{new Date(circle.created_at).toLocaleDateString()}</span></p>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {showReport && (
        <ReportModal targetType="circle" targetId={circle.id} onClose={() => setShowReport(false)} />
      )}
    </div>
  );
}
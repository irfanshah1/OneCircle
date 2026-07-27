'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { Header } from '@/components/Header';
import { Post } from '@/components/Post';
import {
  Loader2,
  BadgeCheck,
  Lock,
  Briefcase,
  GraduationCap,
  School,
  MapPin,
  Home as HomeIcon,
  Heart,
  Link as LinkIcon,
  Cake,
  Languages,
  Calendar,
} from 'lucide-react';

interface ProfileUser {
  id: number;
  username: string;
  display_name: string;
  bio: string | null;
  avatar_url: string | null;
  avatar_position_x: string;
  avatar_position_y: string;
  cover_url: string | null;
  cover_position_x: string;
  cover_position_y: string;
  is_verified: number;
  is_private: number;
  created_at: string;
  posts_count: number;
  friend_count: number;
  follower_count: number;
  following_count: number;
  details: {
    workplace: string | null;
    job_title: string | null;
    college: string | null;
    high_school: string | null;
    current_city: string | null;
    hometown: string | null;
    relationship_status: string | null;
    website: string | null;
    nickname: string | null;
    birthday: string | null;
    birth_year_visible: number;
    gender: string | null;
    custom_gender: string | null;
    languages: string | null;
  } | null;
  viewer: {
    isOwnProfile: boolean;
    isFollowing: boolean;
    friendStatus: 'accepted' | 'incoming_pending' | 'outgoing_pending' | null;
    friendRequestId?: number;
  };
}

const RELATIONSHIP_LABELS: Record<string, string> = {
  single: 'Single',
  in_relationship: 'In a relationship',
  engaged: 'Engaged',
  married: 'Married',
  complicated: "It's complicated",
  separated: 'Separated',
  divorced: 'Divorced',
  widowed: 'Widowed',
  prefer_not_to_say: 'Prefers not to say',
};

export default function ProfilePage() {
  const params = useParams<{ username: string }>();
  const router = useRouter();
  const { user: currentUser, logout, isAuthenticated, loading: authLoading } = useAuth();

  const [profile, setProfile] = useState<ProfileUser | null>(null);
  const [posts, setPosts] = useState<any[]>([]);
  const [restricted, setRestricted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [tab, setTab] = useState<'timeline' | 'about'>('timeline');
  const [actionBusy, setActionBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const authHeaders = useCallback(() => {
    const token = localStorage.getItem('token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, []);

  const fetchProfile = useCallback(async () => {
    setLoading(true);
    setNotFound(false);
    try {
      const res = await fetch(`/api/users/${params.username}`, { headers: authHeaders() });
      if (res.status === 404) {
        setNotFound(true);
        return;
      }
      const data = await res.json();
      setProfile(data);

      const postsRes = await fetch(`/api/users/${params.username}/posts`, {
        headers: authHeaders(),
      });
      if (postsRes.ok) {
        const postsData = await postsRes.json();
        setPosts(postsData.posts || []);
        setRestricted(!!postsData.restricted);
      }
    } catch {
      setError('Failed to load profile');
    } finally {
      setLoading(false);
    }
  }, [params.username, authHeaders]);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      router.push('/login');
      return;
    }
    fetchProfile();
  }, [authLoading, isAuthenticated, router, fetchProfile]);

  const handleReact = async (postId: number, reactionType: string) => {
    const idx = posts.findIndex((p) => p.id === postId);
    if (idx === -1) return;
    const prevReaction = posts[idx].my_reaction;
    const willRemove = prevReaction === reactionType;

    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              my_reaction: willRemove ? null : reactionType,
              likes_count: willRemove
                ? Math.max(0, p.likes_count - 1)
                : prevReaction
                ? p.likes_count
                : p.likes_count + 1,
            }
          : p
      )
    );

    try {
      const res = await fetch(`/api/posts/${postId}/like`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ reactionType }),
      });
      if (!res.ok) throw new Error('failed');
    } catch {
      fetchProfile();
    }
  };

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  const runAction = async (fn: () => Promise<void>) => {
    setActionBusy(true);
    setError(null);
    try {
      await fn();
      await fetchProfile();
    } catch (e: any) {
      setError(e.message || 'Something went wrong');
    } finally {
      setActionBusy(false);
    }
  };

  const sendFriendRequest = () =>
    runAction(async () => {
      const res = await fetch(`/api/users/${profile!.id}/friend-request`, {
        method: 'POST',
        headers: authHeaders(),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'Failed to send friend request');
      }
    });

  const cancelOrUnfriend = (confirmMsg?: string) =>
    runAction(async () => {
      if (confirmMsg && !window.confirm(confirmMsg)) return;
      const res = await fetch(`/api/users/${profile!.id}/friend-request`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error('Failed to update friend status');
    });

  const respondToRequest = (action: 'accept' | 'decline') =>
    runAction(async () => {
      const res = await fetch(`/api/friend-requests/${profile!.viewer.friendRequestId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) throw new Error('Failed to respond to friend request');
    });

  const toggleFollow = () =>
    runAction(async () => {
      const res = await fetch(`/api/users/${profile!.id}/follow`, {
        method: 'POST',
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error('Failed to update follow status');
    });

  if (authLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--oc-paper)' }}>
        <Loader2 className="w-8 h-8 animate-spin" style={{ color: 'var(--oc-violet)' }} />
      </div>
    );
  }

  if (notFound || !profile) {
    return (
      <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
        <Header user={currentUser} onLogout={handleLogout} />
        <main className="max-w-2xl mx-auto px-4 py-16 text-center">
          <p className="oc-muted">That profile does not exist.</p>
        </main>
      </div>
    );
  }

  const { viewer } = profile;
  const joined = new Date(profile.created_at).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
      <Header user={currentUser} onLogout={handleLogout} />

      <main className="max-w-2xl mx-auto px-4 py-6">
        {/* Cover + avatar + actions */}
        <section className="oc-card overflow-hidden mb-4">
          <div className="w-full h-28 sm:h-40" style={{ background: 'var(--oc-line)' }}>
            {profile.cover_url ? (
              <img
                src={profile.cover_url}
                alt=""
                className="w-full h-full object-cover"
                style={{
                  objectPosition: `${profile.cover_position_x}% ${profile.cover_position_y}%`,
                }}
              />
            ) : null}
          </div>

          <div className="px-5 pb-5">
            <div className="flex items-end justify-between -mt-10">
              <span
                className="w-20 h-20 rounded-full border-4 overflow-hidden flex items-center justify-center relative flex-shrink-0"
                style={{
                  borderColor: 'var(--oc-paper-raised)',
                  background: 'var(--oc-paper-raised)',
                  zIndex: 10,
                  boxShadow: '0 2px 10px rgba(0,0,0,0.18)',
                }}
              >
                {profile.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt=""
                    className="w-full h-full object-cover"
                    style={{
                      objectPosition: `${profile.avatar_position_x}% ${profile.avatar_position_y}%`,
                    }}
                  />
                ) : (
                  <span className="text-lg font-bold" style={{ color: 'var(--oc-violet)' }}>
                    {profile.display_name?.[0]}
                  </span>
                )}
              </span>

              <div className="flex items-center gap-2 mb-1 flex-wrap justify-end">
                {viewer.isOwnProfile ? (
                  <a href="/settings" className="oc-btn-ghost px-4 py-2 text-sm">
                    Edit profile
                  </a>
                ) : (
                  <>
                    {viewer.friendStatus === 'accepted' && (
                      <button
                        disabled={actionBusy}
                        onClick={() => cancelOrUnfriend(`Remove ${profile.display_name} as a friend?`)}
                        className="oc-btn-ghost px-4 py-2 text-sm"
                      >
                        Friends
                      </button>
                    )}
                    {viewer.friendStatus === 'incoming_pending' && (
                      <>
                        <button
                          disabled={actionBusy}
                          onClick={() => respondToRequest('accept')}
                          className="oc-btn-primary px-4 py-2 text-sm"
                        >
                          Accept request
                        </button>
                        <button
                          disabled={actionBusy}
                          onClick={() => respondToRequest('decline')}
                          className="oc-btn-ghost px-4 py-2 text-sm"
                        >
                          Decline
                        </button>
                      </>
                    )}
                    {viewer.friendStatus === 'outgoing_pending' && (
                      <button
                        disabled={actionBusy}
                        onClick={() => cancelOrUnfriend()}
                        className="oc-btn-ghost px-4 py-2 text-sm"
                      >
                        Cancel request
                      </button>
                    )}
                    {!viewer.friendStatus && (
                      <button
                        disabled={actionBusy}
                        onClick={sendFriendRequest}
                        className="oc-btn-primary px-4 py-2 text-sm"
                      >
                        Add friend
                      </button>
                    )}
                    <button
                      disabled={actionBusy}
                      onClick={toggleFollow}
                      className={`${viewer.isFollowing ? 'oc-btn-ghost' : 'oc-btn-primary'} px-4 py-2 text-sm`}
                    >
                      {viewer.isFollowing ? 'Following' : 'Follow'}
                    </button>
                  </>
                )}
              </div>
            </div>

            <h1 className="font-display text-xl font-semibold mt-3 flex items-center gap-1.5" style={{ color: 'var(--oc-ink)' }}>
              {profile.display_name}
              {!!profile.is_verified && (
                <BadgeCheck size={18} style={{ color: 'var(--oc-violet)' }} aria-label="Verified account" />
              )}
              {!!profile.is_private && <Lock size={15} className="oc-muted" aria-label="Private account" />}
            </h1>
            <p className="oc-muted text-sm">@{profile.username}</p>

            {profile.bio && <p className="mt-2 leading-relaxed">{profile.bio}</p>}

            <div className="flex gap-4 mt-3 text-sm">
              <span><strong>{profile.following_count}</strong> <span className="oc-muted">Following</span></span>
              <span><strong>{profile.follower_count}</strong> <span className="oc-muted">Followers</span></span>
              <span><strong>{profile.friend_count}</strong> <span className="oc-muted">Friends</span></span>
            </div>
          </div>
        </section>

        {error && (
          <div className="oc-card p-3 mb-4 text-sm" style={{ borderColor: 'var(--oc-danger)', color: 'var(--oc-danger)' }}>
            {error}
          </div>
        )}

        {/* Sub-nav */}
        <nav aria-label="Profile sections" className="flex gap-1 overflow-x-auto mb-4 text-sm">
          <button
            onClick={() => setTab('timeline')}
            className={`${tab === 'timeline' ? 'oc-btn-primary' : 'oc-btn-ghost'} px-3.5 py-1.5 whitespace-nowrap`}
          >
            Timeline
          </button>
          <button
            onClick={() => setTab('about')}
            className={`${tab === 'about' ? 'oc-btn-primary' : 'oc-btn-ghost'} px-3.5 py-1.5 whitespace-nowrap`}
          >
            About
          </button>
        </nav>

        {tab === 'about' && (
          <section className="oc-card p-5 mb-4">
            <h2 className="font-display font-semibold mb-3">Intro</h2>
            {profile.details?.nickname && (
              <p className="text-sm oc-muted mb-2">
                Also known as <strong>{profile.details.nickname}</strong>
              </p>
            )}
            <ul className="space-y-2 text-sm">
              {(profile.details?.job_title || profile.details?.workplace) && (
                <li className="flex items-center gap-2">
                  <Briefcase size={16} className="oc-muted" />
                  {profile.details.job_title ? `${profile.details.job_title} at ` : 'Works at '}
                  <strong>{profile.details.workplace || '—'}</strong>
                </li>
              )}
              {profile.details?.college && (
                <li className="flex items-center gap-2">
                  <GraduationCap size={16} className="oc-muted" /> Studied at <strong>{profile.details.college}</strong>
                </li>
              )}
              {profile.details?.high_school && (
                <li className="flex items-center gap-2">
                  <School size={16} className="oc-muted" /> Went to <strong>{profile.details.high_school}</strong>
                </li>
              )}
              {profile.details?.current_city && (
                <li className="flex items-center gap-2">
                  <MapPin size={16} className="oc-muted" /> Lives in <strong>{profile.details.current_city}</strong>
                </li>
              )}
              {profile.details?.hometown && (
                <li className="flex items-center gap-2">
                  <HomeIcon size={16} className="oc-muted" /> From <strong>{profile.details.hometown}</strong>
                </li>
              )}
              {profile.details?.relationship_status && (
                <li className="flex items-center gap-2">
                  <Heart size={16} className="oc-muted" />
                  <strong>{RELATIONSHIP_LABELS[profile.details.relationship_status] || profile.details.relationship_status}</strong>
                </li>
              )}
              {profile.details?.website && (
                <li className="flex items-center gap-2">
                  <LinkIcon size={16} className="oc-muted" />
                  <a
                    href={profile.details.website}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="hover:underline"
                    style={{ color: 'var(--oc-violet)' }}
                  >
                    {profile.details.website}
                  </a>
                </li>
              )}
              {profile.details?.birthday && (
                <li className="flex items-center gap-2">
                  <Cake size={16} className="oc-muted" />
                  {new Date(profile.details.birthday).toLocaleDateString(undefined, {
                    month: 'long',
                    day: 'numeric',
                    year: profile.details.birth_year_visible ? 'numeric' : undefined,
                  })}
                </li>
              )}
              {profile.details?.languages && (
                <li className="flex items-center gap-2">
                  <Languages size={16} className="oc-muted" /> {profile.details.languages}
                </li>
              )}
              <li className="flex items-center gap-2">
                <Calendar size={16} className="oc-muted" /> Joined <strong>{joined}</strong>
              </li>
            </ul>
          </section>
        )}

        {tab === 'timeline' &&
          (restricted ? (
            <div className="oc-card p-8 text-center">
              <Lock size={32} className="oc-muted mx-auto mb-2" />
              <p className="font-medium mb-1">This account is private</p>
              <p className="oc-muted text-sm">
                Be friends with {profile.display_name} to see their photos and posts.
              </p>
            </div>
          ) : posts.length === 0 ? (
            <div className="oc-card p-8 text-center oc-muted">
              {viewer.isOwnProfile
                ? "You haven't posted anything yet."
                : `${profile.display_name} hasn't posted anything yet.`}
            </div>
          ) : (
            posts.map((post) => (
              <Post
                key={post.id}
                id={post.id}
                content={post.content}
                mediaUrl={post.media_url}
                extraMedia={post.extra_media}
                username={post.username}
                displayName={post.display_name}
                userAvatar={post.avatar_url}
                likesCount={post.likes_count || 0}
                commentsCount={post.comments_count || 0}
                createdAt={post.created_at}
                myReaction={post.my_reaction}
                onReact={(type) => handleReact(post.id, type)}
              />
            ))
          ))}
      </main>
    </div>
  );
}

'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { useSWRLite, invalidateSWRCache, primeSWRCache } from '@/hooks/useSWRLite';
import { useInfiniteFeed, useLoadMoreSentinel } from '@/hooks/useInfiniteFeed';
import { useQueryClient } from '@tanstack/react-query';
import { Header } from '@/components/Header';
import { Post } from '@/components/Post';
import { ProfileEditModal } from '@/components/ProfileEditModal';
import { PostComposer } from '@/components/PostComposer';
import { useActiveStatus, sortByRecentActivity, useActiveStatusPolling } from '@/lib/activeStatus';
import { chatFetch } from '@/lib/chatDevice';
import {
  BadgeCheck, Lock, Briefcase, GraduationCap, School, MapPin,
  Home as HomeIcon, Heart, Link as LinkIcon, Cake, Languages, Calendar,
  Users as UsersIcon, Image as ImageIcon, UserPlus, UserCheck, UserX,
  MessageCircle, Flag, ChevronDown, MoreHorizontal, ShieldOff, Camera,
  BookOpen, UserCircle2, Plus,
} from 'lucide-react';
import { ProfileSkeleton } from '@/components/skeletons/ProfileSkeleton';
import { Skeleton } from '@/components/Skeleton';
import { ReportModal } from '@/components/ReportModal';
import { FormattedText } from '@/lib/richText';
import { QuickPhotoEditor } from '@/components/QuickPhotoEditor';
import { StoryComposer } from '@/components/StoryComposer';
import { StoryViewer, type StoryGroup } from '@/components/StoryViewer';

const RELATIONSHIP_LABELS: Record<string, string> = {
  single: 'Single', in_relationship: 'In a relationship', engaged: 'Engaged', married: 'Married',
  complicated: "It's complicated", separated: 'Separated', divorced: 'Divorced', widowed: 'Widowed',
  prefer_not_to_say: 'Prefers not to say',
};

const MONTH_ABBR = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

// Formats a start/end month-year pair into a short human range, e.g.
// "Jan 2022 - Present", "2015 - 2019", or just "2022" for a start-only
// entry with no end date recorded yet.
function formatDateRange(
  startMonth: number | null | undefined,
  startYear: number | null | undefined,
  endMonth: number | null | undefined,
  endYear: number | null | undefined,
  current: boolean | number | null | undefined
): string | null {
  const fmt = (m: number | null | undefined, y: number | null | undefined) =>
    y ? (m ? `${MONTH_ABBR[m - 1]} ${y}` : `${y}`) : null;
  const start = fmt(startMonth, startYear);
  if (!start) return null;
  const end = current ? 'Present' : fmt(endMonth, endYear);
  return end ? `${start} - ${end}` : start;
}

const PLATFORM_LABELS: Record<string, string> = {
  x_twitter: 'X (Twitter)', instagram: 'Instagram', youtube: 'YouTube', linkedin: 'LinkedIn',
  tiktok: 'TikTok', github: 'GitHub', facebook: 'Facebook', website: 'Website', other: 'Link',
};

type TabKey = 'timeline' | 'photos' | 'friends';

function FriendGridItem({ f }: { f: any }) {
  const { online } = useActiveStatus(f.last_active_at);
  return (
    <Link
      href={`/profile/${f.username}`}
      prefetch
      className="oc-card p-3 flex items-center gap-2.5 hover:opacity-90 transition-opacity"
    >
      <span className="relative w-10 h-10 flex-shrink-0">
        <span className="w-10 h-10 rounded-full overflow-hidden flex items-center justify-center block" style={{ background: 'var(--oc-line)' }}>
          <img
            src={f.avatar_url || '/placeholder-user.svg'}
            alt=""
            className="w-full h-full object-cover"
            style={{ objectPosition: `${f.avatar_position_x ?? 50}% ${f.avatar_position_y ?? 50}%` }}
          />
        </span>
        {online && (
          <span
            className="absolute bottom-0 right-0 w-3 h-3 rounded-full"
            style={{ background: 'var(--oc-teal)', border: '2px solid var(--oc-paper-raised)' }}
            aria-label="Active now"
          />
        )}
      </span>
      <span className="min-w-0">
        <span className="block font-medium truncate flex items-center gap-1">
          {f.display_name}
          {!!f.is_verified && <BadgeCheck size={12} style={{ color: 'var(--oc-violet)' }} />}
        </span>
        <span className="block oc-muted text-xs truncate">@{f.username}</span>
      </span>
    </Link>
  );
}

// Small "click outside to close" dropdown, shared by the Friends button and
// the profile "..." menu below. Facebook doesn't use window.confirm() for
// either of these - the dropdown itself, with an explicit destructive-styled
// item, is the confirmation - so this replaces the old confirm() popups.
function ActionDropdown({
  trigger,
  children,
  align = 'left',
}: {
  trigger: (opts: { open: boolean; toggle: () => void }) => React.ReactNode;
  children: (close: () => void) => React.ReactNode;
  align?: 'left' | 'right';
}) {
  const [open, setOpen] = useState(false);
  const ref = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      {trigger({ open, toggle: () => setOpen((o) => !o) })}
      {open && (
        <div
          role="menu"
          className={`absolute top-full mt-2 ${align === 'right' ? 'right-0' : 'left-0'} w-56 oc-card p-1.5 z-30 shadow-lg`}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

const dropdownItemClass =
  'flex items-center gap-2.5 w-full px-3 py-2 rounded-lg text-sm font-medium text-left transition-colors hover:bg-black/5';

export default function ProfilePage() {
  const params = useParams<{ username: string }>();
  const router = useRouter();
  const { user: currentUser, logout, isAuthenticated, loading: authLoading, refreshUser } = useAuth();

  const [tab, setTab] = useState<TabKey>('timeline');
  const [actionBusy, setActionBusy] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [messageBusy, setMessageBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [showAvatarEditor, setShowAvatarEditor] = useState(false);
  const [showCoverEditor, setShowCoverEditor] = useState(false);
  const [showAvatarLightbox, setShowAvatarLightbox] = useState(false);
  const [showStoryComposer, setShowStoryComposer] = useState(false);
  const [viewingStory, setViewingStory] = useState(false);

  // The session lives in the httpOnly cookie and is attached automatically -
  // this used to also send an Authorization header built from a localStorage
  // 'token' that nothing writes anymore. Left in, a stale value from a
  // different account could silently hijack every request here (wrong
  // friend status, wrong edit permissions, "self profile locked", etc).
  const authHeaders = useCallback((): Record<string, string> => ({}), []);

  // Keyed by viewer AND the profile being viewed: this response embeds
  // viewer-specific fields (friend status, isOwner, canMessage, block
  // state). Keying only by username would let one account's cached "am I
  // friends with this person / do I own this profile" view flash up for a
  // different account that opens the same profile URL in the same browser.
  const profileKey = currentUser && params.username ? `profile:${currentUser.id}:${params.username}` : null;
  const {
    data: profile,
    loading: profileLoading,
    error: profileFetchError,
    refresh: refreshProfile,
    mutate: mutateProfile,
  } = useSWRLite<any>(
    isAuthenticated ? profileKey : null,
    useCallback(async () => {
      const res = await fetch(`/api/users/${params.username}`, { headers: authHeaders() });
      if (res.status === 404) return { __notFound: true };
      if (res.status === 403) {
        const body = await res.json().catch(() => ({}));
        if (body.code === 'NOT_AVAILABLE') return { __notAvailable: true };
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        console.error(`Profile fetch failed (${res.status}):`, body);
        const msg = body.detail || body.error || `status ${res.status}`;
        throw new Error(body.code ? `${msg} (${body.code})` : msg);
      }
      return res.json();
    }, [params.username, authHeaders])
  );

  const { online: profileOnline, label: profileActiveLabel } = useActiveStatus(profile?.last_active_at);

  const queryClient = useQueryClient();
  // Same shared cursor-pagination hook the global feed and circle feed use
  // - this also fixes a real bug where a profile's timeline silently
  // stopped at the first 10 posts (the old fetch never re-ran with an
  // offset, so scrolling further just showed nothing more).
  const {
    posts: timelinePosts,
    restricted,
    isLoading: postsLoading,
    isFetchingNextPage: postsFetchingNextPage,
    fetchNextPage: fetchNextPostsPage,
    hasNextPage: hasNextPostsPage,
  } = useInfiniteFeed({
    queryKey: ['feed', 'profile', profile?.id] as const,
    url: profile?.id ? `/api/users/${profile.id}/posts` : '',
    enabled: !!profile?.id,
  });
  const loadMoreProfilePosts = useCallback(() => {
    if (hasNextPostsPage && !postsFetchingNextPage) fetchNextPostsPage();
  }, [hasNextPostsPage, postsFetchingNextPage, fetchNextPostsPage]);
  const profilePostsSentinelRef = useLoadMoreSentinel(loadMoreProfilePosts, !!hasNextPostsPage);
  const refreshPosts = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['feed', 'profile', profile?.id] });
  }, [queryClient, profile?.id]);
  const mutatePosts = useCallback(
    (updater: (prev: any[]) => any[]) => {
      queryClient.setQueryData(['feed', 'profile', profile?.id], (existing: any) => {
        if (!existing) return existing;
        const flat = existing.pages.flatMap((p: any) => p.posts);
        const updated = updater(flat);
        let cursor = 0;
        const pages = existing.pages.map((p: any) => {
          const slice = updated.slice(cursor, cursor + p.posts.length);
          cursor += p.posts.length;
          return { ...p, posts: slice };
        });
        return { ...existing, pages };
      });
    },
    [queryClient, profile?.id]
  );

  // Photos/friends previews live in the left sidebar on every tab (Facebook
  // shows them there regardless of which tab is active), so both are fetched
  // as soon as we have a profile id rather than gated to their own tab.
  const photosKey = profile?.id ? `photos:${profile.id}` : null;
  const { data: photosData, loading: photosLoading } = useSWRLite<any>(
    photosKey,
    useCallback(async () => {
      const res = await fetch(`/api/users/${profile.id}/photos`, { headers: authHeaders() });
      if (!res.ok) return { photos: [], restricted: false };
      return res.json();
    }, [profile?.id, authHeaders])
  );

  const friendsKey = profile?.id ? `friends:${profile.id}` : null;
  const { data: friendsData, loading: friendsLoading, refresh: refreshFriendsList } = useSWRLite<any>(
    friendsKey,
    useCallback(async () => {
      const res = await fetch(`/api/users/${profile.id}/friends`, { headers: authHeaders() });
      if (!res.ok) return { friends: [], restricted: false };
      return res.json();
    }, [profile?.id, authHeaders])
  );

  // The stories endpoint already scopes results to "me + accepted friends",
  // so reusing it here for the profile's story ring/viewer gets the same
  // privacy behaviour as the feed's StoriesTray for free - no separate
  // per-profile privacy check needed.
  const { data: storyGroups, refresh: refreshStories } = useSWRLite<StoryGroup[]>(
    isAuthenticated ? 'stories:all' : null,
    useCallback(async () => {
      const res = await fetch('/api/stories');
      if (!res.ok) return [];
      return res.json();
    }, [])
  );
  const profileStoryGroup = profile?.id ? storyGroups?.find((g) => g.user_id === profile.id) || null : null;

  // Active status isn't push-based (no websocket/live channel), so this
  // joins the app-wide polling clock: the profile being viewed silently
  // re-fetches, keeping the "Active now" dot/label current without the
  // visitor having to reload the page. refreshFriendsList() is a no-op
  // whenever the friends tab isn't the active key, so no extra guard needed.
  useActiveStatusPolling(() => {
    refreshProfile();
    refreshFriendsList();
    refreshStories();
  });

  const posts = timelinePosts;

  const handleReact = async (postId: number, reactionType: string) => {
    const idx = posts.findIndex((p: any) => p.id === postId);
    if (idx === -1) return;
    const prevReaction = posts[idx].my_reaction;
    const willRemove = prevReaction === reactionType;

    mutatePosts((prev: any[]) =>
      prev.map((p: any) =>
        p.id === postId
          ? {
              ...p,
              my_reaction: willRemove ? null : reactionType,
              likes_count: willRemove ? Math.max(0, p.likes_count - 1) : prevReaction ? p.likes_count : p.likes_count + 1,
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
      refreshPosts();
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
      invalidateSWRCache(`profile:${params.username}`);
      await refreshProfile();
    } catch (e: any) {
      setError(e.message || 'Something went wrong');
    } finally {
      setActionBusy(false);
    }
  };

  const sendFriendRequest = () =>
    runAction(async () => {
      const res = await fetch(`/api/users/${profile!.id}/friend-request`, { method: 'POST', headers: authHeaders() });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'Failed to send friend request');
      }
    });

  const cancelOrUnfriend = () =>
    runAction(async () => {
      const res = await fetch(`/api/users/${profile!.id}/friend-request`, { method: 'DELETE', headers: authHeaders() });
      if (!res.ok) throw new Error('Failed to update friend status');
    });

  // Blocking from the profile ("OneCircle" block) is the full block - it
  // hides the profile and its posts in both directions, not just chat.
  // After it succeeds there's nothing left this viewer is allowed to see,
  // so send them back to the feed instead of leaving them on a profile
  // that would otherwise 403 on refresh.
  const blockFromProfile = () =>
    runAction(async () => {
      if (!window.confirm(`Block ${profile!.display_name}? They won't be able to see your profile, posts, or message you.`)) return;
      const res = await fetch(`/api/users/${profile!.id}/block`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ scope: 'full' }),
      });
      if (!res.ok) throw new Error('Failed to block user');
      router.push('/');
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
      const res = await fetch(`/api/users/${profile!.id}/follow`, { method: 'POST', headers: authHeaders() });
      if (!res.ok) throw new Error('Failed to update follow status');
    });

  // Friends land straight in the recipient's normal inbox; a message from a
  // non-friend (allowed via "everyone" / "friends of friends") files into
  // their Message requests tab instead - either way, we just open the
  // resulting thread here. Uses chatFetch (not the plain authHeaders() fetch
  // used elsewhere on this page) so the request carries the same
  // X-Device-Id the messages page trusts - otherwise /api/conversations
  // sees no device id, treats it as untrusted, and wrongly asks for the
  // chat PIN again even though this device already passed it.
  const handleMessage = async () => {
    setMessageBusy(true);
    setError(null);
    try {
      const { res, pinRequired } = await chatFetch('/api/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: profile!.id }),
      });
      if (pinRequired) {
        // Genuinely untrusted device (e.g. first time) - let the messages
        // page's own PinGate prompt for the PIN, then land on the thread.
        router.push(`/messages?startConversationWith=${profile!.id}`);
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to start conversation');
      router.push(`/messages/${data.conversationId}`);
    } catch (e: any) {
      setError(e.message || 'Something went wrong');
      setMessageBusy(false);
    }
  };

  // First-ever load (no cache yet) -> skeleton. Every later visit renders
  // cached data instantly while this silently revalidates in the background.
  if (authLoading || (profileLoading && !profile)) {
    return <ProfileSkeleton user={currentUser} onLogout={handleLogout} />;
  }

  if (!authLoading && !isAuthenticated) {
    router.push('/login');
    return null;
  }

  if (profile?.__notFound || profile?.__notAvailable || profileFetchError || !profile) {
    const isRealNotFound = profile?.__notFound === true;
    const isNotAvailable = profile?.__notAvailable === true;
    return (
      <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
        <Header user={currentUser} onLogout={handleLogout} />
        <main className="max-w-2xl mx-auto px-4 py-16 text-center">
          <p className="oc-muted">
            {isNotAvailable
              ? 'Person is not available for you.'
              : isRealNotFound
                ? 'That profile does not exist.'
                : `Couldn't load this profile: ${profileFetchError || 'unknown error'}`}
          </p>
          {!isRealNotFound && !isNotAvailable && (
            <button onClick={() => refreshProfile()} className="oc-btn-ghost px-4 py-2 text-sm mt-4">
              Try again
            </button>
          )}
        </main>
      </div>
    );
  }

  const { viewer } = profile;
  const joined = new Date(profile.created_at).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const wholeProfileRestricted = !!profile.restricted && !viewer.isOwnProfile;

  return (
    <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
      <Header user={currentUser} onLogout={handleLogout} />

      <main className="max-w-5xl mx-auto px-4 py-6">
        {/* Cover + avatar + actions + sub-nav, Facebook-style */}
        <section className="oc-card overflow-hidden mb-4">
          <div
            className="w-full h-56 sm:h-72 md:h-96 relative group/cover"
            style={{ background: 'var(--oc-line)' }}
          >
            <img
              src={profile.cover_url || '/default-cover.svg'}
              alt=""
              onClick={viewer.isOwnProfile ? () => setShowCoverEditor(true) : undefined}
              className={`w-full h-full object-cover ${viewer.isOwnProfile ? 'cursor-pointer' : ''}`}
              style={
                profile.cover_url
                  ? { objectPosition: `${profile.cover_position_x ?? 50}% ${profile.cover_position_y ?? 35}%` }
                  : undefined
              }
            />
            {viewer.isOwnProfile && (
              <button
                type="button"
                onClick={() => setShowCoverEditor(true)}
                className="absolute bottom-3 right-3 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold shadow-md transition-opacity opacity-90 sm:opacity-0 sm:group-hover/cover:opacity-100"
                style={{ background: 'var(--oc-paper-raised)', color: 'var(--oc-ink)' }}
              >
                <Camera size={13} /> Edit cover photo
              </button>
            )}
          </div>

          <div className="px-5 pb-5">
            <div className="flex items-end justify-between -mt-16 sm:-mt-20">
              <ActionDropdown
                trigger={({ toggle }) => (
                  <button
                    type="button"
                    onClick={toggle}
                    aria-label="Profile picture options"
                    className="relative flex-shrink-0 block"
                  >
                    <span
                      className={
                        profileStoryGroup
                          ? profileStoryGroup.has_unseen
                            ? 'oc-orbit-ring w-32 h-32 sm:w-40 sm:h-40'
                            : 'oc-orbit-ring oc-orbit-ring--seen w-32 h-32 sm:w-40 sm:h-40'
                          : 'block w-32 h-32 sm:w-40 sm:h-40'
                      }
                    >
                      <span className={profileStoryGroup ? 'oc-orbit-inner block w-full h-full' : 'block w-full h-full'}>
                        <span
                          className="w-full h-full rounded-full border-4 overflow-hidden flex items-center justify-center relative"
                          style={{ borderColor: 'var(--oc-paper-raised)', background: 'var(--oc-paper-raised)', zIndex: 10, boxShadow: '0 2px 10px rgba(0,0,0,0.18)' }}
                        >
                          <img
                            src={profile.avatar_url || '/placeholder-user.svg'}
                            alt=""
                            className="w-full h-full object-cover"
                            style={profile.avatar_url ? { objectPosition: `${profile.avatar_position_x ?? 50}% ${profile.avatar_position_y ?? 50}%` } : undefined}
                          />
                          {profileOnline && (
                            <span
                              className="absolute bottom-1 right-1 w-4 h-4 rounded-full"
                              style={{ background: 'var(--oc-teal)', border: '2.5px solid var(--oc-paper-raised)', zIndex: 11 }}
                              aria-label="Active now"
                            />
                          )}
                        </span>
                      </span>
                    </span>
                    {viewer.isOwnProfile && (
                      <span
                        className="pointer-events-none absolute bottom-1.5 right-1.5 w-8 h-8 rounded-full flex items-center justify-center border-2"
                        style={{ background: 'var(--oc-paper-raised)', borderColor: 'var(--oc-paper-raised)', zIndex: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.25)' }}
                      >
                        <Camera size={14} style={{ color: 'var(--oc-ink)' }} />
                      </span>
                    )}
                  </button>
                )}
              >
                {(close) => (
                  <>
                    {profileStoryGroup && (
                      <button
                        onClick={() => {
                          close();
                          setViewingStory(true);
                        }}
                        className={dropdownItemClass}
                        role="menuitem"
                      >
                        <BookOpen size={15} /> View story
                      </button>
                    )}
                    <button
                      onClick={() => {
                        close();
                        setShowAvatarLightbox(true);
                      }}
                      className={dropdownItemClass}
                      role="menuitem"
                    >
                      <UserCircle2 size={15} /> See profile picture
                    </button>
                    {viewer.isOwnProfile && (
                      <button
                        onClick={() => {
                          close();
                          setShowAvatarEditor(true);
                        }}
                        className={dropdownItemClass}
                        role="menuitem"
                      >
                        <ImageIcon size={15} /> Choose profile picture
                      </button>
                    )}
                  </>
                )}
              </ActionDropdown>

              <div className="flex items-center gap-2 mb-1 flex-wrap justify-end">
                {viewer.isOwnProfile ? (
                  <>
                    <button
                      onClick={() => setShowStoryComposer(true)}
                      className="oc-btn-ghost px-4 py-2 text-sm flex items-center gap-1.5"
                    >
                      <Plus size={14} /> Add to story
                    </button>
                    <button onClick={() => setEditOpen(true)} className="oc-btn-ghost px-4 py-2 text-sm">
                      Edit profile
                    </button>
                    <Link href="/settings" className="oc-btn-ghost px-4 py-2 text-sm">
                      Settings
                    </Link>
                  </>
                ) : (
                  <>
                    {viewer.friendStatus === 'accepted' && (
                      <ActionDropdown
                        trigger={({ open, toggle }) => (
                          <button
                            disabled={actionBusy}
                            onClick={toggle}
                            aria-expanded={open}
                            className="oc-btn-ghost px-4 py-2 text-sm flex items-center gap-1.5"
                          >
                            <UserCheck size={14} /> Friends <ChevronDown size={14} />
                          </button>
                        )}
                      >
                        {(close) => (
                          <button
                            disabled={actionBusy}
                            onClick={() => {
                              close();
                              cancelOrUnfriend();
                            }}
                            className={`${dropdownItemClass} text-red-600`}
                            role="menuitem"
                          >
                            <UserX size={15} /> Unfriend
                          </button>
                        )}
                      </ActionDropdown>
                    )}
                    {viewer.friendStatus === 'incoming_pending' && (
                      <>
                        <button disabled={actionBusy} onClick={() => respondToRequest('accept')} className="oc-btn-primary px-4 py-2 text-sm">Accept request</button>
                        <button disabled={actionBusy} onClick={() => respondToRequest('decline')} className="oc-btn-ghost px-4 py-2 text-sm">Decline</button>
                      </>
                    )}
                    {viewer.friendStatus === 'outgoing_pending' && (
                      <button disabled={actionBusy} onClick={() => cancelOrUnfriend()} className="oc-btn-ghost px-4 py-2 text-sm">Cancel request</button>
                    )}
                    {!viewer.friendStatus && viewer.canSendFriendRequest && (
                      <button disabled={actionBusy} onClick={sendFriendRequest} className="oc-btn-primary px-4 py-2 text-sm flex items-center gap-1.5">
                        <UserPlus size={14} /> Add friend
                      </button>
                    )}
                    {viewer.canShowFollowButton && (
                      <button disabled={actionBusy} onClick={toggleFollow} className={`${viewer.isFollowing ? 'oc-btn-ghost' : 'oc-btn-primary'} px-4 py-2 text-sm`}>
                        {viewer.isFollowing ? 'Following' : 'Follow'}
                      </button>
                    )}
                    {viewer.canMessage && (
                      <button disabled={messageBusy} onClick={handleMessage} className="oc-btn-ghost px-4 py-2 text-sm flex items-center gap-1.5">
                        <MessageCircle size={14} /> Message
                      </button>
                    )}
                    <ActionDropdown
                      align="right"
                      trigger={({ open, toggle }) => (
                        <button
                          disabled={actionBusy}
                          onClick={toggle}
                          aria-expanded={open}
                          aria-label="More options"
                          className="oc-btn-ghost px-2.5 py-2 text-sm"
                        >
                          <MoreHorizontal size={16} />
                        </button>
                      )}
                    >
                      {(close) => (
                        <>
                          <button
                            onClick={() => {
                              close();
                              setShowReport(true);
                            }}
                            className={dropdownItemClass}
                            role="menuitem"
                          >
                            <Flag size={15} /> Report profile
                          </button>
                          <button
                            disabled={actionBusy}
                            onClick={() => {
                              close();
                              blockFromProfile();
                            }}
                            className={`${dropdownItemClass} text-red-600`}
                            role="menuitem"
                          >
                            <ShieldOff size={15} /> Block
                          </button>
                        </>
                      )}
                    </ActionDropdown>
                  </>
                )}
              </div>

              {showReport && (
                <ReportModal targetType="user" targetId={profile.id} onClose={() => setShowReport(false)} />
              )}

              {showAvatarLightbox && (
                <div
                  className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4"
                  onClick={() => setShowAvatarLightbox(false)}
                >
                  <img
                    src={profile.avatar_url || '/placeholder-user.svg'}
                    alt=""
                    className="max-w-full max-h-[85vh] rounded-lg object-contain"
                    onClick={(e) => e.stopPropagation()}
                  />
                </div>
              )}

              {showAvatarEditor && (
                <QuickPhotoEditor
                  kind="avatar"
                  userId={profile.id}
                  authHeaders={authHeaders}
                  initialUrl={profile.avatar_url}
                  initialPosX={Number(profile.avatar_position_x ?? 50)}
                  initialPosY={Number(profile.avatar_position_y ?? 50)}
                  onClose={() => setShowAvatarEditor(false)}
                  onSaved={() => {
                    invalidateSWRCache(`profile:${params.username}`);
                    refreshProfile();
                    refreshUser();
                  }}
                />
              )}

              {showCoverEditor && (
                <QuickPhotoEditor
                  kind="cover"
                  userId={profile.id}
                  authHeaders={authHeaders}
                  initialUrl={profile.cover_url}
                  initialPosX={Number(profile.cover_position_x ?? 50)}
                  initialPosY={Number(profile.cover_position_y ?? 35)}
                  onClose={() => setShowCoverEditor(false)}
                  onSaved={() => {
                    invalidateSWRCache(`profile:${params.username}`);
                    refreshProfile();
                  }}
                />
              )}

              {showStoryComposer && (
                <StoryComposer
                  onClose={() => setShowStoryComposer(false)}
                  onPosted={refreshStories}
                />
              )}

              {viewingStory && profileStoryGroup && (
                <StoryViewer
                  groups={[profileStoryGroup]}
                  currentUserId={currentUser?.id || 0}
                  onClose={() => setViewingStory(false)}
                  onGroupsChange={(next) => {
                    // Keep the shared stories cache (used by StoriesTray too)
                    // in sync with any view/react/delete made from here.
                    if (!storyGroups) return;
                    const updated = next[0];
                    primeSWRCache(
                      'stories:all',
                      updated ? storyGroups.map((g) => (g.user_id === updated.user_id ? updated : g)) : storyGroups
                    );
                    refreshStories();
                  }}
                />
              )}
            </div>

            <h1 className="font-display text-xl font-semibold mt-3 flex items-center gap-1.5" style={{ color: 'var(--oc-ink)' }}>
              {profile.display_name}
              {!!profile.is_verified && <BadgeCheck size={18} style={{ color: 'var(--oc-violet)' }} aria-label="Verified account" />}
              {!!profile.is_private && <Lock size={15} className="oc-muted" aria-label="Private account" />}
            </h1>
            <p className="oc-muted text-sm">@{profile.username}</p>
            {profileActiveLabel && (
              <p className="text-sm font-medium" style={{ color: profileOnline ? 'var(--oc-teal)' : 'var(--oc-ink-muted)' }}>
                {profileActiveLabel}
              </p>
            )}

            <div className="flex gap-4 mt-3 text-sm">
              <span><strong>{profile.following_count}</strong> <span className="oc-muted">Following</span></span>
              <span><strong>{profile.follower_count}</strong> <span className="oc-muted">Followers</span></span>
              <span><strong>{profile.friend_count}</strong> <span className="oc-muted">Friends</span></span>
            </div>

            {!wholeProfileRestricted && (
              <nav aria-label="Profile sections" className="flex gap-1 overflow-x-auto mt-4 pt-3 text-sm" style={{ borderTop: '1px solid var(--oc-line)' }}>
                {(['timeline', 'photos', 'friends'] as TabKey[]).map((t) => (
                  <button
                    key={t}
                    onClick={() => setTab(t)}
                    className={`${tab === t ? 'oc-btn-primary' : 'oc-btn-ghost'} px-3.5 py-1.5 whitespace-nowrap capitalize`}
                  >
                    {t === 'timeline' ? 'Posts' : t}
                  </button>
                ))}
              </nav>
            )}
          </div>
        </section>

        {error && (
          <div className="oc-card p-3 mb-4 text-sm" style={{ borderColor: 'var(--oc-danger)', color: 'var(--oc-danger)' }}>{error}</div>
        )}

        {wholeProfileRestricted ? (
          <div className="oc-card p-8 text-center">
            <Lock size={32} className="oc-muted mx-auto mb-2" />
            <p className="font-medium mb-1">This account is private</p>
            <p className="oc-muted text-sm">Be friends with {profile.display_name} to see their photos and posts.</p>
          </div>
        ) : (
          <div className="flex flex-col lg:flex-row gap-4 items-start">
            {/* Left column: Intro/About is the default, always-visible view - not a tab
                you have to click into, matching how Facebook profiles work. */}
            <aside className="w-full lg:w-[340px] shrink-0 space-y-4 order-2 lg:order-1">
              <section className="oc-card p-5">
                <h2 className="font-display font-semibold mb-3">Intro</h2>
                {profile.bio && (
                  <FormattedText text={profile.bio} className="text-sm leading-relaxed mb-3 whitespace-pre-wrap break-words" />
                )}
                {profile.details?.nickname && (
                  <p className="text-sm oc-muted mb-2">Also known as <strong>{profile.details.nickname}</strong></p>
                )}
                {profile.details?.pronouns && (
                  <p className="text-sm oc-muted mb-2">{profile.details.pronouns}</p>
                )}
                <ul className="space-y-2 text-sm">
                  {(profile.details?.job_title || profile.details?.workplace) && (
                    <li className="flex items-center gap-2">
                      <Briefcase size={16} className="oc-muted shrink-0" />
                      <span>
                        {profile.details.job_title ? `${profile.details.job_title} at ` : 'Works at '}
                        <strong>{profile.details.workplace || '—'}</strong>
                        {formatDateRange(
                          profile.details.workplace_start_month, profile.details.workplace_start_year,
                          profile.details.workplace_end_month, profile.details.workplace_end_year,
                          profile.details.workplace_current
                        ) && (
                          <span className="oc-muted"> · {formatDateRange(
                            profile.details.workplace_start_month, profile.details.workplace_start_year,
                            profile.details.workplace_end_month, profile.details.workplace_end_year,
                            profile.details.workplace_current
                          )}</span>
                        )}
                      </span>
                    </li>
                  )}
                  {profile.details?.university && (
                    <li className="flex items-center gap-2">
                      <GraduationCap size={16} className="oc-muted shrink-0" />
                      <span>
                        {profile.details.university_current ? 'Studies at' : 'Studied at'} <strong>{profile.details.university}</strong>
                        {formatDateRange(
                          profile.details.university_start_month, profile.details.university_start_year,
                          profile.details.university_end_month, profile.details.university_end_year,
                          profile.details.university_current
                        ) && (
                          <span className="oc-muted"> · {formatDateRange(
                            profile.details.university_start_month, profile.details.university_start_year,
                            profile.details.university_end_month, profile.details.university_end_year,
                            profile.details.university_current
                          )}</span>
                        )}
                      </span>
                    </li>
                  )}
                  {profile.details?.college && (
                    <li className="flex items-center gap-2">
                      <GraduationCap size={16} className="oc-muted shrink-0" />
                      <span>
                        {profile.details.college_current ? 'Studies at' : 'College:'} <strong>{profile.details.college}</strong>
                        {formatDateRange(
                          profile.details.college_start_month, profile.details.college_start_year,
                          profile.details.college_end_month, profile.details.college_end_year,
                          profile.details.college_current
                        ) && (
                          <span className="oc-muted"> · {formatDateRange(
                            profile.details.college_start_month, profile.details.college_start_year,
                            profile.details.college_end_month, profile.details.college_end_year,
                            profile.details.college_current
                          )}</span>
                        )}
                      </span>
                    </li>
                  )}
                  {profile.details?.high_school && (
                    <li className="flex items-center gap-2">
                      <School size={16} className="oc-muted shrink-0" />
                      <span>
                        {profile.details.high_school_current ? 'Goes to' : 'Went to'} <strong>{profile.details.high_school}</strong>
                        {formatDateRange(
                          profile.details.high_school_start_month, profile.details.high_school_start_year,
                          profile.details.high_school_end_month, profile.details.high_school_end_year,
                          profile.details.high_school_current
                        ) && (
                          <span className="oc-muted"> · {formatDateRange(
                            profile.details.high_school_start_month, profile.details.high_school_start_year,
                            profile.details.high_school_end_month, profile.details.high_school_end_year,
                            profile.details.high_school_current
                          )}</span>
                        )}
                      </span>
                    </li>
                  )}
                  {profile.details?.current_city && (
                    <li className="flex items-center gap-2"><MapPin size={16} className="oc-muted shrink-0" /> Lives in <strong>{profile.details.current_city}</strong></li>
                  )}
                  {profile.details?.hometown && (
                    <li className="flex items-center gap-2"><HomeIcon size={16} className="oc-muted shrink-0" /> From <strong>{profile.details.hometown}</strong></li>
                  )}
                  {profile.details?.relationship_status && (
                    <li className="flex items-center gap-2">
                      <Heart size={16} className="oc-muted shrink-0" />
                      <strong>{RELATIONSHIP_LABELS[profile.details.relationship_status] || profile.details.relationship_status}</strong>
                      {profile.details.relationship_since_year && (
                        <span className="oc-muted">
                          {' '}· {profile.details.relationship_status === 'married' ? 'since ' : 'since '}
                          {formatDateRange(
                            profile.details.relationship_since_month, profile.details.relationship_since_year,
                            null, null, false
                          )}
                        </span>
                      )}
                    </li>
                  )}
                  {profile.details?.website && (
                    <li className="flex items-center gap-2">
                      <LinkIcon size={16} className="oc-muted shrink-0" />
                      <a href={profile.details.website} target="_blank" rel="noopener noreferrer nofollow" className="hover:underline truncate" style={{ color: 'var(--oc-violet)' }}>
                        {profile.details.website}
                      </a>
                    </li>
                  )}
                  {profile.details?.birthday && (
                    <li className="flex items-center gap-2">
                      <Cake size={16} className="oc-muted shrink-0" />
                      {new Date(profile.details.birthday).toLocaleDateString(undefined, {
                        month: 'long', day: 'numeric', year: profile.details.birth_year_visible ? 'numeric' : undefined,
                      })}
                    </li>
                  )}
                  {profile.details?.languages && (
                    <li className="flex items-center gap-2"><Languages size={16} className="oc-muted shrink-0" /> {profile.details.languages}</li>
                  )}
                  {profile.details?.gender && (
                    <li className="flex items-center gap-2">
                      <UsersIcon size={16} className="oc-muted shrink-0" />
                      {profile.details.gender === 'custom'
                        ? (profile.details.custom_gender || 'Custom')
                        : profile.details.gender.charAt(0).toUpperCase() + profile.details.gender.slice(1)}
                    </li>
                  )}
                  <li className="flex items-center gap-2"><Calendar size={16} className="oc-muted shrink-0" /> Joined <strong>{joined}</strong></li>
                </ul>
                {(profile.details?.contact_email || profile.details?.mobile_phone) && (
                  <>
                    <h3 className="font-display font-semibold text-sm mt-4 mb-2">Contact info</h3>
                    <ul className="space-y-2 text-sm">
                      {profile.details?.contact_email && (
                        <li className="flex items-center gap-2">
                          <LinkIcon size={16} className="oc-muted shrink-0" />
                          <a href={`mailto:${profile.details.contact_email}`} className="hover:underline truncate" style={{ color: 'var(--oc-violet)' }}>
                            {profile.details.contact_email}
                          </a>
                        </li>
                      )}
                      {profile.details?.mobile_phone && (
                        <li className="flex items-center gap-2">
                          <MessageCircle size={16} className="oc-muted shrink-0" />
                          <a href={`tel:${profile.details.mobile_phone}`} className="hover:underline" style={{ color: 'var(--oc-violet)' }}>
                            {profile.details.mobile_phone}
                          </a>
                        </li>
                      )}
                    </ul>
                  </>
                )}
                {viewer.isOwnProfile && (
                  <button onClick={() => setEditOpen(true)} className="oc-btn-ghost w-full mt-4 py-2 text-sm">
                    Edit details
                  </button>
                )}
              </section>

              {profile.familyMembers?.length > 0 && (
                <section className="oc-card p-5">
                  <h2 className="font-display font-semibold mb-3">Family</h2>
                  <ul className="space-y-2 text-sm">
                    {profile.familyMembers.map((m: any) => (
                      <li key={m.id} className="flex items-center gap-2">
                        <UsersIcon size={16} className="oc-muted shrink-0" />
                        <span className="capitalize oc-muted">{m.display_relationship_type || m.relationship_type}:</span>{' '}
                        {m.related_username ? (
                          <Link href={`/profile/${m.related_username}`} prefetch className="hover:underline font-medium">
                            {m.related_display_name}
                          </Link>
                        ) : (
                          <strong>{m.display_name}</strong>
                        )}
                        {m.status === 'pending' && <span className="oc-muted text-xs">(pending)</span>}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {profile.socialLinks?.length > 0 && (
                <section className="oc-card p-5">
                  <h2 className="font-display font-semibold mb-3">Social links</h2>
                  <ul className="space-y-2 text-sm">
                    {profile.socialLinks.map((l: any) => (
                      <li key={l.id} className="flex items-center gap-2">
                        <LinkIcon size={16} className="oc-muted shrink-0" />
                        <a href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="hover:underline truncate" style={{ color: 'var(--oc-violet)' }}>
                          {PLATFORM_LABELS[l.platform] || l.platform}
                        </a>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Photos preview */}
              <section className="oc-card p-5">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="font-display font-semibold">Photos</h2>
                  <button onClick={() => setTab('photos')} className="text-sm font-medium" style={{ color: 'var(--oc-violet)' }}>
                    See all photos
                  </button>
                </div>
                {photosLoading && !photosData ? (
                  <div className="grid grid-cols-3 gap-1.5">
                    {[0, 1, 2, 3, 4, 5].map((i) => (
                      <Skeleton key={i} className="aspect-square rounded-lg" />
                    ))}
                  </div>
                ) : !photosData?.photos?.length ? (
                  <p className="text-sm oc-muted">No photos yet.</p>
                ) : (
                  <div className="grid grid-cols-3 gap-1.5">
                    {photosData.photos.slice(0, 9).map((p: any, i: number) => (
                      <div key={`${p.source}-${p.post_id || p.photo_id}-${i}`} className="aspect-square rounded-lg overflow-hidden" style={{ background: 'var(--oc-line)' }}>
                        <img src={p.media_url} alt={p.caption || ''} className="w-full h-full object-cover" loading="lazy" />
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Friends preview */}
              <section className="oc-card p-5">
                <div className="flex items-center justify-between mb-1">
                  <h2 className="font-display font-semibold">Friends</h2>
                  <button onClick={() => setTab('friends')} className="text-sm font-medium" style={{ color: 'var(--oc-violet)' }}>
                    See all friends
                  </button>
                </div>
                <p className="text-xs oc-muted mb-3">{profile.friend_count} friends</p>
                {friendsLoading && !friendsData ? (
                  <div className="grid grid-cols-3 gap-2">
                    {[0, 1, 2, 3, 4, 5].map((i) => (
                      <Skeleton key={i} className="aspect-square rounded-lg" />
                    ))}
                  </div>
                ) : friendsData?.restricted ? (
                  <p className="text-sm oc-muted">This friends list is private.</p>
                ) : !friendsData?.friends?.length ? (
                  <p className="text-sm oc-muted">No friends to show yet.</p>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {sortByRecentActivity(friendsData.friends).slice(0, 9).map((f: any) => (
                      <Link key={f.id} href={`/profile/${f.username}`} prefetch className="block">
                        <span className="block w-full aspect-square rounded-lg overflow-hidden mb-1" style={{ background: 'var(--oc-line)' }}>
                          <img src={f.avatar_url || '/placeholder-user.svg'} alt="" className="w-full h-full object-cover" />
                        </span>
                        <span className="block text-xs truncate">{f.display_name}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </section>
            </aside>

            {/* Right column: composer (own timeline) + tab content */}
            <div className="flex-1 min-w-0 w-full order-1 lg:order-2">
              {viewer.isOwnProfile && tab === 'timeline' && !restricted && currentUser && (
                <PostComposer user={currentUser} onCreated={refreshPosts} />
              )}

              {tab === 'photos' && (
                photosLoading && !photosData ? (
                  <div className="grid grid-cols-3 gap-1.5">
                    {[0, 1, 2, 3, 4, 5].map((i) => (
                      <Skeleton key={i} className="aspect-square rounded-lg" />
                    ))}
                  </div>
                ) : !photosData?.photos?.length ? (
                  <div className="oc-card p-8 text-center oc-muted flex flex-col items-center gap-2">
                    <ImageIcon size={28} className="oc-muted" />
                    No photos yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-1.5">
                    {photosData.photos.map((p: any, i: number) => (
                      <div key={`${p.source}-${p.post_id || p.photo_id}-${i}`} className="aspect-square rounded-lg overflow-hidden" style={{ background: 'var(--oc-line)' }}>
                        <img src={p.media_url} alt={p.caption || ''} className="w-full h-full object-cover" loading="lazy" />
                      </div>
                    ))}
                  </div>
                )
              )}

              {tab === 'friends' && (
                friendsLoading && !friendsData ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {[0, 1, 2, 3, 4, 5].map((i) => (
                      <div key={i} className="oc-card p-3 flex items-center gap-2.5">
                        <Skeleton className="w-10 h-10 rounded-full shrink-0" />
                        <Skeleton className="h-3 flex-1 rounded" />
                      </div>
                    ))}
                  </div>
                ) : friendsData?.restricted ? (
                  <div className="oc-card p-8 text-center oc-muted">
                    {profile.display_name}'s friends list is private.
                  </div>
                ) : !friendsData?.friends?.length ? (
                  <div className="oc-card p-8 text-center oc-muted">No friends to show yet.</div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {sortByRecentActivity(friendsData.friends).map((f: any) => (
                      <FriendGridItem key={f.id} f={f} />
                    ))}
                  </div>
                )
              )}

              {tab === 'timeline' &&
                (restricted ? (
                  <div className="oc-card p-8 text-center">
                    <Lock size={32} className="oc-muted mx-auto mb-2" />
                    <p className="font-medium mb-1">This account is private</p>
                    <p className="oc-muted text-sm">Be friends with {profile.display_name} to see their photos and posts.</p>
                  </div>
                ) : postsLoading ? (
                  <div className="space-y-4">
                    {[0, 1].map((i) => (
                      <div key={i} className="oc-card p-4">
                        <div className="flex items-center gap-3 mb-3">
                          <Skeleton className="w-10 h-10 rounded-full shrink-0" />
                          <div className="flex-1 space-y-2">
                            <Skeleton className="h-3.5 w-32 rounded" />
                            <Skeleton className="h-3 w-20 rounded" />
                          </div>
                        </div>
                        <Skeleton className="h-3.5 w-full rounded mb-2" />
                        <Skeleton className="h-3.5 w-2/3 rounded" />
                      </div>
                    ))}
                  </div>
                ) : posts.length === 0 ? (
                  <div className="oc-card p-8 text-center oc-muted">
                    {viewer.isOwnProfile ? "You haven't posted anything yet." : `${profile.display_name} hasn't posted anything yet.`}
                  </div>
                ) : (
                  <>
                    {posts.map((post: any) => (
                      <Post
                        key={post.id}
                        id={post.id}
                        publicId={post.public_id}
                        content={post.content}
                        mediaUrl={post.media_url}
                        extraMedia={post.extra_media}
                        linkUrl={post.link_url}
                        linkTitle={post.link_title}
                        linkDescription={post.link_description}
                        linkImage={post.link_image}
                        linkSiteName={post.link_site_name}
                        userId={post.user_id}
                        username={post.username}
                        displayName={post.display_name}
                        userAvatar={post.avatar_url}
                        likesCount={post.likes_count || 0}
                        commentsCount={post.comments_count || 0}
                        shareCount={post.share_count || 0}
                        createdAt={post.created_at}
                        myReaction={post.my_reaction}
                        privacy={post.privacy}
                        isEdited={!!post.is_edited}
                        isOwner={currentUser?.id === post.user_id}
                        currentUserId={currentUser?.id || 0}
                        sharedPost={post.shared_post}
                        onReact={(type) => handleReact(post.id, type)}
                        onDeleted={() => mutatePosts((prev: any[]) => prev.filter((p: any) => p.id !== post.id))}
                      />
                    ))}
                    <div ref={profilePostsSentinelRef} style={{ height: 1 }} />
                    {postsFetchingNextPage && (
                      <p className="text-center text-xs oc-muted py-2">Loading more…</p>
                    )}
                  </>
                ))}
            </div>
          </div>
        )}
      </main>

      {editOpen && (
        <ProfileEditModal
          profile={profile}
          authHeaders={authHeaders}
          onClose={() => setEditOpen(false)}
          onSaved={() => {
            invalidateSWRCache(`profile:${params.username}`);
            refreshProfile();
            if (viewer.isOwnProfile) refreshUser();
          }}
        />
      )}
    </div>
  );
}
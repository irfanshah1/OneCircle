import React from 'react';
import {
  UserPlus, UserCheck, Users, Heart, MessageCircle, AtSign, Image as ImageIcon,
  Share2, Reply, Hash, UserCog, ShieldCheck, Tag, ShieldAlert,
} from 'lucide-react';

// -----------------------------------------------------------------------
// Single source of truth for "what a notification looks like and where it
// goes" - shared by app/notifications/page.tsx (the full list) and
// components/NotificationBell.tsx (the header dropdown preview).
//
// These two used to keep independent copies of the type map and the
// href-routing switch, which is how the bell silently fell behind (missing
// reply/comment_reaction/tag/share/circle_* entries, and never routing to
// the post permalink at all) while the full page was updated. Fix once,
// here, and both surfaces pick it up.
// -----------------------------------------------------------------------

export type NotificationType =
  | 'follow' | 'reaction' | 'comment' | 'mention' | 'friend_request' | 'friend_accept'
  | 'message_mention' | 'story' | 'family_request' | 'family_accept'
  | 'share' | 'reply' | 'comment_reaction' | 'circle_invite' | 'circle_join_request'
  | 'circle_request_approved' | 'circle_post' | 'circle_role_change' | 'tag' | 'circle_mention'
  | 'report_post_removed' | 'report_action_taken' | 'report_no_action' | 'account_restricted'
  | 'report_comment_removed' | 'account_suspended' | 'report_circle_removed';

export interface NotificationRow {
  id: number;
  recipient_id?: number;
  actor_id: number;
  type: NotificationType;
  post_id?: number | null;
  comment_id?: number | null;
  message_id?: number | null;
  // Backfilled by GET /api/notifications: post_id resolved through
  // comment_id for comment-only notification types, and the circle slug
  // resolved from circle_id for circle-scoped types.
  resolved_post_id?: number | null;
  // Opaque 20-char hex id for resolved_post_id (lib/posts.ts) - links out
  // of notifications use this instead of the raw numeric id.
  resolved_post_public_id?: string | null;
  circle_slug?: string | null;
  is_read: number;
  created_at: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

export const NOTIFICATION_TYPE_META: Record<NotificationType, { verb: string; Icon: any; color: string }> = {
  friend_request: { verb: 'sent you a friend request', Icon: UserPlus, color: 'var(--oc-violet)' },
  friend_accept: { verb: 'accepted your friend request', Icon: UserCheck, color: 'var(--oc-violet)' },
  follow: { verb: 'started following you', Icon: Users, color: 'var(--oc-violet)' },
  reaction: { verb: 'reacted to your post', Icon: Heart, color: '#e0245e' },
  comment: { verb: 'commented on your post', Icon: MessageCircle, color: 'var(--oc-violet)' },
  reply: { verb: 'replied to your comment', Icon: Reply, color: 'var(--oc-violet)' },
  comment_reaction: { verb: 'reacted to your comment', Icon: Heart, color: '#e0245e' },
  mention: { verb: 'mentioned you in a post', Icon: AtSign, color: 'var(--oc-violet)' },
  message_mention: { verb: 'mentioned you in a message', Icon: AtSign, color: 'var(--oc-violet)' },
  story: { verb: 'shared a new story', Icon: ImageIcon, color: 'var(--oc-violet)' },
  share: { verb: 'shared your post', Icon: Share2, color: 'var(--oc-violet)' },
  tag: { verb: 'tagged you in a post', Icon: Tag, color: 'var(--oc-violet)' },
  circle_mention: { verb: 'mentioned a circle you\u2019re in', Icon: Hash, color: 'var(--oc-violet)' },
  circle_invite: { verb: 'invited you to join a circle', Icon: Users, color: 'var(--oc-violet)' },
  circle_join_request: { verb: 'asked to join your circle', Icon: Users, color: 'var(--oc-violet)' },
  circle_request_approved: { verb: 'approved your request to join a circle', Icon: ShieldCheck, color: 'var(--oc-violet)' },
  circle_post: { verb: 'posted in a circle you\u2019re in', Icon: Hash, color: 'var(--oc-violet)' },
  circle_role_change: { verb: 'changed your role in a circle', Icon: UserCog, color: 'var(--oc-violet)' },
  family_request: { verb: 'added you as a family member', Icon: Users, color: 'var(--oc-violet)' },
  family_accept: { verb: 'confirmed your family connection', Icon: UserCheck, color: 'var(--oc-violet)' },
  report_post_removed: {
    verb: 'removed your post for violating our community guidelines',
    Icon: ShieldAlert,
    color: '#E6484B',
  },
  report_action_taken: {
    verb: "'s content you reported has been actioned by our team \u2014 thanks for helping keep OneCircle safe",
    Icon: ShieldCheck,
    color: '#14B8A6',
  },
  report_no_action: {
    verb: "'s content you reported was reviewed \u2014 we didn't find a violation. Thanks for looking out!",
    Icon: ShieldCheck,
    color: 'var(--oc-ink-muted)',
  },
  account_restricted: {
    verb: 'restricted your OneChat messaging for 2 days due to a reported violation \u2014 please review our community guidelines',
    Icon: ShieldAlert,
    color: '#E6484B',
  },
  report_comment_removed: {
    verb: 'removed your comment for violating our community guidelines',
    Icon: ShieldAlert,
    color: '#E6484B',
  },
  account_suspended: {
    verb: 'suspended your account due to a reported violation \u2014 please review our community guidelines',
    Icon: ShieldAlert,
    color: '#E6484B',
  },
  report_circle_removed: {
    verb: 'removed your circle for violating our community guidelines',
    Icon: ShieldAlert,
    color: '#E6484B',
  },
};

/** Resolves a notification to the concrete place it should navigate to. */
export function notificationHref(n: NotificationRow): string {
  switch (n.type) {
    // Anything anchored to a post or a comment on a post opens the
    // permalink page, scrolled/highlighted to the specific comment when
    // this notification is about one.
    case 'comment':
    case 'reply':
    case 'mention':
    case 'comment_reaction':
    case 'reaction':
    case 'share':
    case 'tag': {
      const postId = n.resolved_post_public_id || n.resolved_post_id || n.post_id;
      if (!postId) return '/feed';
      return n.comment_id ? `/post/${postId}?comment=${n.comment_id}` : `/post/${postId}`;
    }
    // Circle-scoped activity goes to the circle itself.
    case 'circle_mention':
    case 'circle_post':
    case 'circle_invite':
    case 'circle_join_request':
    case 'circle_request_approved':
    case 'circle_role_change':
      return n.circle_slug ? `/circles/${n.circle_slug}` : '/feed';
    case 'friend_request':
      return '/friends';
    case 'friend_accept':
    case 'follow':
    case 'story':
    case 'family_request':
    case 'family_accept':
      return `/profile/${n.username}`;
    case 'message_mention':
      return '/messages';
    // Poster/messager was reviewed - route to them (via the notification's
    // actor, who is the reported user, not the reporter) so the recipient
    // can see who it was about and, for message reports, block them.
    case 'report_action_taken':
    case 'report_no_action':
      return n.username ? `/profile/${n.username}` : '/feed';
    case 'account_restricted':
      return '/messages';
    case 'account_suspended':
      return '/feed';
    // Comment reports route to the post the comment was on, same as a
    // normal comment notification would.
    case 'report_comment_removed': {
      const postId = n.resolved_post_public_id || n.resolved_post_id || n.post_id;
      return postId ? `/post/${postId}` : '/feed';
    }
    case 'report_circle_removed':
      return '/feed';
    default:
      return '/feed';
  }
}

export function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString();
}

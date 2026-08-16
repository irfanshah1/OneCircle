'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Users, Circle, Send, Search, Menu } from 'lucide-react';
import type { User } from '@/hooks/useAuth';
import { AccountMenu } from '@/components/AccountMenu';
import { NotificationBell } from '@/components/NotificationBell';
import { useActiveStatusPolling } from '@/lib/activeStatus';
import { onConversationsChanged } from '@/lib/chatEvents';
import { chatFetch, isChatLocked, onChatLockChanged } from '@/lib/chatDevice';

interface MessagesRailProps {
  user: User;
  onLogout: () => void;
}

/**
 * Left-sided icon rail for the messages screen, styled after Instagram's
 * Direct layout: a slim always-visible column of nav icons instead of the
 * horizontal top Header. Runs the full viewport height so the conversation
 * list + chat pane can go edge-to-edge next to it.
 */
export function MessagesRail({ user, onLogout }: MessagesRailProps) {
  const pathname = usePathname();
  const [pendingFriendRequests, setPendingFriendRequests] = useState(0);
  const [unreadChats, setUnreadChats] = useState(0);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountTriggerRef = useRef<HTMLButtonElement>(null);

  const fetchBadgeCounts = useCallback(async () => {
    try {
      const res = await fetch('/api/friends?status=pending');
      if (res.ok) {
        const data = await res.json();
        setPendingFriendRequests(Array.isArray(data) ? data.length : 0);
      }
    } catch {
      // Badge counts are a nice-to-have; ignore failures silently.
    }
    if (isChatLocked()) {
      // Same reasoning as Header.tsx: don't poll a request that's
      // guaranteed to 428 while OneChat is PIN-locked on this device.
      return;
    }
    try {
      // Guarded by requireChatAccess, which needs the X-Device-Id header
      // to recognize this device as trusted - a bare fetch() here always
      // looks untrusted and 428s forever, so this must go through
      // chatFetch like every other chat-surface request.
      const { res } = await chatFetch('/api/conversations/unread-count');
      if (res.ok) {
        const data = await res.json();
        setUnreadChats(Number(data?.conversationsWithUnread || 0));
      }
    } catch {
      // Badge counts are a nice-to-have; ignore failures silently.
    }
  }, []);

  useActiveStatusPolling(fetchBadgeCounts);
  useEffect(() => onConversationsChanged(fetchBadgeCounts), [fetchBadgeCounts]);
  useEffect(() => onChatLockChanged((locked) => { if (!locked) fetchBadgeCounts(); }), [fetchBadgeCounts]);

  const item = (href: string, label: string, Icon: any, opts?: { active?: boolean; badge?: number; filled?: boolean }) => {
    const active = opts?.active ?? pathname === href;
    return (
      <Link
        href={href}
        aria-label={label}
        title={label}
        className="relative flex items-center justify-center w-11 h-11 rounded-full transition-colors"
        style={{ color: active ? 'var(--oc-violet)' : 'var(--oc-ink)' }}
        onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--oc-line)')}
        onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
      >
        <Icon size={24} strokeWidth={1.8} fill={opts?.filled && active ? 'currentColor' : 'none'} />
        {!!opts?.badge && opts.badge > 0 && (
          <span className="oc-badge absolute -top-0.5 -right-0.5">{Math.min(99, opts.badge)}</span>
        )}
      </Link>
    );
  };

  return (
    <aside
      className="hidden sm:flex flex-col items-center w-[72px] shrink-0 h-full py-4 gap-1"
      style={{ borderRight: '1px solid var(--oc-line)', background: 'var(--oc-paper-raised)' }}
      aria-label="Primary"
    >
      <Link href="/feed" aria-label="OneCircle home" className="mb-4">
        <span className="oc-logo-mark" aria-hidden="true" />
      </Link>

      {item('/feed', 'Home', Home)}
      {item('/search', 'Search', Search)}
      <div className="relative">
        <NotificationBell placement="rail" />
      </div>
      {item('/friends', 'Friends', Users, { badge: pendingFriendRequests })}
      {item('/circles', 'Circles', Circle)}
      {item('/messages', 'Messages', Send, { active: pathname.startsWith('/messages'), filled: true, badge: unreadChats })}

      <div className="flex-1" />

      <Link
        href={`/profile/${user.username}`}
        aria-label="Your profile"
        title="Your profile"
        className="flex items-center justify-center w-11 h-11 rounded-full mb-1"
      >
        <span className="oc-orbit-ring w-8 h-8">
          <span className="oc-orbit-inner w-full h-full flex">
            <img
              src={user.avatarUrl || '/placeholder-user.svg'}
              alt=""
              className="w-full h-full rounded-full object-cover"
              style={{ objectPosition: `${user.avatarPositionX ?? 50}% ${user.avatarPositionY ?? 50}%` }}
            />
          </span>
        </span>
      </Link>

      <div className="relative">
        <button
          type="button"
          onClick={() => setAccountMenuOpen((v) => !v)}
          aria-label="More options"
          aria-expanded={accountMenuOpen}
          className="flex items-center justify-center w-11 h-11 rounded-full transition-colors"
          style={{ color: 'var(--oc-ink)', background: accountMenuOpen ? 'var(--oc-line)' : 'transparent' }}
          ref={accountTriggerRef}
        >
          <Menu size={24} strokeWidth={1.8} />
        </button>
        <AccountMenu
          user={user}
          open={accountMenuOpen}
          onClose={() => setAccountMenuOpen(false)}
          onLogout={onLogout}
          placement="rail"
          triggerRef={accountTriggerRef}
        />
      </div>
    </aside>
  );
}
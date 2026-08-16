'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, usePathname } from 'next/navigation';
import { Home, Users, Circle, MessageCircle, Search, ChevronDown, Menu, ArrowLeft, Plus, UserCircle2, Bell } from 'lucide-react';
import type { User } from '@/hooks/useAuth';
import { AccountMenu } from './AccountMenu';
import { NotificationBell } from './NotificationBell';
import { useActiveStatusPolling } from '@/lib/activeStatus';
import { onFriendStateChanged } from '@/lib/friendEvents';
import { onConversationsChanged } from '@/lib/chatEvents';
import { chatFetch, isChatLocked, onChatLockChanged } from '@/lib/chatDevice';

interface HeaderProps {
  user: User | null;
  onLogout: () => void;
}

export function Header({ user, onLogout }: HeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [pendingFriendRequests, setPendingFriendRequests] = useState(0);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [unreadChats, setUnreadChats] = useState(0);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [hamburgerMenuOpen, setHamburgerMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [desktopSearchOpen, setDesktopSearchOpen] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);
  const desktopSearchInputRef = useRef<HTMLInputElement>(null);
  const desktopSearchWrapRef = useRef<HTMLDivElement>(null);
  const hamburgerTriggerRef = useRef<HTMLButtonElement>(null);
  const accountTriggerRef = useRef<HTMLButtonElement>(null);

  // Opening the mobile search row swaps it in for the logo/icons row, so the
  // keyboard needs to come up immediately - autoFocus alone is unreliable
  // right after a layout swap, so focus explicitly once the input mounts.
  useEffect(() => {
    if (mobileSearchOpen) mobileSearchInputRef.current?.focus();
  }, [mobileSearchOpen]);

  useEffect(() => {
    if (desktopSearchOpen) desktopSearchInputRef.current?.focus();
  }, [desktopSearchOpen]);

  useEffect(() => {
    if (!desktopSearchOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (desktopSearchWrapRef.current && !desktopSearchWrapRef.current.contains(e.target as Node)) {
        setDesktopSearchOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDesktopSearchOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [desktopSearchOpen]);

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
      // OneChat is PIN-locked on this device - this request is guaranteed
      // to 428 until the person unlocks it, so skip it instead of
      // hammering the API (and the console) every 5s for nothing.
      // onChatLockChanged below re-fires this fetch the instant it unlocks.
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

  // Joins the same shared polling clock as the active-status system and the
  // notification bell - one 5s tick (paused while the tab is hidden, and
  // fired again the instant it regains focus) keeps the friend-request and
  // unread-chats badges live instead of relying on a bespoke 30s interval.
  useActiveStatusPolling(fetchBadgeCounts);
  useEffect(() => onFriendStateChanged(fetchBadgeCounts), [fetchBadgeCounts]);
  useEffect(() => onConversationsChanged(fetchBadgeCounts), [fetchBadgeCounts]);
  // Resume immediately on unlock rather than waiting up to 5s for the next tick.
  useEffect(() => onChatLockChanged((locked) => { if (!locked) fetchBadgeCounts(); }), [fetchBadgeCounts]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchValue.trim()) {
      setMobileSearchOpen(false);
      setDesktopSearchOpen(false);
      router.push(`/search?q=${encodeURIComponent(searchValue.trim())}`);
    }
  };

  const centerNavBadge = (badge?: number) =>
    !!badge && badge > 0 ? (
      <span className="oc-badge absolute top-1.5 right-5">{Math.min(99, badge)}</span>
    ) : null;

  // Facebook-style centered nav row: large tap targets with a colored
  // underline bar on the active tab, instead of the smaller icon buttons
  // used elsewhere in the header.
  const centerNavLink = (href: string, label: string, Icon: any, badge?: number) => {
    const active = pathname === href;
    return (
      <Link
        key={href}
        href={href}
        aria-label={badge ? `${label}, ${badge} unread` : label}
        aria-current={active ? 'page' : undefined}
        className="relative flex items-center justify-center w-24 h-14 rounded-lg transition-colors"
        style={{ color: active ? 'var(--oc-violet)' : 'var(--oc-ink-muted)' }}
        onMouseEnter={(e) => {
          if (!active) e.currentTarget.style.background = 'var(--oc-line)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = 'transparent';
        }}
      >
        <Icon size={26} strokeWidth={active ? 2.2 : 1.8} />
        {centerNavBadge(badge)}
        {active && (
          <span
            className="absolute bottom-0 left-2 right-2 h-[3px] rounded-full"
            style={{ background: 'var(--oc-violet)' }}
            aria-hidden="true"
          />
        )}
      </Link>
    );
  };

  // Mobile tab row: full-width icon-only tabs with a bottom-border
  // indicator on the active one, matching the always-visible (no
  // hamburger-to-expand) bottom row.
  const mobileTab = (href: string, label: string, Icon: any, badge?: number) => {
    const active = pathname === href;
    return (
      <Link
        href={href}
        aria-label={badge ? `${label}, ${badge} unread` : label}
        className="relative flex-1 flex items-center justify-center py-2.5 border-b-2"
        style={{ borderColor: active ? 'var(--oc-violet)' : 'transparent' }}
      >
        <Icon size={24} strokeWidth={1.8} style={{ color: active ? 'var(--oc-violet)' : 'var(--oc-ink-muted)' }} />
        {!!badge && badge > 0 && (
          <span className="oc-badge absolute top-1 right-1/3">{Math.min(99, badge)}</span>
        )}
      </Link>
    );
  };

  return (
    <header
      className="sticky top-0 z-50 border-b"
      style={{ background: 'var(--oc-paper-raised)', borderColor: 'var(--oc-line)' }}
    >
      <div className="max-w-[1440px] mx-auto flex items-center gap-3 px-3 h-14 sm:h-16">
        {mobileSearchOpen ? (
          // Mobile search takes over the whole top row so the keyboard has
          // room and the input is the very first focusable thing on screen.
          <form onSubmit={handleSearch} role="search" className="flex-1 flex items-center gap-2 sm:hidden">
            <button
              type="button"
              onClick={() => setMobileSearchOpen(false)}
              aria-label="Close search"
              className="p-2 -ml-2 rounded-full shrink-0"
              style={{ color: 'var(--oc-ink)' }}
            >
              <ArrowLeft size={22} />
            </button>
            <label htmlFor="mobile-nav-search" className="sr-only">Search OneCircle</label>
            <input
              id="mobile-nav-search"
              ref={mobileSearchInputRef}
              type="search"
              inputMode="search"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              placeholder="Search OneCircle…"
              className="oc-input flex-1 min-w-0 px-4 py-2 text-sm"
            />
          </form>
        ) : (
          <>
            <div className="relative sm:hidden shrink-0">
              <button
                type="button"
                onClick={() => setHamburgerMenuOpen((v) => !v)}
                aria-label="Menu"
                aria-expanded={hamburgerMenuOpen}
                className="p-2 -ml-2 rounded-full"
                style={{ color: 'var(--oc-ink)' }}
                ref={hamburgerTriggerRef}
              >
                <Menu size={24} />
              </button>
              {user && (
                <AccountMenu
                  user={user}
                  open={hamburgerMenuOpen}
                  onClose={() => setHamburgerMenuOpen(false)}
                  onLogout={onLogout}
                  placement="menu-left"
                  triggerRef={hamburgerTriggerRef}
                />
              )}
            </div>

            {/* Mobile-only row: logo, create-post, search trigger, messages. */}
            <Link href="/feed" className="sm:hidden flex items-center gap-2 shrink-0" aria-label="OneCircle home">
              <Image src="/icon.svg" alt="" width={34} height={34} className="rounded-full shrink-0" priority />
              <span className="font-display font-semibold text-lg" style={{ color: 'var(--oc-ink)' }}>
                OneCircle
              </span>
            </Link>

            <nav className="sm:hidden ml-auto flex items-center gap-0.5" aria-label="Primary">
              <Link
                href="/feed"
                aria-label="Create post"
                className="relative inline-flex p-2 rounded-full"
                style={{ color: 'var(--oc-ink)' }}
              >
                <Plus size={22} strokeWidth={1.8} />
              </Link>
              <button
                type="button"
                onClick={() => setMobileSearchOpen(true)}
                aria-label="Search"
                className="relative inline-flex p-2 rounded-full"
                style={{ color: 'var(--oc-ink)' }}
              >
                <Search size={22} strokeWidth={1.8} />
              </button>
              <Link
                href="/messages"
                aria-label={unreadChats > 0 ? `Messages, ${unreadChats} unread` : 'Messages'}
                className="relative inline-flex p-2 rounded-full"
                style={{ color: pathname === '/messages' ? 'var(--oc-violet)' : 'var(--oc-ink)' }}
              >
                <MessageCircle size={22} strokeWidth={1.8} />
                {unreadChats > 0 && <span className="oc-badge absolute top-0.5 right-0.5">{Math.min(99, unreadChats)}</span>}
              </Link>
            </nav>

            {/* Desktop/tablet row: logo + circular-to-oval search on the
                left, big Facebook-style centered nav icons in the middle,
                filled Messenger/Notification buttons + account menu on the
                right - a 3-column grid keeps the center icons truly
                centered regardless of how wide the left/right content is. */}
            <div className="hidden sm:grid sm:grid-cols-[auto_1fr_auto] sm:items-center sm:gap-3 flex-1 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <Link href="/feed" className="flex items-center gap-2 shrink-0" aria-label="OneCircle home">
                  <Image src="/icon.svg" alt="" width={34} height={34} className="rounded-full shrink-0" priority />
                  <span className="font-display font-semibold text-lg hidden lg:inline" style={{ color: 'var(--oc-ink)' }}>
                    OneCircle
                  </span>
                </Link>

                <div ref={desktopSearchWrapRef} className="relative shrink-0">
                  {desktopSearchOpen ? (
                    <form
                      onSubmit={handleSearch}
                      role="search"
                      className="flex items-center rounded-full overflow-hidden transition-all duration-200 ease-out"
                      style={{ background: 'var(--oc-line)', width: '15rem' }}
                    >
                      <Search size={16} className="ml-3 shrink-0" style={{ color: 'var(--oc-ink-muted)' }} aria-hidden="true" />
                      <label htmlFor="nav-search" className="sr-only">Search OneCircle</label>
                      <input
                        id="nav-search"
                        ref={desktopSearchInputRef}
                        type="search"
                        value={searchValue}
                        onChange={(e) => setSearchValue(e.target.value)}
                        placeholder="Search OneCircle…"
                        className="bg-transparent border-none outline-none min-w-0 flex-1 px-2 py-2 text-sm"
                        style={{ color: 'var(--oc-ink)' }}
                      />
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setDesktopSearchOpen(true)}
                      aria-label="Search"
                      className="flex items-center justify-center w-10 h-10 rounded-full transition-colors"
                      style={{ background: 'var(--oc-line)', color: 'var(--oc-ink)' }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--oc-ink-muted)')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--oc-line)')}
                    >
                      <Search size={18} strokeWidth={1.8} />
                    </button>
                  )}
                </div>
              </div>

              <nav className="flex items-center justify-center gap-1" aria-label="Primary">
                {centerNavLink('/feed', 'Home', Home)}
                {centerNavLink('/friends', 'Friends', Users, pendingFriendRequests)}
                {centerNavLink('/circles', 'Circles', Circle)}
              </nav>

              <nav className="flex items-center justify-end gap-2" aria-label="Account">
                <Link
                  href="/messages"
                  aria-label={unreadChats > 0 ? `Messages, ${unreadChats} unread` : 'Messages'}
                  className="relative flex items-center justify-center w-10 h-10 rounded-full transition-colors"
                  style={{
                    background: 'var(--oc-line)',
                    color: pathname === '/messages' ? 'var(--oc-violet)' : 'var(--oc-ink)',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--oc-ink-muted)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--oc-line)')}
                >
                  <MessageCircle size={20} strokeWidth={1.8} />
                  {unreadChats > 0 && <span className="oc-badge absolute -top-0.5 -right-0.5">{Math.min(99, unreadChats)}</span>}
                </Link>

                <NotificationBell
                  filled
                  active={pathname === '/notifications'}
                  onUnreadChange={setUnreadNotifications}
                  userId={user?.id}
                />

                {user && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setAccountMenuOpen((v) => !v)}
                      aria-label="Account menu"
                      aria-expanded={accountMenuOpen}
                      className="flex items-center gap-1 pl-0.5 pr-1.5 py-0.5 rounded-full"
                      style={{ background: accountMenuOpen ? 'var(--oc-line)' : 'transparent' }}
                      ref={accountTriggerRef}
                    >
                      <span className="oc-orbit-ring w-9 h-9">
                        <span className="oc-orbit-inner w-full h-full flex">
                          <img
                            src={user.avatarUrl || '/placeholder-user.svg'}
                            alt=""
                            className="w-full h-full rounded-full object-cover"
                            style={{ objectPosition: `${user.avatarPositionX ?? 50}% ${user.avatarPositionY ?? 50}%` }}
                          />
                        </span>
                      </span>
                      <ChevronDown size={16} style={{ color: 'var(--oc-ink-muted)' }} />
                    </button>
                    <AccountMenu
                      user={user}
                      open={accountMenuOpen}
                      onClose={() => setAccountMenuOpen(false)}
                      onLogout={onLogout}
                      triggerRef={accountTriggerRef}
                    />
                  </div>
                )}
              </nav>
            </div>
          </>
        )}
      </div>

      {/* Always-visible mobile tab row - icons only, active tab underlined,
          no hamburger-to-expand step to reach them. */}
      {!mobileSearchOpen && (
        <nav
          className="sm:hidden flex items-stretch border-t"
          style={{ borderColor: 'var(--oc-line)' }}
          aria-label="Sections"
        >
          {mobileTab('/feed', 'Home', Home)}
          {mobileTab('/circles', 'Circles', Circle)}
          {mobileTab('/friends', 'Friends', Users, pendingFriendRequests)}
          {mobileTab('/notifications', 'Notifications', Bell, unreadNotifications)}
          {user ? (
            <Link
              href={`/profile/${user.username}`}
              aria-label="Profile"
              className="relative flex-1 flex items-center justify-center py-2.5 border-b-2"
              style={{ borderColor: pathname === `/profile/${user.username}` ? 'var(--oc-violet)' : 'transparent' }}
            >
              <span className="w-6 h-6 rounded-full overflow-hidden flex items-center justify-center" style={{ background: 'var(--oc-line)' }}>
                <img
                  src={user.avatarUrl || '/placeholder-user.svg'}
                  alt=""
                  className="w-full h-full object-cover"
                  style={{ objectPosition: `${user.avatarPositionX ?? 50}% ${user.avatarPositionY ?? 50}%` }}
                />
              </span>
            </Link>
          ) : (
            mobileTab('/login', 'Account', UserCircle2)
          )}
        </nav>
      )}
    </header>
  );
}
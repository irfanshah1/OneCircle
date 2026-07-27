'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { Home, Users, Circle, Bell, MessageCircle, Search, Menu, X, ChevronDown } from 'lucide-react';
import type { User } from '@/hooks/useAuth';
import { AccountMenu } from './AccountMenu';

interface HeaderProps {
  user: User | null;
  onLogout: () => void;
}

export function Header({ user, onLogout }: HeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [pendingFriendRequests, setPendingFriendRequests] = useState(0);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [searchValue, setSearchValue] = useState('');

  const fetchBadgeCounts = useCallback(async () => {
    const token = localStorage.getItem('token');
    if (!token) return;
    const headers = { Authorization: `Bearer ${token}` };

    try {
      const res = await fetch('/api/friends?status=pending', { headers });
      if (res.ok) {
        const data = await res.json();
        setPendingFriendRequests(Array.isArray(data) ? data.length : 0);
      }
    } catch {
      // Badge counts are a nice-to-have; ignore failures silently.
    }

    try {
      const res = await fetch('/api/notifications?unread=true&limit=100', { headers });
      if (res.ok) {
        const data = await res.json();
        setUnreadNotifications(Array.isArray(data) ? data.length : 0);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    fetchBadgeCounts();
    const interval = setInterval(fetchBadgeCounts, 30000);
    return () => clearInterval(interval);
  }, [user, fetchBadgeCounts]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchValue.trim()) {
      router.push(`/search?q=${encodeURIComponent(searchValue.trim())}`);
    }
  };

  const navLink = (href: string, label: string, Icon: any, badge?: number) => (
    <Link
      href={href}
      aria-label={badge ? `${label}, ${badge} unread` : label}
      className="relative hidden sm:inline-flex p-2.5 rounded-full transition-colors"
      style={{ color: pathname === href ? 'var(--oc-violet)' : 'var(--oc-ink)' }}
      onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--oc-line)')}
      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
    >
      <Icon size={22} strokeWidth={1.8} />
      {!!badge && badge > 0 && (
        <span className="oc-badge absolute -top-0.5 -right-0.5">{Math.min(99, badge)}</span>
      )}
    </Link>
  );

  return (
    <header
      className="sticky top-0 z-50 border-b"
      style={{ background: 'var(--oc-paper-raised)', borderColor: 'var(--oc-line)', backdropFilter: 'blur(8px)' }}
    >
      <div className="max-w-[1440px] mx-auto flex items-center gap-3 px-3 h-16">
        <Link href="/feed" className="flex items-center gap-2 shrink-0" aria-label="OneCircle home">
          <span className="oc-logo-mark" aria-hidden="true" />
          <span className="font-display font-semibold text-lg hidden sm:inline" style={{ color: 'var(--oc-ink)' }}>
            OneCircle
          </span>
        </Link>

        <form onSubmit={handleSearch} role="search" className="flex-1 max-w-md hidden md:block">
          <label htmlFor="nav-search" className="sr-only">Search OneCircle</label>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2" size={18} style={{ color: 'var(--oc-ink-muted)' }} />
            <input
              id="nav-search"
              type="search"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              placeholder="Search people, posts, circles…"
              className="oc-input w-full pl-9 pr-4 py-2 text-sm"
            />
          </div>
        </form>

        <nav className="ml-auto flex items-center gap-1.5" aria-label="Primary">
          {navLink('/feed', 'Home', Home)}
          {navLink('/friends', 'Friends', Users, pendingFriendRequests)}
          {navLink('/circles', 'Circles', Circle)}
          {navLink('/notifications', 'Notifications', Bell, unreadNotifications)}
          {navLink('/messages', 'Messages', MessageCircle)}

          {user && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((v) => !v)}
                aria-label="Account menu"
                aria-expanded={accountMenuOpen}
                className="flex items-center gap-1 pl-0.5 pr-1.5 py-0.5 rounded-full"
                style={{ background: accountMenuOpen ? 'var(--oc-line)' : 'transparent' }}
              >
                <span className="oc-orbit-ring w-9 h-9">
                  <span className="oc-orbit-inner w-full h-full flex">
                    {user.avatarUrl ? (
                      <img
                        src={user.avatarUrl}
                        alt=""
                        className="w-full h-full rounded-full object-cover"
                        style={{ objectPosition: `${user.avatarPositionX ?? 50}% ${user.avatarPositionY ?? 50}%` }}
                      />
                    ) : (
                      <span
                        className="w-full h-full rounded-full flex items-center justify-center text-xs font-bold text-white"
                        style={{ background: 'var(--oc-violet)' }}
                      >
                        {user.displayName?.[0]}
                      </span>
                    )}
                  </span>
                </span>
                <ChevronDown size={16} style={{ color: 'var(--oc-ink-muted)' }} />
              </button>
              <AccountMenu
                user={user}
                open={accountMenuOpen}
                onClose={() => setAccountMenuOpen(false)}
                onLogout={onLogout}
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="sm:hidden p-2.5 rounded-full"
            aria-label="Open menu"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </nav>
      </div>

      {mobileMenuOpen && (
        <div
          className="sm:hidden border-t px-4 py-3 space-y-2"
          style={{ background: 'var(--oc-paper-raised)', borderColor: 'var(--oc-line)' }}
        >
          <form onSubmit={handleSearch}>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2" size={18} style={{ color: 'var(--oc-ink-muted)' }} />
              <input
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                placeholder="Search OneCircle…"
                className="oc-input w-full pl-9 pr-4 py-2 text-sm"
              />
            </div>
          </form>
          {[
            ['/feed', 'Home'],
            ['/friends', `Friends${pendingFriendRequests ? ` (${pendingFriendRequests})` : ''}`],
            ['/circles', 'Circles'],
            ['/notifications', `Notifications${unreadNotifications ? ` (${unreadNotifications})` : ''}`],
            ['/messages', 'Messages'],
          ].map(([href, label]) => (
            <Link key={href} href={href} className="oc-btn-ghost flex items-center justify-center px-3 py-2 text-sm">
              {label}
            </Link>
          ))}
          <button onClick={onLogout} className="oc-btn-ghost w-full px-3 py-2 text-sm">
            Log out
          </button>
        </div>
      )}
    </header>
  );
}

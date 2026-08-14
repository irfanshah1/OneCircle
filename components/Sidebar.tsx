'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Users, Clock, Bookmark, CalendarDays, Circle as CircleIcon } from 'lucide-react';
import type { User } from '@/hooks/useAuth';
import { OptimizedImage } from './OptimizedImage';

interface SidebarProps {
  user: User;
}

const NAV_ITEMS: { label: string; href: string; Icon: any }[] = [
  { label: 'Memories', href: '/memories', Icon: Clock },
  { label: 'Saved', href: '/saved', Icon: Bookmark },
  { label: 'Events', href: '/events', Icon: CalendarDays },
];

export function Sidebar({ user }: SidebarProps) {
  const pathname = usePathname();

  return (
    <aside className="hidden lg:block w-64 shrink-0">
      <div className="sticky top-20 space-y-1">
        <Link
          href={`/profile/${user.username}`}
          className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-black/5 transition-colors"
        >
          <span className="oc-orbit-ring w-9 h-9 shrink-0">
            <span className="relative oc-orbit-inner w-full h-full flex">
              <OptimizedImage
                src={user.avatarUrl}
                alt=""
                className="rounded-full object-cover"
                sizes="36px"
                style={{ objectPosition: `${user.avatarPositionX ?? 50}% ${user.avatarPositionY ?? 50}%` }}
              />
            </span>
          </span>
          <span className="font-semibold text-sm truncate" style={{ color: 'var(--oc-ink)' }}>
            {user.displayName}
          </span>
        </Link>

        <Link
          href="/friends"
          className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-black/5 transition-colors"
        >
          <span
            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
            style={{ background: pathname === '/friends' ? 'var(--oc-violet)' : 'var(--oc-line)' }}
          >
            <Users size={18} style={{ color: pathname === '/friends' ? '#fff' : 'var(--oc-ink)' }} />
          </span>
          <span
            className="font-semibold text-sm"
            style={{ color: pathname === '/friends' ? 'var(--oc-violet)' : 'var(--oc-ink)' }}
          >
            Friends
          </span>
        </Link>

        <Link
          href="/circles"
          className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-black/5 transition-colors"
        >
          <span
            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
            style={{ background: pathname?.startsWith('/circles') ? 'var(--oc-violet)' : 'var(--oc-line)' }}
          >
            <CircleIcon size={18} style={{ color: pathname?.startsWith('/circles') ? '#fff' : 'var(--oc-ink)' }} />
          </span>
          <span
            className="font-semibold text-sm"
            style={{ color: pathname?.startsWith('/circles') ? 'var(--oc-violet)' : 'var(--oc-ink)' }}
          >
            Circles
          </span>
        </Link>

        {NAV_ITEMS.map(({ label, href, Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={label}
              href={href}
              className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-black/5 transition-colors"
            >
              <span
                className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                style={{ background: active ? 'var(--oc-violet)' : 'var(--oc-line)' }}
              >
                <Icon size={18} style={{ color: active ? '#fff' : 'var(--oc-ink)' }} />
              </span>
              <span className="font-semibold text-sm" style={{ color: active ? 'var(--oc-violet)' : 'var(--oc-ink)' }}>
                {label}
              </span>
            </Link>
          );
        })}
      </div>
    </aside>
  );
}

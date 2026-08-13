'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { Settings, HelpCircle, Moon, Sun, MessageSquareWarning, LogOut, ShieldCheck } from 'lucide-react';
import type { User } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';

interface AccountMenuProps {
  user: User;
  open: boolean;
  onClose: () => void;
  onLogout: () => void;
  /** Where the panel opens relative to its trigger. 'header' (default) drops
   *  down and extends left, for a trigger near the top-right of the screen;
   *  'rail' pops upward and extends right, for a trigger pinned near the
   *  bottom-left of the viewport (e.g. the left icon rail); 'menu-left'
   *  drops down and extends right, for a trigger near the top-left of the
   *  screen (e.g. the mobile hamburger button). */
  placement?: 'header' | 'rail' | 'menu-left';
  /** Ref to the button that opens/closes this menu. Excluded from the
   *  outside-click check below - without it, clicking the trigger again to
   *  close the menu registers as an "outside" click first (mousedown fires
   *  before click), so onClose() runs, then the trigger's own onClick
   *  toggle fires right after and flips it back open. Net effect: the menu
   *  never closes from re-clicking the avatar, only from clicking away. */
  triggerRef?: React.RefObject<HTMLElement>;
}

export function AccountMenu({ user, open, onClose, onLogout, placement = 'header', triggerRef }: AccountMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const { isDark, toggle } = useTheme();

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      if (ref.current && !ref.current.contains(target) && !triggerRef?.current?.contains(target)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open, onClose, triggerRef]);

  if (!open) return null;

  const itemClass =
    'flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium text-left transition-colors';

  return (
    <div
      ref={ref}
      className={`absolute w-80 max-w-[88vw] oc-card p-2 z-50 shadow-lg ${
        placement === 'rail' ? 'left-0 bottom-full mb-2' : placement === 'menu-left' ? 'left-0 top-full mt-2' : 'right-0 top-full mt-2'
      }`}
      role="menu"
    >
      <Link
        href={`/profile/${user.username}`}
        onClick={onClose}
        className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-black/5 transition-colors"
        role="menuitem"
      >
        <span className="oc-orbit-ring w-10 h-10 shrink-0">
          <span className="oc-orbit-inner w-full h-full flex">
            <img
              src={user.avatarUrl || '/placeholder-user.svg'}
              alt=""
              className="w-full h-full rounded-full object-cover"
              style={{ objectPosition: `${user.avatarPositionX ?? 50}% ${user.avatarPositionY ?? 50}%` }}
            />
          </span>
        </span>
        <span className="font-display font-semibold text-base" style={{ color: 'var(--oc-ink)' }}>
          {user.displayName}
        </span>
      </Link>

      <div className="my-2 border-t" style={{ borderColor: 'var(--oc-line)' }} />

      {user.role === 'admin' && (
        <Link
          href="/admin"
          onClick={onClose}
          className={itemClass}
          style={{ color: 'var(--oc-ink)' }}
          role="menuitem"
        >
          <span
            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
            style={{ background: 'var(--oc-line)' }}
          >
            <ShieldCheck size={18} />
          </span>
          Admin panel
        </Link>
      )}

      <Link
        href="/settings"
        onClick={onClose}
        className={itemClass}
        style={{ color: 'var(--oc-ink)' }}
        role="menuitem"
      >
        <span
          className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
          style={{ background: 'var(--oc-line)' }}
        >
          <Settings size={18} />
        </span>
        Settings &amp; privacy
      </Link>

      <Link
        href="/help"
        onClick={onClose}
        className={itemClass}
        style={{ color: 'var(--oc-ink)' }}
        role="menuitem"
      >
        <span
          className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
          style={{ background: 'var(--oc-line)' }}
        >
          <HelpCircle size={18} />
        </span>
        Help &amp; support
      </Link>

      <button
        type="button"
        onClick={toggle}
        className={itemClass}
        style={{ color: 'var(--oc-ink)' }}
        role="menuitem"
      >
        <span
          className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
          style={{ background: 'var(--oc-line)' }}
        >
          {isDark ? <Sun size={18} /> : <Moon size={18} />}
        </span>
        Display &amp; accessibility
        <span className="ml-auto text-xs oc-muted">{isDark ? 'Dark' : 'Light'}</span>
      </button>

      <a
        href="mailto:noreply.onecircle@gmail.com?subject=OneCircle%20feedback"
        className={itemClass}
        style={{ color: 'var(--oc-ink)' }}
        role="menuitem"
      >
        <span
          className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
          style={{ background: 'var(--oc-line)' }}
        >
          <MessageSquareWarning size={18} />
        </span>
        Give feedback
      </a>

      <div className="my-2 border-t" style={{ borderColor: 'var(--oc-line)' }} />

      <button
        type="button"
        onClick={onLogout}
        className={itemClass}
        style={{ color: 'var(--oc-ink)' }}
        role="menuitem"
      >
        <span
          className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
          style={{ background: 'var(--oc-line)' }}
        >
          <LogOut size={18} />
        </span>
        Log out
      </button>
    </div>
  );
}
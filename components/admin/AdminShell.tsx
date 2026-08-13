'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LayoutDashboard, Flag, BadgeCheck, ArrowLeft, Loader2 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

const NAV = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { href: '/admin/reports', label: 'Reports', icon: Flag, exact: false },
  { href: '/admin/verifications', label: 'Verifications', icon: BadgeCheck, exact: false },
  // Future admin tools (user management, content moderation, etc.) slot in
  // here as new nav entries pointing at new /admin/* pages.
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!loading && (!user || user.role !== 'admin')) {
      router.replace('/feed');
    }
  }, [loading, user, router]);

  if (loading || !user || user.role !== 'admin') {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--oc-paper)' }}>
        <Loader2 className="animate-spin" size={24} style={{ color: 'var(--oc-violet)' }} />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex" style={{ background: 'var(--oc-paper)' }}>
      <aside
        className="w-60 shrink-0 hidden md:flex flex-col p-4 border-r"
        style={{ borderColor: 'var(--oc-line)' }}
      >
        <Link href="/feed" className="flex items-center gap-2 text-sm oc-muted mb-6 hover:opacity-70">
          <ArrowLeft size={16} />
          Back to OneCircle
        </Link>
        <p className="text-xs font-semibold uppercase tracking-wide oc-muted mb-2 px-2">Administration</p>
        <nav className="space-y-1">
          {NAV.map(({ href, label, icon: Icon, exact }) => {
            const active = exact ? pathname === href : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors"
                style={{
                  background: active ? 'rgba(109, 74, 255, 0.1)' : 'transparent',
                  color: active ? 'var(--oc-violet)' : 'var(--oc-ink)',
                }}
              >
                <Icon size={17} />
                {label}
              </Link>
            );
          })}
        </nav>
      </aside>

      <div className="flex-1 min-w-0">
        {/* Mobile top bar */}
        <div
          className="md:hidden flex items-center gap-3 px-4 py-3 border-b sticky top-0 z-10"
          style={{ background: 'var(--oc-paper-raised)', borderColor: 'var(--oc-line)' }}
        >
          <Link href="/feed" className="oc-muted">
            <ArrowLeft size={18} />
          </Link>
          <span className="font-display font-bold text-sm" style={{ color: 'var(--oc-ink)' }}>
            Administration
          </span>
        </div>
        <div className="md:hidden flex gap-1 px-3 py-2 overflow-x-auto border-b" style={{ borderColor: 'var(--oc-line)' }}>
          {NAV.map(({ href, label, exact }) => {
            const active = exact ? pathname === href : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className="px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap"
                style={{
                  background: active ? 'var(--oc-violet)' : 'var(--oc-line)',
                  color: active ? '#FFFFFF' : 'var(--oc-ink)',
                }}
              >
                {label}
              </Link>
            );
          })}
        </div>

        <main className="p-4 md:p-8 max-w-5xl mx-auto">{children}</main>
      </div>
    </div>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Users, Flag, BadgeCheck, UserCheck, Ban, Loader2 } from 'lucide-react';

interface Stats {
  users: { total: number; active: number; suspended: number; verified: number; newToday: number };
  reports: { total: number; pending: number };
  verifications: { total: number; pending: number };
}

function StatCard({
  icon: Icon,
  label,
  value,
  accent,
  href,
}: {
  icon: any;
  label: string;
  value: number;
  accent?: string;
  href?: string;
}) {
  const content = (
    <div className="oc-card p-5 flex items-center gap-4">
      <div
        className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
        style={{ background: accent ? `${accent}1A` : 'var(--oc-line)', color: accent || 'var(--oc-ink)' }}
      >
        <Icon size={20} />
      </div>
      <div>
        <p className="text-2xl font-display font-bold" style={{ color: 'var(--oc-ink)' }}>
          {value.toLocaleString()}
        </p>
        <p className="text-xs oc-muted">{label}</p>
      </div>
    </div>
  );
  return href ? <Link href={href}>{content}</Link> : content;
}

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/admin/stats');
        if (res.ok) setStats(await res.json());
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <div>
      <h1 className="font-display font-bold text-2xl mb-1" style={{ color: 'var(--oc-ink)' }}>
        Dashboard
      </h1>
      <p className="text-sm oc-muted mb-6">An overview of OneCircle right now.</p>

      {loading || !stats ? (
        <div className="flex justify-center py-16">
          <Loader2 className="animate-spin" size={24} style={{ color: 'var(--oc-violet)' }} />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-8">
            <StatCard icon={Users} label="Total users" value={stats.users.total} accent="#6D4AFF" />
            <StatCard icon={UserCheck} label="New today" value={stats.users.newToday} accent="#14B8A6" />
            <StatCard icon={Ban} label="Suspended" value={stats.users.suspended} accent="#E6484B" />
            <StatCard
              icon={Flag}
              label="Pending reports"
              value={stats.reports.pending}
              accent="#E6484B"
              href="/admin/reports?status=pending"
            />
            <StatCard
              icon={BadgeCheck}
              label="Pending verifications"
              value={stats.verifications.pending}
              accent="#1D9BF0"
              href="/admin/verifications?status=pending"
            />
            <StatCard icon={BadgeCheck} label="Verified users" value={stats.users.verified} accent="#1D9BF0" />
          </div>

          <div className="oc-card p-5">
            <h2 className="font-display font-semibold text-base mb-3" style={{ color: 'var(--oc-ink)' }}>
              Quick links
            </h2>
            <div className="flex flex-wrap gap-2">
              <Link href="/admin/reports?status=pending" className="oc-btn-ghost text-sm">
                Review pending reports ({stats.reports.pending})
              </Link>
              <Link href="/admin/verifications?status=pending" className="oc-btn-ghost text-sm">
                Review pending verifications ({stats.verifications.pending})
              </Link>
            </div>
            <p className="text-xs oc-muted mt-4">
              More administration tools (user management, content moderation, and beyond) will show up here as
              they're added.
            </p>
          </div>
        </>
      )}
    </div>
  );
}

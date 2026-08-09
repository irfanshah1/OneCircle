'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { Header } from '@/components/Header';
import { Sidebar } from '@/components/Sidebar';

const TYPE_LABEL: Record<string, string> = {
  community: 'Community',
  educational: 'Educational',
  business: 'Business',
};

function CircleCard({ circle }: { circle: any }) {
  return (
    <Link
      href={`/circles/${circle.slug}`}
      className="bg-white rounded-lg shadow overflow-hidden hover:shadow-md transition-shadow block"
    >
      <div
        className="h-24 bg-gradient-to-r from-blue-500 to-indigo-500 bg-cover bg-center"
        style={circle.cover_image_url ? { backgroundImage: `url(${circle.cover_image_url})` } : undefined}
      />
      <div className="p-3">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-blue-50 text-blue-600">
            {TYPE_LABEL[circle.type] || 'Community'}
          </span>
          {circle.privacy === 'private' && (
            <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">Private</span>
          )}
        </div>
        <h3 className="font-semibold text-gray-900 truncate">{circle.name}</h3>
        <p className="text-sm text-gray-500 mt-0.5">
          {circle.member_count} {circle.member_count === 1 ? 'member' : 'members'}
        </p>
        {circle.my_role && circle.my_status === 'active' && (
          <p className="text-xs text-blue-600 mt-1 font-medium">
            {circle.my_role === 'member' ? 'Joined' : `You're ${circle.my_role}`}
          </p>
        )}
        {circle.my_status === 'pending' && (
          <p className="text-xs text-amber-600 mt-1 font-medium">Request pending</p>
        )}
      </div>
    </Link>
  );
}

export default function CirclesPage() {
  const router = useRouter();
  const { user, isAuthenticated, loading: authLoading, logout } = useAuth();
  const [tab, setTab] = useState<'discover' | 'mine'>('discover');
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [circles, setCircles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ scope: tab });
      if (q) params.set('q', q);
      if (type) params.set('type', type);
      const res = await fetch(`/api/circles?${params.toString()}`);
      const data = await res.json();
      setCircles(Array.isArray(data) ? data : []);
    } catch {
      setCircles([]);
    } finally {
      setLoading(false);
    }
  }, [tab, q, type]);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      router.push('/login');
      return;
    }
    load();
  }, [authLoading, isAuthenticated, router, load]);

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  return (
    <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
      <Header user={user} onLogout={handleLogout} />
      <div className="max-w-[1440px] mx-auto px-3 py-6 flex gap-6 items-start">
        {user && <Sidebar user={user} />}
        <main className="flex-1 min-w-0 max-w-4xl mx-auto lg:mx-0">
          <div className="flex items-center justify-between gap-2 flex-wrap mb-4">
            <h1 className="text-2xl font-bold" style={{ color: 'var(--oc-ink)' }}>Circles</h1>
            <Link
              href="/circles/create"
              className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2 rounded-lg whitespace-nowrap"
            >
              + Create Circle
            </Link>
          </div>

          <div className="flex gap-2 mb-4 border-b border-gray-200">
            {(['discover', 'mine'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px ${
                  tab === t ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500'
                }`}
              >
                {t === 'discover' ? 'Discover' : 'My Circles'}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2 mb-6">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load()}
              placeholder="Search circles..."
              className="flex-1 min-w-[140px] border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="border border-gray-200 rounded-lg px-3 py-2 text-sm flex-1 min-w-[120px] sm:flex-none sm:w-auto"
            >
              <option value="">All types</option>
              <option value="community">Community</option>
              <option value="educational">Educational</option>
              <option value="business">Business</option>
            </select>
            <button
              onClick={load}
              className="bg-gray-900 text-white text-sm font-medium px-4 py-2 rounded-lg w-full sm:w-auto"
            >
              Search
            </button>
          </div>

          {loading ? (
            <p className="text-gray-500 text-sm">Loading circles...</p>
          ) : circles.length === 0 ? (
            <p className="text-gray-500 text-sm">No circles found.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {circles.map((c) => (
                <CircleCard key={c.id} circle={c} />
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

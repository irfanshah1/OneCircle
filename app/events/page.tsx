'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarDays, MapPin, Video, Plus } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { Header } from '@/components/Header';
import { OptimizedImage } from '@/components/OptimizedImage';
import { CreateEventModal } from '@/components/CreateEventModal';
import { EventsSkeleton } from '@/components/skeletons/EventsSkeleton';

interface EventRow {
  id: number;
  host_user_id: number;
  title: string;
  description: string | null;
  cover_image_url: string | null;
  location: string | null;
  is_online: number;
  online_link: string | null;
  start_time: string;
  end_time: string | null;
  privacy: string;
  host_username: string;
  host_display_name: string;
  host_avatar_url: string | null;
  my_response: 'invited' | 'going' | 'interested' | 'not_going' | null;
  going_count: number;
  interested_count: number;
}

function formatWhen(start: string) {
  const d = new Date(start.replace(' ', 'T'));
  return d.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function EventCard({ event, onResponded }: { event: EventRow; onResponded: (id: number, r: string) => void }) {
  const [pending, setPending] = useState(false);

  const respond = async (response: 'going' | 'interested' | 'not_going') => {
    if (pending) return;
    setPending(true);
    onResponded(event.id, response); // optimistic
    try {
      await fetch(`/api/events/${event.id}/respond`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ response }),
      });
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="oc-card overflow-hidden flex flex-col">
      <div className="relative w-full h-32" style={{ background: 'var(--oc-line)' }}>
        {event.cover_image_url ? (
          <OptimizedImage src={event.cover_image_url} alt="" className="object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <CalendarDays size={28} style={{ color: 'var(--oc-ink-muted)' }} />
          </div>
        )}
      </div>
      <div className="p-3 flex-1 flex flex-col">
        <p className="text-xs font-semibold" style={{ color: 'var(--oc-violet)' }}>{formatWhen(event.start_time)}</p>
        <p className="font-semibold text-sm mt-0.5 mb-1" style={{ color: 'var(--oc-ink)' }}>{event.title}</p>
        <p className="text-xs flex items-center gap-1 mb-2" style={{ color: 'var(--oc-ink-muted)' }}>
          {event.is_online ? <Video size={12} /> : <MapPin size={12} />}
          {event.is_online ? 'Online event' : event.location || 'Location TBD'}
        </p>
        <p className="text-xs mb-3" style={{ color: 'var(--oc-ink-muted)' }}>
          {event.going_count} going · {event.interested_count} interested
        </p>

        <div className="mt-auto flex gap-2">
          <button
            onClick={() => respond('going')}
            className="flex-1 py-1.5 rounded-lg text-xs font-semibold"
            style={{
              background: event.my_response === 'going' ? 'var(--oc-violet)' : 'var(--oc-line)',
              color: event.my_response === 'going' ? '#fff' : 'var(--oc-ink)',
            }}
          >
            Going
          </button>
          <button
            onClick={() => respond('interested')}
            className="flex-1 py-1.5 rounded-lg text-xs font-semibold"
            style={{
              background: event.my_response === 'interested' ? 'var(--oc-violet)' : 'var(--oc-line)',
              color: event.my_response === 'interested' ? '#fff' : 'var(--oc-ink)',
            }}
          >
            Interested
          </button>
        </div>
      </div>
    </div>
  );
}

export default function EventsPage() {
  const { user, logout, loading: authLoading } = useAuth();
  const router = useRouter();
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const [events, setEvents] = useState<EventRow[] | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const load = (scope: 'upcoming' | 'past') => {
    setEvents(null);
    fetch(`/api/events?scope=${scope}`)
      .then((res) => (res.ok ? res.json() : { events: [] }))
      .then((data) => setEvents(data.events || []))
      .catch(() => setEvents([]));
  };

  useEffect(() => {
    if (user) load(tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, tab]);

  const handleResponded = (id: number, response: string) => {
    setEvents((prev) => (prev || []).map((e) => (e.id === id ? { ...e, my_response: response as any } : e)));
  };

  if (authLoading || !user) {
    return <EventsSkeleton user={user} onLogout={() => { logout(); router.push('/login'); }} />;
  }

  return (
    <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
      <Header user={user} onLogout={() => { logout(); router.push('/login'); }} />

      <div className="max-w-5xl mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-4">
          <h1 className="font-display font-bold text-2xl" style={{ color: 'var(--oc-ink)' }}>Events</h1>
          <button
            onClick={() => setShowCreate(true)}
            className="oc-btn-primary flex items-center gap-1.5 px-3 py-2 text-sm"
          >
            <Plus size={16} /> Create event
          </button>
        </div>

        <div className="flex gap-2 mb-6">
          <button
            onClick={() => setTab('upcoming')}
            className="px-4 py-2 rounded-full text-sm font-semibold"
            style={{
              background: tab === 'upcoming' ? 'var(--oc-violet)' : 'var(--oc-line)',
              color: tab === 'upcoming' ? '#fff' : 'var(--oc-ink)',
            }}
          >
            Upcoming
          </button>
          <button
            onClick={() => setTab('past')}
            className="px-4 py-2 rounded-full text-sm font-semibold"
            style={{
              background: tab === 'past' ? 'var(--oc-violet)' : 'var(--oc-line)',
              color: tab === 'past' ? '#fff' : 'var(--oc-ink)',
            }}
          >
            Past
          </button>
        </div>

        {events === null ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className="oc-card h-56 animate-pulse" style={{ background: 'var(--oc-paper-raised)' }} />
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="oc-card p-10 text-center">
            <CalendarDays size={32} className="mx-auto mb-3" style={{ color: 'var(--oc-ink-muted)' }} />
            <p style={{ color: 'var(--oc-ink)' }} className="font-semibold mb-1">
              {tab === 'upcoming' ? 'No upcoming events' : 'No past events'}
            </p>
            <p className="text-sm" style={{ color: 'var(--oc-ink-muted)' }}>
              {tab === 'upcoming' ? 'Create one, or wait for a friend to invite you.' : 'Events you attended will show up here.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {events.map((event) => (
              <EventCard key={event.id} event={event} onResponded={handleResponded} />
            ))}
          </div>
        )}
      </div>

      {showCreate && (
        <CreateEventModal
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            setShowCreate(false);
            setTab('upcoming');
            load('upcoming');
          }}
        />
      )}
    </div>
  );
}

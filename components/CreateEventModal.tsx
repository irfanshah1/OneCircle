'use client';

import React, { useState } from 'react';
import { X } from 'lucide-react';

interface CreateEventModalProps {
  onClose: () => void;
  onCreated: () => void;
}

export function CreateEventModal({ onClose, onCreated }: CreateEventModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [isOnline, setIsOnline] = useState(false);
  const [onlineLink, setOnlineLink] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [privacy, setPrivacy] = useState<'public' | 'friends' | 'only_me'>('friends');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    if (!title.trim()) {
      setError('Give your event a title');
      return;
    }
    if (!startTime) {
      setError('Pick a start time');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description: description || null,
          location: location || null,
          isOnline,
          onlineLink: isOnline ? onlineLink || null : null,
          startTime: new Date(startTime).toISOString().slice(0, 19).replace('T', ' '),
          endTime: endTime ? new Date(endTime).toISOString().slice(0, 19).replace('T', ' ') : null,
          privacy,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || 'Failed to create event');
        setSubmitting(false);
        return;
      }
      onCreated();
    } catch {
      setError('Failed to create event');
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ background: 'rgba(0,0,0,0.5)' }}
      onClick={onClose}
    >
      <div
        className="oc-card w-full sm:max-w-md max-h-[90vh] overflow-y-auto rounded-b-none sm:rounded-2xl p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-bold text-lg" style={{ color: 'var(--oc-ink)' }}>Create event</h2>
          <button onClick={onClose} style={{ color: 'var(--oc-ink-muted)' }} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <div className="space-y-3">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Event title"
            className="oc-input w-full px-3 py-2 text-sm"
          />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What's this event about?"
            rows={3}
            className="oc-input w-full px-3 py-2 text-sm"
          />

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs block mb-1" style={{ color: 'var(--oc-ink-muted)' }}>Starts</label>
              <input
                type="datetime-local"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="oc-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs block mb-1" style={{ color: 'var(--oc-ink-muted)' }}>Ends (optional)</label>
              <input
                type="datetime-local"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="oc-input w-full px-3 py-2 text-sm"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm" style={{ color: 'var(--oc-ink)' }}>
            <input type="checkbox" checked={isOnline} onChange={(e) => setIsOnline(e.target.checked)} />
            This is an online event
          </label>

          {isOnline ? (
            <input
              value={onlineLink}
              onChange={(e) => setOnlineLink(e.target.value)}
              placeholder="Meeting link (Zoom, Meet, etc.)"
              className="oc-input w-full px-3 py-2 text-sm"
            />
          ) : (
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Location"
              className="oc-input w-full px-3 py-2 text-sm"
            />
          )}

          <div>
            <label className="text-xs block mb-1" style={{ color: 'var(--oc-ink-muted)' }}>Who can see this</label>
            <select
              value={privacy}
              onChange={(e) => setPrivacy(e.target.value as any)}
              className="oc-input w-full px-3 py-2 text-sm"
            >
              <option value="public">Public</option>
              <option value="friends">Friends</option>
              <option value="only_me">Only me</option>
            </select>
          </div>

          {error && <p className="text-sm" style={{ color: 'var(--oc-danger)' }}>{error}</p>}

          <button onClick={submit} disabled={submitting} className="oc-btn-primary w-full py-2.5">
            {submitting ? 'Creating…' : 'Create event'}
          </button>
        </div>
      </div>
    </div>
  );
}

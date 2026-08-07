'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { Header } from '@/components/Header';

const TYPES = [
  { value: 'community', label: 'Community', desc: 'General discussion group for people with shared interests.' },
  { value: 'educational', label: 'Educational', desc: 'Course, institute, or tuition circle for students & teachers.' },
  { value: 'business', label: 'Business', desc: 'Like a Facebook Page — post updates and ads for your business.' },
];

export default function CreateCirclePage() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState('community');
  const [privacy, setPrivacy] = useState('public');
  const [rules, setRules] = useState<{ title: string; description: string }[]>([]);
  const [ruleTitle, setRuleTitle] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const addRule = () => {
    if (!ruleTitle.trim()) return;
    setRules((r) => [...r, { title: ruleTitle.trim(), description: '' }]);
    setRuleTitle('');
  };

  const submit = async () => {
    if (name.trim().length < 3) {
      setError('Circle name must be at least 3 characters');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/circles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, description, type, privacy, rules }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to create circle');
        return;
      }
      router.push(`/circles/${data.circle.slug}`);
    } catch {
      setError('Failed to create circle');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }}>
      <Header user={user} onLogout={() => { logout(); router.push('/login'); }} />
      <main className="max-w-2xl mx-auto px-4 py-6">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Create a Circle</h1>

        <div className="bg-white rounded-lg shadow p-5 space-y-5">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Circle name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Dhaka Photography Club"
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="What's this circle about?"
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Circle type</label>
            <div className="grid grid-cols-1 gap-2">
              {TYPES.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setType(t.value)}
                  className={`text-left border rounded-lg p-3 ${
                    type === t.value ? 'border-blue-600 bg-blue-50' : 'border-gray-200'
                  }`}
                >
                  <p className="font-medium text-sm text-gray-900">{t.label}</p>
                  <p className="text-xs text-gray-500">{t.desc}</p>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Privacy</label>
            <div className="flex gap-2">
              {[
                { value: 'public', label: 'Public' },
                { value: 'private', label: 'Private' },
                { value: 'secret', label: 'Secret' },
              ].map((p) => (
                <button
                  key={p.value}
                  type="button"
                  onClick={() => setPrivacy(p.value)}
                  className={`px-3 py-1.5 rounded-full text-sm border ${
                    privacy === p.value ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-gray-200 text-gray-600'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-gray-500 mt-1">
              {privacy === 'public' && 'Anyone can find this circle and its posts.'}
              {privacy === 'private' && 'Anyone can find this circle, but must be approved to see posts.'}
              {privacy === 'secret' && 'Only members can find this circle. Join by invite only.'}
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Group rules (optional)</label>
            <div className="flex gap-2 mb-2">
              <input
                value={ruleTitle}
                onChange={(e) => setRuleTitle(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addRule())}
                placeholder="e.g. Be respectful to other members"
                className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={addRule}
                className="bg-gray-900 text-white text-sm px-3 py-2 rounded-lg"
              >
                Add
              </button>
            </div>
            {rules.length > 0 && (
              <ol className="list-decimal list-inside space-y-1">
                {rules.map((r, i) => (
                  <li key={i} className="text-sm text-gray-700 flex items-center justify-between">
                    <span>{r.title}</span>
                    <button
                      onClick={() => setRules((rs) => rs.filter((_, idx) => idx !== i))}
                      className="text-xs text-red-500 ml-2"
                    >
                      remove
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <button
            onClick={submit}
            disabled={submitting}
            className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-medium py-2.5 rounded-lg"
          >
            {submitting ? 'Creating...' : 'Create Circle'}
          </button>
        </div>
      </main>
    </div>
  );
}

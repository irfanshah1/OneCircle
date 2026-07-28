'use client';

import React, { useState } from 'react';
import { AudienceSelector, AudienceValue } from './AudienceSelector';

export function ShareModal({
  postId,
  onClose,
  onShared,
}: {
  postId: number;
  onClose: () => void;
  onShared: () => void;
}) {
  const [caption, setCaption] = useState('');
  const [audience, setAudience] = useState<AudienceValue>({ visibility: 'public', userIds: [], listIds: [] });
  const [sharing, setSharing] = useState(false);

  const submit = async () => {
    setSharing(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          sharePostId: postId,
          shareCaption: caption.trim() || undefined,
          privacy: audience.visibility,
          audienceUserIds: audience.userIds,
          audienceListIds: audience.listIds,
        }),
      });
      if (res.ok) {
        onShared();
        onClose();
      }
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md">
        <div className="p-4 border-b border-gray-200 flex items-center justify-between">
          <h3 className="font-semibold text-gray-900">Share Post</h3>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700">✕</button>
        </div>
        <div className="p-4 space-y-3">
          <AudienceSelector value={audience} onChange={setAudience} />
          <textarea
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Say something about this…"
            rows={3}
            className="w-full border border-gray-200 rounded-lg p-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="p-4 border-t border-gray-200 flex justify-end gap-2">
          <button onClick={onClose} className="px-3 py-1.5 rounded-md text-gray-600 hover:bg-gray-100">
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={sharing}
            className="px-4 py-1.5 rounded-md bg-blue-600 text-white font-medium disabled:opacity-50"
          >
            {sharing ? 'Sharing…' : 'Share Now'}
          </button>
        </div>
      </div>
    </div>
  );
}

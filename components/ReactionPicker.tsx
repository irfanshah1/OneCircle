'use client';

import React, { useRef, useState } from 'react';
import { ThumbsUp } from 'lucide-react';

export const REACTIONS: Record<string, { emoji: string; label: string; color: string }> = {
  like: { emoji: '👍', label: 'Like', color: 'text-blue-600' },
  love: { emoji: '❤️', label: 'Love', color: 'text-red-600' },
  haha: { emoji: '😂', label: 'Haha', color: 'text-amber-500' },
  wow: { emoji: '😮', label: 'Wow', color: 'text-amber-500' },
  sad: { emoji: '😢', label: 'Sad', color: 'text-amber-500' },
  angry: { emoji: '😡', label: 'Angry', color: 'text-orange-700' },
  care: { emoji: '🤗', label: 'Care', color: 'text-amber-500' },
};

export function ReactionPicker({
  myReaction,
  onReact,
  size = 'md',
}: {
  myReaction?: string | null;
  onReact: (type: string) => void;
  size?: 'sm' | 'md';
}) {
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<any>(null);
  const active = myReaction ? REACTIONS[myReaction] : null;

  const openPicker = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setOpen(true);
  };
  const scheduleClose = () => {
    closeTimer.current = setTimeout(() => setOpen(false), 250);
  };

  const emojiSize = size === 'sm' ? 'text-xl' : 'text-3xl';

  return (
    <div className="relative inline-block" onMouseEnter={openPicker} onMouseLeave={scheduleClose}>
      {open && (
        <div
          className="absolute bottom-full left-0 mb-1 bg-white border border-gray-200 rounded-full shadow-lg flex gap-1 px-2 py-1.5 z-20 animate-[reaction-pop_0.15s_ease-out]"
          style={{ animation: 'reactionTrayIn 120ms ease-out' }}
        >
          {Object.entries(REACTIONS).map(([type, r]) => (
            <button
              key={type}
              type="button"
              onClick={() => {
                onReact(type);
                setOpen(false);
              }}
              title={r.label}
              className={`${emojiSize} leading-none transition-transform duration-150 hover:-translate-y-2 hover:scale-125 active:scale-90`}
            >
              {r.emoji}
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        onClick={() => onReact(myReaction || 'like')}
        className={`flex items-center gap-1.5 font-semibold transition ${
          active ? active.color : 'text-gray-600'
        }`}
      >
        {active ? <span className="text-lg leading-none">{active.emoji}</span> : <ThumbsUp size={16} />}
        {active ? active.label : 'Like'}
      </button>
      <style jsx global>{`
        @keyframes reactionTrayIn {
          from {
            opacity: 0;
            transform: translateY(6px) scale(0.85);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
      `}</style>
    </div>
  );
}

export function ReactionSummary({ counts }: { counts: Record<string, number> }) {
  const entries = Object.entries(counts).filter(([, c]) => c > 0);
  if (entries.length === 0) return null;
  const top = entries.sort((a, b) => b[1] - a[1]).slice(0, 3);
  const total = entries.reduce((s, [, c]) => s + c, 0);
  return (
    <span className="inline-flex items-center gap-1">
      <span className="inline-flex -space-x-1">
        {top.map(([type]) => (
          <span key={type} className="text-sm">
            {REACTIONS[type]?.emoji}
          </span>
        ))}
      </span>
      {total}
    </span>
  );
}

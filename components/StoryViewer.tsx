'use client';

import React from 'react';

export interface StoryGroup {
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  has_unseen: boolean;
  stories: { id: number; media_url: string; caption: string | null }[];
}

/**
 * Simple full-screen single-story viewer - same UI StoriesTray already
 * used, pulled out so the profile page's avatar ring can open the same
 * viewer without re-implementing it.
 */
export function StoryViewer({ group, onClose }: { group: StoryGroup; onClose: () => void }) {
  return (
    <div className="fixed inset-0 bg-black/90 z-[100] flex items-center justify-center" onClick={onClose}>
      <div className="relative max-w-md w-full mx-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 mb-2 px-1">
          <div className="w-8 h-8 rounded-full overflow-hidden bg-gray-700">
            {group.avatar_url && <img src={group.avatar_url} alt="" className="w-full h-full object-cover" />}
          </div>
          <span className="text-white font-semibold text-sm">{group.display_name}</span>
          <button className="ml-auto text-white text-xl px-2" onClick={onClose}>
            ×
          </button>
        </div>
        <img
          src={group.stories[0]?.media_url}
          alt=""
          className="w-full max-h-[80vh] object-contain rounded-lg bg-black"
        />
        {group.stories[0]?.caption && <p className="text-white text-center mt-2">{group.stories[0].caption}</p>}
      </div>
    </div>
  );
}

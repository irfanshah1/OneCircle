'use client';

import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import type { User } from '@/hooks/useAuth';

interface StoryGroup {
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  has_unseen: boolean;
  stories: { id: number; media_url: string; caption: string | null }[];
}

export function StoriesTray({ user }: { user: User | null }) {
  const [groups, setGroups] = useState<StoryGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeGroup, setActiveGroup] = useState<StoryGroup | null>(null);

  useEffect(() => {
    fetchStories();
  }, []);

  const fetchStories = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/stories', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        setGroups(await res.json());
      }
    } catch {
      // Fail quietly - stories are a nice-to-have, not core feed functionality
    } finally {
      setLoading(false);
    }
  };

  if (loading) return null;

  return (
    <div className="bg-white rounded-lg shadow mb-4 p-3">
      <div className="flex gap-3 overflow-x-auto pb-1">
        {/* "Your story" / add-story tile */}
        <div className="flex-shrink-0 flex flex-col items-center gap-1 w-16">
          <div className="relative">
            <div className="w-14 h-14 rounded-full bg-gray-200 flex items-center justify-center overflow-hidden border-2 border-gray-200">
              {user?.avatarUrl ? (
                <img src={user.avatarUrl} alt="" className="w-full h-full object-cover" />
              ) : (
                <span className="text-gray-500 font-bold">{user?.displayName?.[0]}</span>
              )}
            </div>
            <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-blue-600 rounded-full flex items-center justify-center border-2 border-white">
              <Plus size={12} className="text-white" />
            </div>
          </div>
          <span className="text-xs text-gray-600 truncate w-full text-center">Your story</span>
        </div>

        {groups.map((g) => (
          <button
            key={g.user_id}
            onClick={() => setActiveGroup(g)}
            className="flex-shrink-0 flex flex-col items-center gap-1 w-16"
          >
            <div
              className={`w-14 h-14 rounded-full p-0.5 ${
                g.has_unseen
                  ? 'bg-gradient-to-tr from-yellow-400 via-pink-500 to-purple-600'
                  : 'bg-gray-300'
              }`}
            >
              <div className="w-full h-full rounded-full overflow-hidden bg-gray-100 border-2 border-white">
                {g.avatar_url ? (
                  <img src={g.avatar_url} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-gray-500 font-bold">
                    {g.display_name?.[0]}
                  </div>
                )}
              </div>
            </div>
            <span className="text-xs text-gray-600 truncate w-full text-center">
              {g.display_name}
            </span>
          </button>
        ))}
      </div>

      {/* Simple full-screen story viewer */}
      {activeGroup && (
        <div
          className="fixed inset-0 bg-black/90 z-[100] flex items-center justify-center"
          onClick={() => setActiveGroup(null)}
        >
          <div className="relative max-w-md w-full mx-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 mb-2 px-1">
              <div className="w-8 h-8 rounded-full overflow-hidden bg-gray-700">
                {activeGroup.avatar_url && (
                  <img src={activeGroup.avatar_url} alt="" className="w-full h-full object-cover" />
                )}
              </div>
              <span className="text-white font-semibold text-sm">{activeGroup.display_name}</span>
              <button
                className="ml-auto text-white text-xl px-2"
                onClick={() => setActiveGroup(null)}
              >
                ×
              </button>
            </div>
            <img
              src={activeGroup.stories[0]?.media_url}
              alt=""
              className="w-full max-h-[80vh] object-contain rounded-lg bg-black"
            />
            {activeGroup.stories[0]?.caption && (
              <p className="text-white text-center mt-2">{activeGroup.stories[0].caption}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

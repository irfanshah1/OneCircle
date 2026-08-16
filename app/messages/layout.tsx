'use client';

import React, { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { MessagesRail } from '@/components/messages/MessagesRail';
import { PinGate } from '@/components/messages/PinGate';
import { ConversationList } from '@/components/messages/ConversationList';
import { NotesTray } from '@/components/messages/NotesTray';
import { useAppViewportHeight } from '@/lib/useAppViewportHeight';

// Header, the PIN gate, and the conversation list used to remount on every
// single chat click because /messages and /messages/[id] were separate page
// trees - that's what caused the "full reload" feel (PIN re-check, list
// re-fetch flicker, everything blanking for a beat). Lifting them into this
// layout keeps them mounted across navigation; only the chat pane itself
// (children - ChatWindow, keyed by conversationId) swaps out, exactly like a
// real chat app.
//
// The screen is laid out full-bleed, Instagram-Direct style: a slim left
// icon rail (MessagesRail) instead of the horizontal top Header, with the
// conversation list and chat pane filling the rest of the viewport edge to
// edge - no centered card, no max-width, no outer margin.
export default function MessagesLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, logout, isAuthenticated, loading } = useAuth();
  useAppViewportHeight();

  useEffect(() => {
    if (!loading && !isAuthenticated) router.push('/login');
  }, [loading, isAuthenticated, router]);

  if (loading || !user) {
    return <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }} />;
  }

  const match = pathname.match(/^\/messages\/([^/]+)/);
  const activeId = match ? match[1] : undefined;

  return (
    <div className="oc-app-height flex" style={{ background: 'var(--oc-paper)' }}>
      <MessagesRail user={user} onLogout={() => { logout(); router.push('/login'); }} />
      <div className="flex-1 flex min-h-0 min-w-0">
        <PinGate>
          <div className="flex w-full h-full min-h-0">
            <div className={activeId ? 'hidden md:block w-[360px] shrink-0 h-full min-h-0' : 'w-full md:w-[360px] shrink-0 h-full min-h-0'}>
              <ConversationList
                activeId={activeId}
                myUserId={user.id}
                belowBranding={
                  <NotesTray
                    currentUserId={user.id}
                    currentUserAvatarUrl={user.avatarUrl}
                    currentUserAvatarPosition={{ x: user.avatarPositionX, y: user.avatarPositionY }}
                  />
                }
              />
            </div>
            {activeId ? (
              <div className="flex-1 flex min-h-0 min-w-0">{children}</div>
            ) : (
              <div className="hidden md:flex flex-1 items-center justify-center flex-col gap-3">{children}</div>
            )}
          </div>
        </PinGate>
      </div>
    </div>
  );
}

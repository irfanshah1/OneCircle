'use client';

import React, { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { Header } from '@/components/Header';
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
    <div className="oc-app-height flex flex-col" style={{ background: 'var(--oc-paper)' }}>
      <Header user={user} onLogout={() => { logout(); router.push('/login'); }} />
      <div className="flex-1 flex min-h-0 max-w-5xl mx-auto w-full oc-card my-0 md:my-4 overflow-hidden">
        <PinGate>
          <div className="flex w-full h-full min-h-0">
            <div className={activeId ? 'hidden md:block w-80 shrink-0 h-full min-h-0' : 'w-full md:w-80 shrink-0 h-full min-h-0'}>
              <ConversationList activeId={activeId} belowBranding={<NotesTray currentUserId={user.id} />} />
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

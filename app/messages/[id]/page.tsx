'use client';

import React, { useEffect, use } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { Header } from '@/components/Header';
import { PinGate } from '@/components/messages/PinGate';
import { ConversationList } from '@/components/messages/ConversationList';
import { NotesTray } from '@/components/messages/NotesTray';
import { ChatWindow } from '@/components/messages/ChatWindow';
import { useAppViewportHeight } from '@/lib/useAppViewportHeight';

export default function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: conversationId } = use(params);
  const router = useRouter();
  const { user, logout, isAuthenticated, loading } = useAuth();
  useAppViewportHeight();

  useEffect(() => {
    if (!loading && !isAuthenticated) router.push('/login');
  }, [loading, isAuthenticated, router]);

  if (loading || !user) {
    return <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }} />;
  }

  return (
    <div className="oc-app-height flex flex-col" style={{ background: 'var(--oc-paper)' }}>
      <Header user={user} onLogout={() => { logout(); router.push('/login'); }} />
      <div className="flex-1 flex min-h-0 max-w-5xl mx-auto w-full oc-card my-0 md:my-4 overflow-hidden">
        <PinGate>
          <div className="flex w-full h-full min-h-0">
            <div className="hidden md:block w-80 shrink-0 h-full min-h-0">
              <ConversationList activeId={conversationId} belowBranding={<NotesTray currentUserId={user.id} />} />
            </div>
            <ChatWindow conversationId={conversationId} />
          </div>
        </PinGate>
      </div>
    </div>
  );
}

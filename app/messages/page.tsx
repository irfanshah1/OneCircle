'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Send } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { Header } from '@/components/Header';
import { PinGate } from '@/components/messages/PinGate';
import { ConversationList } from '@/components/messages/ConversationList';
import { NotesTray } from '@/components/messages/NotesTray';
import { useAppViewportHeight } from '@/lib/useAppViewportHeight';

export default function MessagesPage() {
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
            <div className="w-full md:w-80 shrink-0 h-full min-h-0 flex flex-col">
              <NotesTray currentUserId={user.id} />
              <div className="flex-1 min-h-0">
                <ConversationList />
              </div>
            </div>
            <div className="hidden md:flex flex-1 items-center justify-center flex-col gap-3">
              <div className="w-20 h-20 rounded-full flex items-center justify-center" style={{ border: '2px solid var(--oc-ink)' }}>
                <Send size={32} />
              </div>
              <p className="font-display font-bold text-lg" style={{ color: 'var(--oc-ink)' }}>Your messages</p>
              <p className="text-sm oc-muted">Send a message to start a chat.</p>
            </div>
          </div>
        </PinGate>
      </div>
    </div>
  );
}

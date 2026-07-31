'use client';

import React, { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Send } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { Header } from '@/components/Header';
import { PinGate } from '@/components/messages/PinGate';
import { ConversationList } from '@/components/messages/ConversationList';
import { chatFetch } from '@/lib/chatDevice';

// Rendered only once PinGate has unlocked (it lives inside <PinGate>).
// Picks up `?startConversationWith=<userId>`, left by the profile page's
// Message button for the rare case where this device still needed PIN
// verification, and finishes starting that conversation now that we're
// unlocked - so the person still lands straight in the thread instead of
// an empty inbox.
function PendingConversationRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const targetUserId = searchParams.get('startConversationWith');

  useEffect(() => {
    if (!targetUserId) return;
    let cancelled = false;
    (async () => {
      const { res } = await chatFetch('/api/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: parseInt(targetUserId, 10) }),
      });
      if (cancelled) return;
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.conversationId) {
        router.replace(`/messages/${data.conversationId}`);
      } else {
        router.replace('/messages');
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetUserId]);

  return null;
}

function MessagesPageInner() {
  const router = useRouter();
  const { user, logout, isAuthenticated, loading } = useAuth();

  useEffect(() => {
    if (!loading && !isAuthenticated) router.push('/login');
  }, [loading, isAuthenticated, router]);

  if (loading || !user) {
    return <div className="min-h-screen" style={{ background: 'var(--oc-paper)' }} />;
  }

  return (
    <div className="h-screen flex flex-col" style={{ background: 'var(--oc-paper)' }}>
      <Header user={user} onLogout={() => { logout(); router.push('/login'); }} />
      <div className="flex-1 flex min-h-0 max-w-5xl mx-auto w-full oc-card my-0 md:my-4 overflow-hidden">
        <PinGate>
          <PendingConversationRedirect />
          <div className="flex w-full h-full min-h-0">
            <div className="w-full md:w-80 shrink-0 h-full min-h-0">
              <ConversationList />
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

// useSearchParams() (used by PendingConversationRedirect further down the
// tree) opts this route out of static rendering unless wrapped in
// Suspense - same pattern as app/search/page.tsx.
export default function MessagesPage() {
  return (
    <Suspense fallback={<div className="min-h-screen" style={{ background: 'var(--oc-paper)' }} />}>
      <MessagesPageInner />
    </Suspense>
  );
}
'use client';

import React from 'react';
import { Send } from 'lucide-react';

// Header/PinGate/ConversationList now live in app/messages/layout.tsx and
// stay mounted across navigation - this route only supplies the empty-state
// content for the right-hand pane on desktop (hidden on mobile, where the
// conversation list takes the full screen until a chat is opened).
export default function MessagesPage() {
  return (
    <>
      <div className="w-20 h-20 rounded-full flex items-center justify-center" style={{ border: '2px solid var(--oc-ink)' }}>
        <Send size={32} />
      </div>
      <p className="font-display font-bold text-lg" style={{ color: 'var(--oc-ink)' }}>Your messages</p>
      <p className="text-sm oc-muted">Send a message to start a chat.</p>
    </>
  );
}

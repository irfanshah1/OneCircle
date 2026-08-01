'use client';

import React, { use } from 'react';
import { ChatWindow } from '@/components/messages/ChatWindow';

// Header/PinGate/ConversationList live in app/messages/layout.tsx and stay
// mounted across chat switches; this route only swaps in the ChatWindow for
// the selected conversation, so switching chats is instant instead of a
// full-page reload.
export default function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: conversationId } = use(params);
  return <ChatWindow conversationId={conversationId} />;
}

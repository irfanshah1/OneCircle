// -----------------------------------------------------------------------
// Tiny cross-component event bus for the messages screen.
//
// ChatWindow and ConversationList are siblings under app/messages/layout.tsx
// with no shared state - ConversationList only learns about a new message
// via its own ACTIVE_STATUS_POLL_MS (5s) refetch. That's fine for messages
// arriving from someone else, but it means sending a message yourself left
// the sidebar's last-message preview looking stale for up to 5 seconds,
// which reads as broken/inconsistent next to how instantly the message
// itself now appears in the thread. This lets ChatWindow nudge the list to
// refetch the moment a send is confirmed, without wiring a full store.
// -----------------------------------------------------------------------

type Listener = () => void;
const listeners = new Set<Listener>();

export function notifyConversationsChanged(): void {
  listeners.forEach((fn) => fn());
}

/** Subscribes to conversation-list-should-refresh events. Returns an
 *  unsubscribe function, ready to hand straight to a useEffect cleanup. */
export function onConversationsChanged(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

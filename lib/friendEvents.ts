// Header, RightSidebar, ProfileHoverCard, and app/friends/page each keep
// their own independent friend/request state via plain fetch+useState (not
// useSWRLite, so there's no shared cache to invalidate). Without this, a
// friend action in one of them - send, cancel, accept, decline, unfriend -
// wasn't reflected in the others until their own next poll tick, which
// looked like "accepted but nothing updated." Call refreshFriendState()
// after any successful mutation; call onFriendStateChanged() to subscribe.
const EVENT_NAME = 'oc:friend-state-changed';

export function refreshFriendState() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(EVENT_NAME));
}

export function onFriendStateChanged(handler: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(EVENT_NAME, handler);
  return () => window.removeEventListener(EVENT_NAME, handler);
}

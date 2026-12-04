// Same-browser, cross-tab event bus for the focus timer and today's checklist.
// A small typed message is posted whenever a tab mutates the shared backend
// state (active focus session or a scheduled item's status). Every other open
// tab on the same origin receives it and restores its view from the backend —
// no polling, no duplicate records. The sender never receives its own message,
// so there is no self-loop. Cross-device sync stays conservative: each surface
// also re-checks on window focus / visibility (see FocusTimer and Companion),
// so a phone or native desktop next to this browser still converges.

const CHANNEL_NAME = "onigiri-study-sync";
const CHANNEL =
  typeof window !== "undefined" && "BroadcastChannel" in window ? new BroadcastChannel(CHANNEL_NAME) : null;

export function broadcastSync(type) {
  if (CHANNEL) CHANNEL.postMessage({ type, ts: Date.now() });
}

export function onSyncEvent(handler) {
  if (!CHANNEL) return () => {};
  const listener = (e) => handler(e.data);
  CHANNEL.addEventListener("message", listener);
  return () => CHANNEL.removeEventListener("message", listener);
}
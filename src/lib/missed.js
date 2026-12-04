// Client-side missed classification for display. An item is missed when the
// server already marked it missed OR it is still pending on a day that has
// passed (date < the app's "today"). Done items are never missed. This mirrors
// the server's syncMissed rule but is appToday-aware so the dev simulate-today
// control can show the effect without mutating data.
export function isMissed(it, today) {
  if (!it) return false;
  if (it.status === "done") return false;
  if (it.status === "missed") return true;
  return it.status === "pending" && String(it.date || "").slice(0, 10) < today;
}

export function missedItems(items, today) {
  return (items || []).filter((it) => isMissed(it, today));
}

export function countMissed(items, today) {
  return missedItems(items, today).length;
}
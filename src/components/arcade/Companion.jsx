import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ChevronDown, ChevronUp, Play, Square, RefreshCw, Check } from "lucide-react";
import { startFocus, endFocus, getActiveFocus, focusStats, FOCUS_MILESTONES } from "@/lib/arcade/focus-fns";
import { getTodayChecklist, setItemStatus } from "@/lib/companion-fns";
import { quoteForDate, randomQuote } from "@/lib/arcade/quotes";
import { broadcastSync, onSyncEvent } from "@/lib/arcade/sync";
import PacMan from "@/components/arcade/PacMan";

function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function fmt(ms) {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

// Web prototype of the Pac-Man study companion: a compact floating-style card
// that expands into a miniature dashboard. Reuses the same authenticated
// backend (active focus session, today's checklist) as the website and the
// future native macOS app — no separate data. Server-fn references are held in
// a ref so the load/poll effects run once instead of on every render.
export default function Companion() {
  const fns = useRef({});
  fns.current.start = useServerFn(startFocus);
  fns.current.stop = useServerFn(endFocus);
  fns.current.getActive = useServerFn(getActiveFocus);
  fns.current.getStats = useServerFn(focusStats);
  fns.current.getChecklist = useServerFn(getTodayChecklist);
  fns.current.setItem = useServerFn(setItemStatus);

  const [expanded, setExpanded] = useState(false);
  const [startTs, setStartTs] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [stats, setStats] = useState({ todayMinutes: 0, bestUninterrupted: 0, unlocked: [], totalSessions: 0 });
  const [checklist, setChecklist] = useState({ groups: [], total: 0, done: 0, completion: 0, date: null });
  const [quote, setQuote] = useState(null);
  const [seen, setSeen] = useState([]);
  const [busy, setBusy] = useState(false);

  const restoreActive = useCallback(async () => {
    try {
      const res = await fns.current.getActive({ data: {} });
      setStartTs(res?.session?.started_at ? new Date(res.session.started_at).getTime() : null);
    } catch {
      /* ignore */
    }
  }, []);

  const refreshStats = useCallback(async () => {
    try {
      setStats(await fns.current.getStats({ data: {} }));
    } catch {
      /* ignore */
    }
  }, []);

  const refreshChecklist = useCallback(async (date) => {
    try {
      setChecklist(await fns.current.getChecklist({ data: { date } }));
    } catch {
      /* ignore */
    }
  }, []);

  // Initial load + sync: active session, stats, today's checklist, daily quote.
  useEffect(() => {
    const today = localToday();
    restoreActive();
    refreshStats();
    refreshChecklist(today);
    const q = quoteForDate(today);
    setQuote(q);
    setSeen([q.index]);
    const tick = setInterval(() => setNow(Date.now()), 500);
    const onVis = () => {
      if (document.visibilityState === "visible") {
        restoreActive();
        refreshChecklist(localToday());
      }
    };
    window.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(tick);
      window.removeEventListener("visibilitychange", onVis);
    };
  }, [restoreActive, refreshStats, refreshChecklist]);

  // Date rollover: re-fetch the checklist + quote when the local day changes.
  useEffect(() => {
    const t = setInterval(() => {
      const nt = localToday();
      if (nt !== checklist.date) {
        refreshChecklist(nt);
        const q = quoteForDate(nt);
        setQuote(q);
        setSeen([q.index]);
      }
    }, 60000);
    return () => clearInterval(t);
  }, [checklist.date, refreshChecklist]);

  // Same-browser cross-tab sync: react to focus / checklist changes from other
  // tabs by restoring from the backend. The sender never receives its own
  // message, so there is no self-loop or duplicate request.
  useEffect(() => {
    return onSyncEvent((ev) => {
      if (ev?.type === "focus") {
        restoreActive();
        refreshStats();
      } else if (ev?.type === "checklist") {
        refreshChecklist(localToday());
      }
    });
  }, [restoreActive, refreshStats, refreshChecklist]);

  const elapsedMin = startTs ? (now - startTs) / 60000 : 0;
  const next = FOCUS_MILESTONES.find((m) => elapsedMin < m.minutes);

  const start = async () => {
    try {
      const res = await fns.current.start({ data: {} });
      if (res?.session?.started_at) {
        setStartTs(new Date(res.session.started_at).getTime());
        setNow(Date.now());
        broadcastSync("focus");
      }
    } catch {
      /* ignore */
    }
  };
  const stop = async () => {
    if (!startTs || busy) return;
    setBusy(true);
    try {
      await fns.current.stop({ data: {} });
      setStartTs(null);
      await refreshStats();
      broadcastSync("focus");
    } catch {
      /* ignore */
    }
    setBusy(false);
  };

  const toggle = async (itemId, done) => {
    setChecklist((c) => {
      const doneDelta = done ? 1 : -1;
      const newDone = c.done + doneDelta;
      return {
        ...c,
        groups: c.groups.map((g) => ({
          ...g,
          items: g.items.map((i) => (i.item_id === itemId ? { ...i, done } : i)),
        })),
        done: newDone,
        completion: c.total ? Math.round((newDone / c.total) * 100) : 0,
      };
    });
    try {
      await fns.current.setItem({ data: { itemId, done } });
      await refreshChecklist(localToday());
      broadcastSync("checklist");
    } catch {
      await refreshChecklist(localToday());
    }
  };

  const refreshQuote = () => {
    const q = randomQuote(seen);
    setQuote(q);
    setSeen((s) => [...s, q.index].slice(-12));
  };

  const allDone = checklist.total > 0 && checklist.done === checklist.total;
  const pmState = startTs ? "focusing" : allDone ? "alldone" : "idle";

  return (
    <div className="mx-auto w-full max-w-sm px-3 py-6">
      <div
        className="rounded-3xl border border-yellow-400/30 bg-[#0A0F1E] p-4 text-yellow-100 shadow-[0_0_30px_-10px_rgba(255,212,59,0.4)]"
        style={{ fontFamily: "ui-monospace, 'IBM Plex Mono', monospace" }}
      >
        <div className="flex items-center gap-3">
          <PacMan state={pmState} size={36} />
          <div className="flex-1">
            <p className="text-[9px] uppercase tracking-[0.2em] text-yellow-400/70">Study Companion</p>
            <p className="text-[16px] font-bold text-yellow-300 tabular-nums">{fmt(startTs ? now - startTs : 0)}</p>
          </div>
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            aria-label={expanded ? "Collapse" : "Expand"}
            className="grid h-7 w-7 place-items-center rounded-full border border-yellow-400/30 text-yellow-300 transition-colors hover:bg-yellow-400/10"
          >
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>

        <div className="mt-3 flex items-center justify-between text-[10px] text-yellow-400/70">
          <span>
            {startTs ? (next ? `${next.label} in ${Math.ceil(next.minutes - elapsedMin)}m` : "All rewards reached") : "Idle"}
          </span>
          <span>{checklist.done}/{checklist.total} tasks</span>
        </div>

        <div className="mt-2">
          {!startTs ? (
            <button
              type="button"
              onClick={start}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#FFD43B] py-2 text-[12px] font-bold uppercase tracking-wider text-[#0A0F1E] transition-transform active:scale-95"
            >
              <Play className="h-3.5 w-3.5" fill="currentColor" /> Stay Focused
            </button>
          ) : (
            <button
              type="button"
              onClick={stop}
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-full border border-rose-400 bg-rose-400/10 py-2 text-[12px] font-bold uppercase tracking-wider text-rose-300 transition-transform active:scale-95 disabled:opacity-50"
            >
              <Square className="h-3.5 w-3.5" fill="currentColor" /> Stop Focus
            </button>
          )}
        </div>

        {expanded && (
          <div className="mt-4 space-y-4">
            {/* Reward progress */}
            <div>
              <p className="text-[9px] uppercase tracking-[0.18em] text-yellow-400/70">Rewards</p>
              <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                {FOCUS_MILESTONES.map((m) => {
                  const got = (stats.unlocked || []).includes(m.reward) || stats.bestUninterrupted >= m.minutes;
                  return (
                    <div
                      key={m.reward}
                      className={`rounded border px-1 py-1 text-center ${
                        got ? "border-yellow-400 bg-yellow-400/15" : "border-yellow-400/20 bg-white/5"
                      }`}
                      title={m.label}
                    >
                      <span className={`block h-1.5 w-1.5 rounded-full ${got ? "bg-yellow-400" : "bg-yellow-400/30"}`} />
                      <span className="mt-0.5 block text-[8px] text-yellow-400/70">{m.minutes}m</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Today's checklist */}
            <div>
              <div className="flex items-center justify-between">
                <p className="text-[9px] uppercase tracking-[0.18em] text-yellow-400/70">Today · {checklist.date || localToday()}</p>
                <span className="text-[10px] text-yellow-300">{checklist.completion}%</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div className="h-full bg-[#FFD43B]" style={{ width: `${checklist.completion}%` }} />
              </div>
              {checklist.groups.length === 0 ? (
                <p className="mt-3 text-center text-[10px] text-yellow-400/50">Nothing scheduled today. Enjoy the breather.</p>
              ) : (
                <div className="mt-2 space-y-2">
                  {checklist.groups.map((g) => (
                    <div key={g.exam_id} className="rounded-lg border border-yellow-400/15 bg-white/5 p-2">
                      <p className="truncate text-[10px] font-semibold text-yellow-200">{g.exam_name}</p>
                      <ul className="mt-1 space-y-1">
                        {g.items.map((it) => (
                          <li key={it.item_id} className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => toggle(it.item_id, !it.done)}
                              aria-label={it.done ? "Mark not done" : "Mark done"}
                              className={`grid h-4 w-4 place-items-center rounded-full border ${
                                it.done ? "border-yellow-400 bg-yellow-400 text-[#0A0F1E]" : "border-yellow-400/40 text-transparent"
                              }`}
                            >
                              <Check className="h-2.5 w-2.5" strokeWidth={3} />
                            </button>
                            <span className={`flex-1 truncate text-[10.5px] ${it.done ? "text-yellow-400/40 line-through" : "text-yellow-100"}`}>
                              {it.title}
                            </span>
                            {it.kind === "recheck" && !it.done && <span className="text-[8px] text-yellow-400/50">re</span>}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Daily quote */}
            {quote && (
              <div className="rounded-lg border border-yellow-400/15 bg-white/5 p-2.5">
                <p className="text-[10.5px] italic leading-snug text-yellow-100">&ldquo;{quote.text}&rdquo;</p>
                <div className="mt-1 flex items-center justify-between">
                  <span className="text-[9px] text-yellow-400/60">— {quote.author}</span>
                  <button
                    type="button"
                    onClick={refreshQuote}
                    aria-label="New quote"
                    className="text-yellow-400/60 transition-colors hover:text-yellow-300"
                  >
                    <RefreshCw className="h-3 w-3" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
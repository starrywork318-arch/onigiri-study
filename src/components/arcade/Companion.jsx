import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ChevronDown, ChevronUp, Play, Square, RefreshCw, Check, Loader2, AlertCircle, Sparkles } from "lucide-react";
import { startFocus, endFocus, getActiveFocus, focusStats, FOCUS_MILESTONES } from "@/lib/arcade/focus-fns";
import { getTodayChecklist, setItemStatus } from "@/lib/companion-fns";
import { quoteForDate, randomQuote } from "@/lib/arcade/quotes";
import { broadcastSync, onSyncEvent } from "@/lib/arcade/sync";
import { useTodayPlan } from "@/lib/useTodayPlan";
import ExamFilter from "@/components/ExamFilter";
import RebalancePreviewDialog from "@/components/season/RebalancePreviewDialog";
import PacMan from "@/components/arcade/PacMan";

// Earth-toned palette matching the Onigiri site theme (no arcade yellow/navy).
const DOTS = ["#2E4739", "#E2705A", "#C99A2E", "#6B8FA8"];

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

// One labeled sub-section inside an exam group. Keeps the Companion's existing
// checkbox / strikethrough row style — only the grouping is new.
function SubSection({ label, items, onToggle }) {
  if (!items || items.length === 0) return null;
  return (
    <div className="mt-2 first:mt-0">
      <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-[#A9A296]">{label} · {items.length}</p>
      <ul className="mt-1 space-y-1">
        {items.map((it) => (
          <li key={it.item_id} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggle(it.item_id, !it.done)}
              aria-label={it.done ? "Mark not done" : "Mark done"}
              className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border transition-colors ${
                it.done
                  ? "border-[#2E4739] bg-[#2E4739] text-[#FBF7F0]"
                  : "border-[#D8CFBE] text-transparent hover:border-[#2E4739] hover:bg-[#E8F0E9] hover:text-[#2E4739]"
              }`}
            >
              <Check className="h-2.5 w-2.5" strokeWidth={3} />
            </button>
            <span className={`flex-1 truncate text-[12px] ${it.done ? "text-[#A9A296] line-through" : "text-[#1E2A24]"}`}>
              {it.title}
            </span>
            {it.kind === "recheck" && !it.done && (
              <span className="shrink-0 rounded-full border border-[#E2D8C7] bg-[#FBF7F0] px-1.5 py-0.5 text-[9px] font-medium text-[#8A867C]">re</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

// Study companion card, restyled to the Onigiri site theme (cream card, green
// primary, serif headings, earth-toned accents). The Pac-Man mascot stays as a
// small nod to the feature name. Focus session logic is unchanged: the backend
// is the authoritative source for the active session. The checklist reuses the
// same ScheduledItem records as the planner (via getTodayChecklist), and the
// missed-items / rebalance flow + exam filter reuse useTodayPlan so they stay
// identical to the Today page. Same-browser cross-tab sync uses a
// BroadcastChannel (sender never receives its own message).
export default function Companion() {
  const fns = useRef({});
  fns.current.start = useServerFn(startFocus);
  fns.current.stop = useServerFn(endFocus);
  fns.current.getActive = useServerFn(getActiveFocus);
  fns.current.getStats = useServerFn(focusStats);
  fns.current.getChecklist = useServerFn(getTodayChecklist);
  fns.current.setItem = useServerFn(setItemStatus);

  // Reuses the Today page's machinery for the exam list + colours, missed count
  // and the rebalance preview/apply flow. The checklist items themselves still
  // come from getTodayChecklist (which keeps each item's kind + done state, so
  // strikethrough stays inside its Must/Re-verify/Optional section).
  const plan = useTodayPlan();

  const [expanded, setExpanded] = useState(false);
  const [startTs, setStartTs] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [stats, setStats] = useState({ todayMinutes: 0, bestUninterrupted: 0, unlocked: [], totalSessions: 0 });
  const [checklist, setChecklist] = useState(null);
  const [checklistStatus, setChecklistStatus] = useState("loading"); // loading | loaded | error
  const pendingDate = useRef(null);
  const retryTimer = useRef(null);
  const [quote, setQuote] = useState(null);
  const [quoteDate, setQuoteDate] = useState(localToday());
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

  // Fetch today's checklist with one retry on transient failure. A failed
  // initial load shows a subtle error/retry state; a failed background refresh
  // keeps the last good list visible. Concurrent fetches for the same date are
  // deduped, and the retry never runs more than once.
  const runFetch = useCallback(async (date, retried) => {
    try {
      const data = await fns.current.getChecklist({ data: { date } });
      setChecklist(data);
      setChecklistStatus("loaded");
    } catch {
      if (!retried) {
        retryTimer.current = setTimeout(() => {
          retryTimer.current = null;
          runFetch(date, true);
        }, 1200);
      } else {
        setChecklistStatus((s) => (s === "loaded" ? "loaded" : "error"));
      }
    } finally {
      if (!retryTimer.current) pendingDate.current = null;
    }
  }, []);

  const refreshChecklist = useCallback(
    async (date) => {
      if (pendingDate.current === date) return; // avoid duplicate concurrent requests
      pendingDate.current = date;
      if (retryTimer.current) {
        clearTimeout(retryTimer.current);
        retryTimer.current = null;
      }
      await runFetch(date, false);
    },
    [runFetch]
  );

  const retryChecklist = useCallback(() => {
    pendingDate.current = null;
    if (retryTimer.current) {
      clearTimeout(retryTimer.current);
      retryTimer.current = null;
    }
    setChecklistStatus("loading");
    refreshChecklist(localToday());
  }, [refreshChecklist]);

  // Initial load + sync: active session, stats, today's checklist, daily quote.
  useEffect(() => {
    const today = localToday();
    restoreActive();
    refreshStats();
    refreshChecklist(today);
    const q = quoteForDate(today);
    setQuote(q);
    setSeen([q.index]);
    setQuoteDate(today);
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
      if (retryTimer.current) clearTimeout(retryTimer.current);
    };
  }, [restoreActive, refreshStats, refreshChecklist]);

  // Date rollover: re-fetch the checklist + quote when the local day changes.
  useEffect(() => {
    const t = setInterval(() => {
      const nt = localToday();
      if (nt !== quoteDate) {
        setQuoteDate(nt);
        refreshChecklist(nt);
        const q = quoteForDate(nt);
        setQuote(q);
        setSeen([q.index]);
      }
    }, 60000);
    return () => clearInterval(t);
  }, [quoteDate, refreshChecklist]);

  // Same-browser cross-tab sync: react to focus / checklist changes from other
  // tabs by restoring from the backend. The sender never receives its own
  // message, so there is no self-loop or duplicate request. (useTodayPlan also
  // listens for "checklist" to refresh the shared study cache behind the missed
  // count + rebalance flow.)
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
      const prev = c || { groups: [], total: 0, done: 0, completion: 0, date: null };
      const doneDelta = done ? 1 : -1;
      const newDone = prev.done + doneDelta;
      return {
        ...prev,
        groups: prev.groups.map((g) => ({
          ...g,
          items: g.items.map((i) => (i.item_id === itemId ? { ...i, done } : i)),
        })),
        done: newDone,
        completion: prev.total ? Math.round((newDone / prev.total) * 100) : 0,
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

  const cl = checklist || { groups: [], total: 0, done: 0, completion: 0, date: null };
  const allDone = checklist && checklist.total > 0 && checklist.done === checklist.total;
  const pmState = startTs ? "focusing" : allDone ? "alldone" : "idle";

  // Group today's items by exam, then split each exam into Must / Re-verify /
  // Optional sub-sections. The exam filter (shared with Today via useTodayPlan)
  // narrows the visible groups.
  const visibleGroups = (checklist?.groups || []).filter((g) => !plan.filter || plan.filter.has(g.exam_id));
  const sectionsFor = (g) => ({
    must: g.items.filter((i) => i.kind === "must"),
    recheck: g.items.filter((i) => i.kind === "recheck"),
    optional: g.items.filter((i) => i.kind === "optional"),
  });

  return (
    <div className="mx-auto w-full max-w-sm px-3 py-6">
      <div className="card-craft p-5">
        <div className="flex items-center gap-3">
          <PacMan state={pmState} size={30} bg="#FFFFFF" />
          <div className="flex-1">
            <p className="label-tiny">Study Companion</p>
            <p className="font-mono text-3xl font-bold tabular-nums text-[#1E2A24]">
              {fmt(startTs ? now - startTs : 0)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            aria-label={expanded ? "Collapse" : "Expand"}
            className="grid h-7 w-7 place-items-center rounded-full border border-[#E2D8C7] text-[#5B5A54] transition-colors hover:bg-[#F1EADF] hover:text-[#2E4739]"
          >
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>

        <div className="mt-3 flex items-center justify-between text-[11px] text-[#8A867C]">
          <span>
            {startTs ? (next ? `${next.label} in ${Math.ceil(next.minutes - elapsedMin)}m` : "All rewards reached") : "Idle"}
          </span>
          <span className="font-mono">
            {checklist
              ? `${checklist.done}/${checklist.total} tasks`
              : checklistStatus === "error"
              ? "—"
              : <Loader2 className="h-3 w-3 animate-spin" />}
          </span>
        </div>

        <div className="mt-2">
          {!startTs ? (
            <button
              type="button"
              onClick={start}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#2E4739] py-2.5 text-[12.5px] font-semibold text-[#FBF7F0] transition-transform active:scale-95"
            >
              <Play className="h-4 w-4" strokeWidth={2.5} fill="currentColor" /> Stay Focused
            </button>
          ) : (
            <button
              type="button"
              onClick={stop}
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-full border border-[#9a4a36] bg-[#FBEDE6] py-2.5 text-[12.5px] font-semibold text-[#9a4a36] transition-transform active:scale-95 disabled:opacity-50"
            >
              <Square className="h-4 w-4" strokeWidth={2.5} fill="currentColor" /> Stop Focus
            </button>
          )}
        </div>

        {expanded && (
          <div className="mt-5 space-y-5">
            {/* Reward progress */}
            <div>
              <p className="label-tiny">Rewards</p>
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                {FOCUS_MILESTONES.map((m, i) => {
                  const got = (stats.unlocked || []).includes(m.reward) || stats.bestUninterrupted >= m.minutes;
                  return (
                    <div
                      key={m.reward}
                      className={`rounded-lg border px-1 py-1.5 text-center ${
                        got ? "border-[#2E4739] bg-[#F1EADF]" : "border-[#E6DCCB] bg-[#FFFDF9]"
                      }`}
                      title={m.label}
                    >
                      <span className="block h-2 w-2 rounded-full" style={{ background: got ? DOTS[i] : "#C9BFA8" }} />
                      <span className="mt-1 block font-mono text-[9px] text-[#8A867C]">{m.minutes}m</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Missed-items banner — same logic + flow as the Today page */}
            {plan.missedCount > 0 && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-700" strokeWidth={1.9} />
                <p className="text-[11.5px] text-amber-800">
                  Missed {plan.missedCount} item{plan.missedCount === 1 ? "" : "s"} over {plan.missedDays.size} day
                  {plan.missedDays.size === 1 ? "" : "s"}. Rebalance?
                </p>
                <button
                  type="button"
                  onClick={() => plan.startRebalance("auto-banner")}
                  disabled={plan.busy}
                  className="ml-auto rounded-full bg-[#2E4739] px-2.5 py-1 text-[11px] font-semibold text-[#FBF7F0] disabled:opacity-50"
                >
                  Rebalance
                </button>
              </div>
            )}

            {/* Exam filter — same chips as Today / Season */}
            {plan.upcoming?.length > 0 && (
              <div>
                <p className="label-tiny mb-1.5">Exam</p>
                <ExamFilter
                  exams={plan.upcoming}
                  colors={plan.colors}
                  filter={plan.filter}
                  onToggleExam={plan.toggleExam}
                  onAll={plan.clearFilter}
                />
              </div>
            )}

            {/* Today's checklist — Must / Re-verify / Optional within each exam */}
            <div>
              <div className="flex items-center justify-between">
                <p className="label-tiny">Today · {cl.date || localToday()}</p>
                {checklist && <span className="font-mono text-[11px] text-[#5B5A54]">{cl.completion}%</span>}
              </div>
              {checklist && (
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#EFE7D9]">
                  <div className="h-full bg-[#2E4739]" style={{ width: `${cl.completion}%` }} />
                </div>
              )}
              {checklistStatus === "loading" && !checklist && (
                <p className="mt-3 flex items-center gap-2 text-[12px] text-[#8A867C]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading today…
                </p>
              )}
              {checklistStatus === "error" && !checklist && (
                <div className="mt-3 flex items-center justify-between rounded-lg border border-rose-200 bg-rose-50 px-3 py-2">
                  <span className="flex items-center gap-2 text-[12px] text-[#9a4a36]">
                    <AlertCircle className="h-3.5 w-3.5" /> Couldn't load today's list.
                  </span>
                  <button
                    type="button"
                    onClick={retryChecklist}
                    className="rounded-full border border-[#9a4a36] px-2.5 py-1 text-[11px] font-semibold text-[#9a4a36] transition-colors hover:bg-[#FBEDE6]"
                  >
                    Retry
                  </button>
                </div>
              )}
              {checklist && visibleGroups.length === 0 && (
                <p className="mt-3 text-center text-[12px] text-[#8A867C]">Nothing scheduled today. Enjoy the breather.</p>
              )}
              {checklist && visibleGroups.length > 0 && (
                <div className="mt-3 space-y-2.5">
                  {visibleGroups.map((g) => {
                    const s = sectionsFor(g);
                    const color = plan.colors?.get(g.exam_id) || "#2E4739";
                    return (
                      <div key={g.exam_id} className="rounded-xl border border-[#E6DCCB] bg-[#FFFDF9] p-2.5">
                        <div className="flex items-center gap-1.5">
                          <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
                          <p className="truncate font-heading text-[12.5px] font-semibold text-[#1E2A24]">{g.exam_name}</p>
                        </div>
                        <SubSection label="Must" items={s.must} onToggle={toggle} />
                        <SubSection label="Re-verify" items={s.recheck} onToggle={toggle} />
                        <SubSection label="Optional" items={s.optional} onToggle={toggle} />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Daily quote */}
            {quote && (
              <div className="rounded-xl border border-[#E6DCCB] bg-[#FBF7F0] p-3">
                <p className="font-heading text-[13px] italic leading-snug text-[#1E2A24]">&ldquo;{quote.text}&rdquo;</p>
                <div className="mt-1.5 flex items-center justify-between">
                  <span className="text-[10.5px] text-[#8A867C]">— {quote.author}</span>
                  <button
                    type="button"
                    onClick={refreshQuote}
                    aria-label="New quote"
                    className="text-[#8A867C] transition-colors hover:text-[#2E4739]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <RebalancePreviewDialog
        open={plan.previewOpen}
        onOpenChange={(o) => {
          if (!o) plan.cancelPreview();
        }}
        preview={plan.preview}
        onApply={plan.applyPreview}
        applying={plan.busy}
      />
    </div>
  );
}
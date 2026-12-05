import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Play, Square, Clock, Award } from "lucide-react";
import { startFocus, endFocus, getActiveFocus, focusStats, FOCUS_MILESTONES, REWARD_LABEL } from "@/lib/arcade/focus-fns";
import { broadcastSync, onSyncEvent } from "@/lib/arcade/sync";

const DOTS = ["#FFD43B", "#FF6B9D", "#22C3D9", "#FF9F40"];

const V = {
  arcade: {
    card: "rounded-2xl border-2 border-yellow-300 bg-white p-5 shadow-[0_12px_30px_-14px_rgba(255,200,40,0.5)]",
    head: "text-[#1E2A24]",
    meta: "font-mono text-[11px] text-[#8A867C]",
    timer: "font-mono text-5xl font-bold tracking-tight text-[#1E2A24]",
    timerStyle: {},
    sub: "font-mono text-[11px] text-[#8A867C]",
    msOn: "border-yellow-400 bg-yellow-100",
    msOnDot: "bg-yellow-400",
    msOff: "border-[#EFE7D9] bg-[#FFFDF9]",
    msOffDot: "bg-[#DCCFB6]",
    msTxt: "text-[#A9A296]",
    stay: "bg-[#FFD43B] text-[#1E2A24]",
    stop: "border-rose-300 bg-rose-50 text-rose-600",
    reward: "border-yellow-300 bg-yellow-100 text-yellow-800",
    note: "text-[#8A867C]",
  },
  today: {
    card: "card-craft p-5",
    head: "text-[#2E4739]",
    meta: "font-mono text-[11px] text-[#8A867C]",
    timer: "font-mono text-5xl font-bold tracking-tight text-[#1E2A24]",
    timerStyle: {},
    sub: "font-mono text-[11px] text-[#8A867C]",
    msOn: "border-[#2E4739] bg-[#F1EADF]",
    msOnDot: "bg-[#2E4739]",
    msOff: "border-[#E6DCCB] bg-[#FBF7F0]",
    msOffDot: "bg-[#C9BFA8]",
    msTxt: "text-[#A9A296]",
    stay: "bg-[#2E4739] text-[#FBF7F0]",
    stop: "border-[#9a4a36] bg-[#FBEDE6] text-[#9a4a36]",
    reward: "border-[#C9D9CC] bg-[#F1EADF] text-[#2E4739]",
    note: "text-[#A9A296]",
  },
};

function fmt(ms) {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

// FocusTimer is backed by the server's active session. It restores on mount
// (refresh / reopen) and re-checks on window focus/visibility, so a closed tab
// does NOT pause the server timer — reopening shows the true elapsed time from
// the server's started_at. It never stores the start time locally; the server
// computes the final duration, so this component only displays elapsed time.
// Sync is same-browser only (BroadcastChannel); there is no cross-device or
// cross-browser sync, and no background polling. The server-fn references are
// held in a ref so the restore effects don't re-fire on every timer tick
// (useServerFn returns a new reference each render).
export default function FocusTimer({ stats: statsProp, onSessionEnded, variant = "arcade" }) {
  const v = V[variant] || V.arcade;
  const fns = useRef({});
  fns.current.start = useServerFn(startFocus);
  fns.current.stop = useServerFn(endFocus);
  fns.current.getActive = useServerFn(getActiveFocus);
  fns.current.getStats = useServerFn(focusStats);

  const [ownStats, setOwnStats] = useState(null);
  const [startTs, setStartTs] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [ending, setEnding] = useState(false);
  const [lastReward, setLastReward] = useState(null);

  const restoreActive = useCallback(async () => {
    try {
      const res = await fns.current.getActive({ data: {} });
      setStartTs(res?.session?.started_at ? new Date(res.session.started_at).getTime() : null);
    } catch {
      /* ignore */
    }
  }, []);

  const refreshOwn = useCallback(async () => {
    try {
      setOwnStats(await fns.current.getStats({ data: {} }));
    } catch {
      /* ignore */
    }
  }, []);

  // Load own stats once (when no stats prop is supplied), and restore the
  // active session once on mount.
  useEffect(() => {
    if (statsProp === undefined) refreshOwn();
  }, [statsProp, refreshOwn]);

  useEffect(() => {
    restoreActive();
  }, [restoreActive]);

  // Sync across same-browser tabs/windows only: re-check the active session
  // when this tab becomes visible or focused, and react to BroadcastChannel
  // events from other tabs in this browser. No polling, no cross-device sync.
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "visible") restoreActive();
    };
    window.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", onVis);
    return () => {
      window.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", onVis);
    };
  }, [restoreActive]);

  // Same-browser cross-tab sync: another tab started or stopped the focus
  // session — restore the active session (and refresh stats if we own them).
  useEffect(() => {
    return onSyncEvent((ev) => {
      if (ev?.type !== "focus") return;
      restoreActive();
      if (statsProp === undefined) refreshOwn();
    });
  }, [restoreActive, refreshOwn, statsProp]);

  useEffect(() => {
    if (!startTs) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [startTs]);

  const stats = statsProp !== undefined ? statsProp : ownStats || { todayMinutes: 0, bestUninterrupted: 0, unlocked: [], totalSessions: 0 };
  const onEnd = onSessionEnded || refreshOwn;

  const elapsedMin = startTs ? (now - startTs) / 60000 : 0;
  const next = FOCUS_MILESTONES.find((m) => elapsedMin < m.minutes);
  const nextRemaining = next ? Math.max(0, next.minutes - elapsedMin) : 0;

  const start = async () => {
    try {
      const res = await fns.current.start({ data: {} });
      if (res?.session?.started_at) {
        setStartTs(new Date(res.session.started_at).getTime());
        setNow(Date.now());
        setLastReward(null);
        broadcastSync("focus");
      }
    } catch {
      /* ignore */
    }
  };
  const stop = async () => {
    if (!startTs || ending) return;
    setEnding(true);
    try {
      const res = await fns.current.stop({ data: {} });
      setLastReward(res?.reward || "none");
      setStartTs(null);
      broadcastSync("focus");
      onEnd();
    } catch {
      /* ignore */
    }
    setEnding(false);
  };

  return (
    <section className={v.card}>
      <div className="flex items-center justify-between">
        <div className={`flex items-center gap-2 ${v.head}`}>
          <Clock className="h-4 w-4" strokeWidth={2} />
          <span className="font-mono text-[10px] uppercase tracking-[0.2em]">Focus Timer</span>
        </div>
        <span className={v.meta}>
          Today {Math.round(stats?.todayMinutes || 0)} min
          {stats?.bestUninterrupted ? ` · best ${stats.bestUninterrupted}` : ""}
        </span>
      </div>

      <div className="my-4 text-center">
        <p className={v.timer} style={v.timerStyle}>
          {fmt(startTs ? now - startTs : 0)}
        </p>
        <p className={`mt-1 ${v.sub}`}>
          {startTs
            ? next
              ? `${next.label} in ${Math.ceil(nextRemaining)} min`
              : "All milestones reached this session"
            : "Press Stay Focused to begin"}
        </p>
      </div>

      <div className="mb-4 grid grid-cols-4 gap-1.5">
        {FOCUS_MILESTONES.map((m, i) => {
          const on = elapsedMin >= m.minutes;
          return (
            <div
              key={m.reward}
              className={`rounded-md border px-1 py-1.5 text-center ${on ? v.msOn : v.msOff}`}
              title={`${m.label} · ${m.minutes} min`}
            >
              <span className="block h-2 w-2 rounded-full" style={{ background: on ? DOTS[i] : "#DCCFB6" }} />
              <span className={`mt-1 block font-mono text-[9px] ${v.msTxt}`}>{m.minutes}</span>
            </div>
          );
        })}
      </div>

      <div className="flex items-center gap-2">
        {!startTs ? (
          <button
            type="button"
            onClick={start}
            className={`flex flex-1 items-center justify-center gap-2 rounded-full px-4 py-2.5 font-mono text-[13px] font-bold uppercase tracking-wider transition-transform active:scale-95 ${v.stay}`}
          >
            <Play className="h-4 w-4" strokeWidth={2.5} fill="currentColor" /> Stay Focused
          </button>
        ) : (
          <button
            type="button"
            onClick={stop}
            disabled={ending}
            className={`flex flex-1 items-center justify-center gap-2 rounded-full border px-4 py-2.5 font-mono text-[13px] font-bold uppercase tracking-wider transition-transform active:scale-95 disabled:opacity-50 ${v.stop}`}
          >
            <Square className="h-4 w-4" strokeWidth={2.5} fill="currentColor" /> Stop Focus
          </button>
        )}
      </div>

      {lastReward && lastReward !== "none" && (
        <div className={`mt-3 flex items-center gap-2 rounded-lg border px-3 py-2 ${v.reward}`}>
          <Award className="h-4 w-4" strokeWidth={2} />
          <span className="font-mono text-[11px]">Unlocked: {REWARD_LABEL[lastReward]}</span>
        </div>
      )}
      {lastReward === "none" && (
        <p className={`mt-3 text-center font-mono text-[10.5px] ${v.note}`}>
          Session recorded — reach 120 min in one go to unlock a reward.
        </p>
      )}
    </section>
  );
}
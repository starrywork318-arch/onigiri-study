import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Play, Square, Clock, Award } from "lucide-react";
import { endFocus, FOCUS_MILESTONES, REWARD_LABEL } from "@/lib/arcade/focus-fns";

const START_KEY = "onigiri-focus-start";

function fmt(ms) {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export default function FocusTimer({ stats, onSessionEnded }) {
  const end = useServerFn(endFocus);
  const [startTs, setStartTs] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [ending, setEnding] = useState(false);
  const [lastReward, setLastReward] = useState(null);

  useEffect(() => {
    const s = Number(localStorage.getItem(START_KEY) || 0);
    if (s) setStartTs(s);
  }, []);
  useEffect(() => {
    if (!startTs) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [startTs]);

  const elapsedMin = startTs ? (now - startTs) / 60000 : 0;
  const next = FOCUS_MILESTONES.find((m) => elapsedMin < m.minutes);
  const nextRemaining = next ? Math.max(0, next.minutes - elapsedMin) : 0;

  const start = () => {
    const t = Date.now();
    localStorage.setItem(START_KEY, String(t));
    setStartTs(t);
    setNow(t);
    setLastReward(null);
  };
  const stop = async () => {
    if (!startTs || ending) return;
    setEnding(true);
    const minutes = Math.max(0, Math.round((Date.now() - startTs) / 60000));
    localStorage.removeItem(START_KEY);
    setStartTs(null);
    try {
      const res = await end({ data: { durationMinutes: minutes, interrupted: false } });
      setLastReward(res.reward);
      onSessionEnded?.();
    } catch {
      /* ignore */
    }
    setEnding(false);
  };

  return (
    <section className="rounded-2xl border border-yellow-500/30 bg-black p-5 shadow-[0_0_24px_-8px_rgba(255,212,59,0.35)]">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-yellow-400">
          <Clock className="h-4 w-4" strokeWidth={2} />
          <span className="font-mono text-[10px] uppercase tracking-[0.2em]">Focus Timer</span>
        </div>
        <span className="font-mono text-[11px] text-gray-400">
          Today {Math.round(stats?.todayMinutes || 0)} min
          {stats?.bestUninterrupted ? ` · best ${stats.bestUninterrupted}` : ""}
        </span>
      </div>

      <div className="my-4 text-center">
        <p className="font-mono text-5xl font-bold tracking-tight text-yellow-300" style={{ textShadow: "0 0 12px rgba(255,212,59,0.45)" }}>
          {fmt(startTs ? now - startTs : 0)}
        </p>
        <p className="mt-1 font-mono text-[11px] text-gray-500">
          {startTs
            ? next
              ? `${next.label} in ${Math.ceil(nextRemaining)} min`
              : "All milestones reached this session"
            : "Press Stay Focused to begin"}
        </p>
      </div>

      <div className="mb-4 grid grid-cols-4 gap-1.5">
        {FOCUS_MILESTONES.map((m) => {
          const on = elapsedMin >= m.minutes;
          return (
            <div
              key={m.reward}
              className={`rounded-md border px-1 py-1.5 text-center ${on ? "border-yellow-400 bg-yellow-400/15" : "border-white/10 bg-white/5"}`}
              title={`${m.label} · ${m.minutes} min`}
            >
              <span className={`block h-2 w-2 rounded-full ${on ? "bg-yellow-400" : "bg-gray-600"}`} />
              <span className="mt-1 block font-mono text-[9px] text-gray-400">{m.minutes}</span>
            </div>
          );
        })}
      </div>

      <div className="flex items-center gap-2">
        {!startTs ? (
          <button
            type="button"
            onClick={start}
            className="flex flex-1 items-center justify-center gap-2 rounded-full bg-yellow-400 px-4 py-2.5 font-mono text-[13px] font-bold uppercase tracking-wider text-black transition-transform active:scale-95"
          >
            <Play className="h-4 w-4" strokeWidth={2.5} fill="currentColor" /> Stay Focused
          </button>
        ) : (
          <button
            type="button"
            onClick={stop}
            disabled={ending}
            className="flex flex-1 items-center justify-center gap-2 rounded-full border border-red-500 bg-red-500/15 px-4 py-2.5 font-mono text-[13px] font-bold uppercase tracking-wider text-red-300 transition-transform active:scale-95 disabled:opacity-50"
          >
            <Square className="h-4 w-4" strokeWidth={2.5} fill="currentColor" /> Stop Focus
          </button>
        )}
      </div>

      {lastReward && lastReward !== "none" && (
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-yellow-400/50 bg-yellow-400/10 px-3 py-2 text-yellow-200">
          <Award className="h-4 w-4" strokeWidth={2} />
          <span className="font-mono text-[11px]">Unlocked: {REWARD_LABEL[lastReward]}</span>
        </div>
      )}
      {lastReward === "none" && (
        <p className="mt-3 text-center font-mono text-[10.5px] text-gray-500">
          Session recorded — reach 120 min in one go to unlock a reward.
        </p>
      )}
    </section>
  );
}
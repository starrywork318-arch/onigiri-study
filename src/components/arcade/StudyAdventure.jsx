import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { useArcadeState } from "@/lib/arcade/arcade-state";
import { focusStats, listFocusSessions } from "@/lib/arcade/focus-fns";
import FocusTimer from "@/components/arcade/FocusTimer";
import RewardCollection from "@/components/arcade/RewardCollection";
import SessionHistory from "@/components/arcade/SessionHistory";
import ArcadeGame from "@/components/arcade/ArcadeGame";
import ProgressionPanel from "@/components/arcade/ProgressionPanel";

export default function StudyAdventure() {
  const arcade = useArcadeState();
  // Hold the server-fn references in a ref so the load effect doesn't re-fire
  // on every render (useServerFn returns a new identity each render, which would
  // otherwise loop: effect → setState → re-render → new identity → effect again).
  const fns = useRef({});
  fns.current.getStats = useServerFn(focusStats);
  fns.current.getSessions = useServerFn(listFocusSessions);
  const [stats, setStats] = useState({ todayMinutes: 0, bestUninterrupted: 0, unlocked: [], totalSessions: 0 });
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const [st, se] = await Promise.all([fns.current.getStats({ data: {} }), fns.current.getSessions({ data: { limit: 20 } })]);
      setStats(st);
      setSessions(se.items || []);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return (
    <div className="min-h-screen bg-[#FFF8E7] text-[#1E2A24]">
      <div className="mx-auto max-w-6xl px-4 py-8 md:px-8">
        <header className="mb-6">
          <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-pink-500">Study Adventure</p>
          <h1 className="font-heading text-3xl font-bold text-[#1E2A24]">Study Adventure</h1>
          <p className="mt-1 text-[13px] text-[#6B6A60]">Focus to unlock arcade rewards, then play the maze.</p>
        </header>

        {loading && (
          <div className="mb-6 flex items-center gap-2 text-[#8A867C]">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </div>
        )}

        <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
          <div className="space-y-5">
            <FocusTimer stats={stats} onSessionEnded={refresh} />
            <RewardCollection unlocked={stats.unlocked} bestUninterrupted={stats.bestUninterrupted} />
            <SessionHistory items={sessions} />
          </div>
          <div className="space-y-5">
            <ArcadeGame arcade={arcade} />
            <ProgressionPanel arcade={arcade} />
          </div>
        </div>

        <p className="mt-8 font-mono text-[10px] text-[#A9A296]">
          Focus sessions are saved to your account. Arcade XP, outfits and maze themes stay local to this browser and never affect your study data.
        </p>
      </div>
    </div>
  );
}
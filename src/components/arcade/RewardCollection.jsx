import { Zap, Cherry, Ghost, Map } from "lucide-react";
import { FOCUS_MILESTONES, REWARD_LABEL } from "@/lib/arcade/focus-fns";

const ICONS = { power_pellet: Zap, cherry: Cherry, special_ghost: Ghost, maze_theme: Map };

export default function RewardCollection({ unlocked, bestUninterrupted }) {
  const set = new Set(unlocked || []);
  return (
    <section className="rounded-2xl border border-yellow-500/20 bg-black/70 p-5">
      <h2 className="font-mono text-[10px] uppercase tracking-[0.2em] text-yellow-400">Character Collection</h2>
      <p className="mb-3 mt-0.5 text-[11px] text-gray-500">Unlock by reaching each focus milestone in a single uninterrupted session.</p>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {FOCUS_MILESTONES.map((m) => {
          const Icon = ICONS[m.reward];
          const got = set.has(m.reward) || bestUninterrupted >= m.minutes;
          return (
            <div
              key={m.reward}
              className={`rounded-xl border p-3 text-center transition-colors ${
                got ? "border-yellow-400/60 bg-yellow-400/10" : "border-white/10 bg-white/5 opacity-60"
              }`}
            >
              <div className={`mx-auto grid h-10 w-10 place-items-center rounded-full ${got ? "bg-yellow-400 text-black" : "bg-white/5 text-gray-600"}`}>
                <Icon className="h-5 w-5" strokeWidth={2} />
              </div>
              <p className="mt-2 font-mono text-[11px] font-semibold text-yellow-100">{REWARD_LABEL[m.reward]}</p>
              <p className="font-mono text-[10px] text-gray-500">{m.minutes} min</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
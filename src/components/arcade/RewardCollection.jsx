import { Zap, Cherry, Ghost, Map } from "lucide-react";
import { FOCUS_MILESTONES, REWARD_LABEL } from "@/lib/arcade/focus-fns";

const ICONS = { power_pellet: Zap, cherry: Cherry, special_ghost: Ghost, maze_theme: Map };
const DOTS = ["#FFD43B", "#FF6B9D", "#22C3D9", "#FF9F40"];

export default function RewardCollection({ unlocked, bestUninterrupted }) {
  const set = new Set(unlocked || []);
  return (
    <section className="rounded-2xl border-2 border-yellow-200 bg-white p-5 shadow-[0_10px_28px_-16px_rgba(255,200,40,0.45)]">
      <h2 className="font-mono text-[10px] uppercase tracking-[0.2em] text-pink-500">Character Collection</h2>
      <p className="mb-3 mt-0.5 text-[11px] text-[#8A867C]">Unlock by reaching each focus milestone in a single uninterrupted session.</p>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {FOCUS_MILESTONES.map((m, i) => {
          const Icon = ICONS[m.reward];
          const got = set.has(m.reward) || bestUninterrupted >= m.minutes;
          return (
            <div
              key={m.reward}
              className={`rounded-2xl border p-3 text-center transition-colors ${
                got ? "border-2 border-yellow-300 bg-yellow-50" : "border border-[#EFE7D9] bg-[#FBF7F0] opacity-70"
              }`}
            >
              <div
                className="mx-auto grid h-10 w-10 place-items-center rounded-full text-white"
                style={{ background: got ? DOTS[i] : "#E6DCCB" }}
              >
                <Icon className="h-5 w-5" strokeWidth={2} />
              </div>
              <p className={`mt-2 font-mono text-[11px] font-semibold ${got ? "text-[#1E2A24]" : "text-[#A9A296]"}`}>
                {REWARD_LABEL[m.reward]}
              </p>
              <p className="font-mono text-[10px] text-[#A9A296]">{m.minutes} min</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
import { formatDistanceToNow } from "date-fns";
import { REWARD_LABEL } from "@/lib/arcade/focus-fns";

export default function SessionHistory({ items }) {
  if (!items || items.length === 0) {
    return (
      <section className="rounded-2xl border border-yellow-500/20 bg-black/70 p-5">
        <h2 className="mb-3 font-mono text-[10px] uppercase tracking-[0.2em] text-yellow-400">Session History</h2>
        <p className="text-[12px] text-gray-500">No focus sessions yet. Press Stay Focused to begin.</p>
      </section>
    );
  }
  return (
    <section className="rounded-2xl border border-yellow-500/20 bg-black/70 p-5">
      <h2 className="mb-3 font-mono text-[10px] uppercase tracking-[0.2em] text-yellow-400">Session History</h2>
      <ul className="space-y-1.5">
        {items.map((s) => {
          const reward = s.reward && s.reward !== "none";
          return (
            <li
              key={s.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/5 px-3 py-2"
            >
              <span className="font-mono text-[12px] text-yellow-100">{s.duration_minutes} min</span>
              <span className="text-[11px] text-gray-500">
                {formatDistanceToNow(new Date(s.created_date), { addSuffix: true })}
                {s.interrupted ? " · interrupted" : ""}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${
                  reward ? "bg-yellow-400/20 text-yellow-300" : "bg-white/10 text-gray-400"
                }`}
              >
                {REWARD_LABEL[s.reward] || "Recorded"}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
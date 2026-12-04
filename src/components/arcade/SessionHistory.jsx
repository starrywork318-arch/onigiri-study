import { formatDistanceToNow } from "date-fns";
import { REWARD_LABEL } from "@/lib/arcade/focus-fns";

export default function SessionHistory({ items }) {
  if (!items || items.length === 0) {
    return (
      <section className="rounded-2xl border border-[#EFE7D9] bg-white p-5">
        <h2 className="mb-3 font-mono text-[10px] uppercase tracking-[0.2em] text-[#8A867C]">Session History</h2>
        <p className="text-[12px] text-[#A9A296]">No focus sessions yet. Press Stay Focused to begin.</p>
      </section>
    );
  }
  return (
    <section className="rounded-2xl border border-[#EFE7D9] bg-white p-5">
      <h2 className="mb-3 font-mono text-[10px] uppercase tracking-[0.2em] text-[#8A867C]">Session History</h2>
      <ul className="space-y-1.5">
        {items.map((s) => {
          const reward = s.reward && s.reward !== "none";
          return (
            <li
              key={s.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-[#EFE7D9] bg-[#FFFDF9] px-3 py-2"
            >
              <span className="font-mono text-[12px] text-[#1E2A24]">{s.duration_minutes} min</span>
              <span className="text-[11px] text-[#8A867C]">
                {formatDistanceToNow(new Date(s.created_date), { addSuffix: true })}
                {s.interrupted ? " · interrupted" : ""}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${
                  reward ? "bg-yellow-100 text-yellow-800" : "bg-[#F1EADF] text-[#8A867C]"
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
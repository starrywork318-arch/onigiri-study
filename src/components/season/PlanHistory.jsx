import { formatDayLabel } from "@/lib/scheduler";
import { Label } from "@/lib/LabelsContext";

export default function PlanHistory({ changes = [] }) {
  if (!changes.length) return null;
  return (
    <section className="rounded-[22px] border border-[#E2D8C7] bg-white p-4">
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#8A867C]">
        <Label k="panel.plan_changes" />
      </p>
      <ul className="mt-2 space-y-1.5">
        {changes.slice(0, 8).map((c) => (
          <li key={c.id} className="flex items-center justify-between text-[11.5px] text-[#6B6A60]">
            <span>
              <span className="text-[#1E2A24]">{c.items_moved}</span> item{c.items_moved === 1 ? "" : "s"} moved
              {c.trigger ? ` · ${c.trigger}` : ""}
              {c.status === "undone" && <span className="ml-1 text-[#A9A296]">(undone)</span>}
            </span>
            <span className="font-mono text-[10px] text-[#A9A296]">
              {c.created_date ? formatDayLabel(String(c.created_date).slice(0, 10)) : ""}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
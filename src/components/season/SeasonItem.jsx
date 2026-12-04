import { Link } from "@tanstack/react-router";
import { Check, Clock, AlertCircle } from "lucide-react";
import { Label } from "@/lib/LabelsContext";

const MINS = { must: 25, optional: 15, recheck: 10, completed: 20, missed: 15 };

export default function SeasonItem({ item, color, compact, onDone }) {
  if (!item || !item.topic) return null;
  const mins = MINS[item.kind] || 15;
  const dot = <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color || "#2E4739" }} />;
  const canDone = onDone && item.item_id && ["must", "optional", "recheck"].includes(item.kind);

  if (compact) {
    return (
      <div className="flex items-center gap-1.5 rounded-lg border border-[#EFE7D9] bg-white px-2 py-1.5 transition-colors hover:bg-[#F7F1E6]">
        {dot}
        <Link
          to="/topics/$topicId"
          params={{ topicId: item.topic.id }}
          className="min-w-0 flex-1 truncate text-[11px] font-medium text-[#1E2A24]"
        >
          {item.topic.title}
        </Link>
        {item.kind === "completed" && <Check className="h-3 w-3 shrink-0 text-emerald-600" strokeWidth={2.4} />}
        {canDone && (
          <button
            type="button"
            title="Mark done"
            onClick={() => onDone(item.item_id)}
            className="grid h-5 w-5 shrink-0 place-items-center rounded bg-[#E8F0E9] text-[#2E4739] transition-colors hover:bg-[#DCE8DE]"
          >
            <Check className="h-3 w-3" strokeWidth={2.4} />
          </button>
        )}
        <span className="font-mono text-[9.5px] text-[#A9A296]">~{mins}m</span>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[#EFE7D9] bg-white px-3 py-2.5 transition-colors hover:bg-[#F7F1E6]">
      <div className="flex items-center gap-2">
        {dot}
        <Link
          to="/topics/$topicId"
          params={{ topicId: item.topic.id }}
          className="min-w-0 flex-1 truncate text-[13px] font-medium text-[#1E2A24] hover:underline"
        >
          {item.topic.title}
        </Link>
        <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#8A867C]">
          <Clock className="h-3 w-3" strokeWidth={1.8} />
          ~{mins}m
        </span>
        {canDone && (
          <button
            type="button"
            title="Mark done"
            onClick={() => onDone(item.item_id)}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[#E8F0E9] text-[#2E4739] transition-colors hover:bg-[#DCE8DE]"
          >
            <Check className="h-3.5 w-3.5" strokeWidth={2.4} />
          </button>
        )}
      </div>
      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#8A867C]">
        <span className="truncate">{item.heading || "Ungrouped"}</span>
        <span className="text-[#C7BFAE]">·</span>
        <span className="truncate" style={{ color: color || "#2E4739" }}>
          {item.exam?.name || ""}
        </span>
      </div>
      {item.kind === "completed" && (
        <span className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9.5px] font-medium text-emerald-700">
          <Check className="h-3 w-3" strokeWidth={2.2} /> <Label k="section.completed" className="max-w-[120px]" />
        </span>
      )}
      {item.kind === "missed" && (
        <span className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[9.5px] font-medium text-rose-700">
          <AlertCircle className="h-3 w-3" strokeWidth={2.2} /> <Label k="section.missed" className="max-w-[120px]" />
        </span>
      )}
    </div>
  );
}
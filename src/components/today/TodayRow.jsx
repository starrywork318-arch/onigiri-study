import { Link } from "@tanstack/react-router";
import { AlertCircle, Check, RotateCw } from "lucide-react";

// Compact study row for the Today page: checkbox + subtle exam dot + topic
// name (links to the topic page). No time estimates, exam names or headings —
// those stay available on the topic page itself. Completion + navigation are
// identical to the existing SeasonItem behaviour.
export default function TodayRow({ item, color, onDone }) {
  if (!item || !item.topic) return null;
  const done = item.kind === "completed";
  const missed = item.kind === "missed";
  const recheck = item.kind === "recheck";
  const canDone = onDone && item.item_id && !done && !missed && ["must", "optional", "recheck"].includes(item.kind);

  return (
    <div className="group flex items-center gap-3 py-2.5">
      {canDone ? (
        <button
          type="button"
          onClick={() => onDone(item.item_id)}
          aria-label="Mark done"
          className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-[#D8CFBE] text-transparent transition-colors hover:border-[#2E4739] hover:bg-[#E8F0E9] hover:text-[#2E4739]"
        >
          <Check className="h-3 w-3" strokeWidth={2.6} />
        </button>
      ) : done ? (
        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#2E4739] text-white">
          <Check className="h-3 w-3" strokeWidth={2.6} />
        </span>
      ) : missed ? (
        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-rose-200 bg-rose-50 text-rose-500">
          <AlertCircle className="h-3 w-3" strokeWidth={2.2} />
        </span>
      ) : (
        <span className="h-5 w-5 shrink-0 rounded-full border border-[#E8E2D5]" />
      )}

      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: color || "#2E4739" }} />

      <Link
        to="/topics/$topicId"
        params={{ topicId: item.topic.id }}
        className={`min-w-0 flex-1 truncate text-[14px] transition-colors ${
          done ? "text-[#A9A296] line-through" : "text-[#1E2A24] hover:text-[#2E4739]"
        }`}
      >
        {item.topic.title}
      </Link>

      {recheck && !done && (
        <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-medium text-[#8A867C]">
          <RotateCw className="h-3 w-3" strokeWidth={1.8} />
          <span className="hidden sm:inline">re-verify</span>
        </span>
      )}
      {item.manual && (
        <span className="shrink-0 rounded-full border border-[#E2D8C7] bg-[#FBF7F0] px-1.5 py-0.5 text-[9px] font-medium text-[#6B6A60]">
          manual
        </span>
      )}
    </div>
  );
}
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, MoveRight, Trash2 } from "lucide-react";
import { MINUTES } from "@/lib/season-calendar";

// One session row in the Season timeline: mark-done checkbox, exam colour dot,
// topic link, subject/system, estimated minutes, a manual "move to date", a
// "remove from plan" action, and a "manual" tag for sessions the student placed
// themselves (kept through rebalance).
export default function TimelineSession({ item, color, today, onDone, onMove, onRemove }) {
  const [moving, setMoving] = useState(false);
  const [date, setDate] = useState("");
  if (!item || !item.topic) return null;
  const done = item.kind === "completed";
  const missed = item.kind === "missed";
  const mins = MINUTES[item.kind] || 15;
  const canDone = onDone && item.item_id && ["must", "optional", "recheck"].includes(item.kind);

  const submitMove = () => {
    if (date) onMove?.(item.item_id, date);
    setMoving(false);
    setDate("");
  };

  return (
    <div className="flex flex-wrap items-center gap-2 py-1.5">
      {canDone ? (
        <button
          type="button"
          onClick={() => onDone(item.item_id)}
          aria-label="Mark done"
          className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-[#D8CFBE] text-transparent transition-colors hover:bg-[#E8F0E9] hover:text-[#2E4739]"
        >
          <Check className="h-3 w-3" strokeWidth={2.6} />
        </button>
      ) : done ? (
        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#2E4739] text-white">
          <Check className="h-3 w-3" strokeWidth={2.6} />
        </span>
      ) : missed ? (
        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-rose-200 bg-rose-50 text-rose-500">
          !
        </span>
      ) : (
        <span className="h-5 w-5 shrink-0 rounded-full border border-[#E8E2D5]" />
      )}
      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: color }} />
      <Link
        to="/topics/$topicId"
        params={{ topicId: item.topic.id }}
        className={`min-w-0 flex-1 truncate text-[12px] ${
          done ? "text-[#A9A296] line-through" : missed ? "text-rose-500" : "text-[#1E2A24] hover:text-[#2E4739]"
        }`}
      >
        {item.topic.title}
      </Link>
      {item.manual && (
        <span className="shrink-0 rounded-full border border-[#E2D8C7] bg-[#FBF7F0] px-1.5 py-0.5 text-[9px] font-medium text-[#6B6A60]">
          manual
        </span>
      )}
      {item.heading && (
        <span className="hidden max-w-[120px] shrink-0 truncate text-[10px] text-[#8A867C] sm:inline">{item.heading}</span>
      )}
      <span className="shrink-0 font-mono text-[10px] text-[#A9A296]">~{mins}m</span>
      {onMove && !done && !missed && item.item_id && (
        moving ? (
          <span className="flex shrink-0 items-center gap-1">
            <input
              type="date"
              min={today}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-md border border-[#E2D8C7] px-1 py-0.5 text-[10px]"
            />
            <button type="button" onClick={submitMove} className="text-[10px] font-semibold text-[#2E4739]">
              Go
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setMoving(true)}
            title="Move to another date"
            className="grid h-5 w-5 shrink-0 place-items-center rounded text-[#8A867C] transition-colors hover:bg-[#F1EADF] hover:text-[#2E4739]"
          >
            <MoveRight className="h-3.5 w-3.5" />
          </button>
        )
      )}
      {onRemove && !done && !missed && item.item_id && (
        <button
          type="button"
          onClick={() => onRemove(item.item_id)}
          title="Remove from plan"
          className="grid h-5 w-5 shrink-0 place-items-center rounded text-[#8A867C] transition-colors hover:bg-[#FBE6E6] hover:text-rose-600"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
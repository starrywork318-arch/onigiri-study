import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { AlertCircle, Check, Pencil, RotateCw, Shuffle, RotateCcw, Trash2 } from "lucide-react";

// Compact study row for the Today page. The checkbox toggles the underlying
// ScheduledItem (shared with the planner and companion). When an alternate
// topic has been chosen for an AI-recommended Must-Study slot, the alternate
// title is shown with a "replaces <original>" line and a restore control; a
// shuffle control opens the alternate picker. User-added optional topics
// (Topic source "manual") get inline rename + remove controls. Missed rows
// stay non-toggleable.
export default function TodayRow({ item, color, onToggle, onSwap, onRestore, onEdit, onRemove }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item?.topic?.title || "");
  if (!item || !item.topic) return null;
  const done = item.kind === "completed";
  const missed = item.kind === "missed";
  const recheck = item.kind === "recheck";
  const canToggle = onToggle && item.item_id && !missed;
  const alt = item.alternateOf;
  const canSwap = !!onSwap && !done && !missed;
  const canEdit = !!onEdit && item.item_id && !missed;
  const canRemove = !!onRemove && item.item_id && !missed;

  const commitEdit = () => {
    const v = draft.trim();
    setEditing(false);
    if (v && v !== item.topic.title && onEdit) onEdit(item.item_id, item.topic.id, v);
  };

  return (
    <div className="group flex items-center gap-3 py-2.5">
      {canToggle ? (
        <button
          type="button"
          onClick={() => onToggle(item.item_id, !done)}
          aria-label={done ? "Mark not done" : "Mark done"}
          className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border text-transparent transition-colors ${
            done
              ? "border-[#2E4739] bg-[#2E4739] text-white"
              : "border-[#D8CFBE] hover:border-[#2E4739] hover:bg-[#E8F0E9] hover:text-[#2E4739]"
          }`}
        >
          <Check className="h-3 w-3" strokeWidth={2.6} />
        </button>
      ) : missed ? (
        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-rose-200 bg-rose-50 text-rose-500">
          <AlertCircle className="h-3 w-3" strokeWidth={2.2} />
        </span>
      ) : (
        <span className="h-5 w-5 shrink-0 rounded-full border border-[#E8E2D5]" />
      )}

      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: color || "#2E4739" }} />

      <div className="min-w-0 flex-1">
        {editing ? (
          <input
            type="text"
            value={draft}
            autoFocus
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitEdit();
              } else if (e.key === "Escape") {
                setDraft(item.topic.title || "");
                setEditing(false);
              }
            }}
            onBlur={commitEdit}
            className="w-full rounded-md border border-[#C9BFA8] bg-white px-2 py-0.5 text-[14px] text-[#1E2A24] outline-none focus:border-[#2E4739]"
          />
        ) : (
          <>
            <Link
              to="/topics/$topicId"
              params={{ topicId: item.topic.id }}
              className={`block truncate text-[14px] transition-colors ${
                done ? "text-[#A9A296] line-through" : "text-[#1E2A24] hover:text-[#2E4739]"
              }`}
            >
              {item.topic.title}
            </Link>
            {alt && (
              <p className="mt-0.5 truncate text-[10.5px] text-[#A9A296]">
                replaces <span className="text-[#8A867C]">{alt.originalTopic.title}</span>
              </p>
            )}
          </>
        )}
      </div>

      {recheck && !done && (
        <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-medium text-[#8A867C]">
          <RotateCw className="h-3 w-3" strokeWidth={1.8} />
          <span className="hidden sm:inline">re-verify</span>
        </span>
      )}
      {item.topic?.source === "manual" ? (
        <span className="shrink-0 rounded-full border border-[#C9D6CB] bg-[#E8F0E9] px-1.5 py-0.5 text-[9px] font-semibold text-[#2E4739]">
          you
        </span>
      ) : item.manual ? (
        <span className="shrink-0 rounded-full border border-[#E2D8C7] bg-[#FBF7F0] px-1.5 py-0.5 text-[9px] font-medium text-[#6B6A60]">
          manual
        </span>
      ) : null}

      {canSwap && (
        <div className="flex shrink-0 items-center gap-0.5">
          {alt && onRestore && (
            <button
              type="button"
              onClick={() => onRestore(item)}
              aria-label="Restore original recommendation"
              title="Restore original"
              className="grid h-6 w-6 place-items-center rounded-full text-[#A9A296] transition-colors hover:bg-[#F1EADF] hover:text-[#2E4739]"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.8} />
            </button>
          )}
          <button
            type="button"
            onClick={() => onSwap(item)}
            aria-label={alt ? "Change alternate topic" : "Choose an alternate topic"}
            title={alt ? "Change alternate" : "Choose alternate"}
            className={`grid h-6 w-6 place-items-center rounded-full transition-colors ${
              alt ? "text-[#2E4739] hover:bg-[#E8F0E9]" : "text-[#A9A296] hover:bg-[#F1EADF] hover:text-[#2E4739]"
            }`}
          >
            <Shuffle className="h-3.5 w-3.5" strokeWidth={1.8} />
          </button>
        </div>
      )}

      {canEdit && !editing && (
        <button
          type="button"
          onClick={() => {
            setDraft(item.topic.title || "");
            setEditing(true);
          }}
          aria-label="Rename topic"
          title="Rename"
          className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-[#A9A296] transition-colors hover:bg-[#F1EADF] hover:text-[#2E4739]"
        >
          <Pencil className="h-3.5 w-3.5" strokeWidth={1.8} />
        </button>
      )}
      {canRemove && (
        <button
          type="button"
          onClick={() => onRemove(item)}
          aria-label="Remove topic"
          title="Remove"
          className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-[#A9A296] transition-colors hover:bg-[#FBEDE6] hover:text-[#9a4a36]"
        >
          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
        </button>
      )}
    </div>
  );
}
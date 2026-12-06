import { useState } from "react";
import { ChevronDown, ChevronRight, GitMerge, Loader2, Pencil, Split, Trash2 } from "lucide-react";
import TopicEditDialog from "@/components/TopicEditDialog";
import InlineTopicTitle from "@/components/InlineTopicTitle";
import { subdivideTopic } from "@/lib/study-fns";
import { toast } from "sonner";

const iconBtn =
  "grid h-7 w-7 place-items-center rounded-lg text-[#6B6A60] transition-colors hover:bg-[#F1EADF] disabled:opacity-50";

export default function HeadingRow({
  heading,
  children = [],
  headings = [],
  expanded,
  onToggle,
  onChange,
  onRename,
  onMerge,
  onDeleteHeading,
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mergeTarget, setMergeTarget] = useState("");

  const known = children.filter((c) => c.familiarity === "recall" || c.familiarity === "teach").length;
  const total = children.length;
  const freq = children.reduce((sum, c) => sum + (Number(c.frequency) || 0), 0);

  const subdivide = async (event) => {
    event?.stopPropagation();
    setBusy(true);
    try {
      const result = await subdivideTopic({ data: { topicId: heading.id } });
      toast.success(`Added ${result.added} subtopic${result.added === 1 ? "" : "s"}.`);
      onChange?.();
    } catch {
      toast.error("Could not add subtopics.");
    } finally {
      setBusy(false);
    }
  };

  const merge = async (event) => {
    event.stopPropagation();
    if (!mergeTarget || busy) return;
    setBusy(true);
    try {
      const moved = await onMerge?.(heading, mergeTarget);
      if (moved !== false) setMergeTarget("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        onClick={onToggle}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onToggle();
          }
        }}
        className="flex cursor-pointer items-center gap-3 bg-[#FBF7F0] px-4 py-3 transition-colors hover:bg-[#F7F1E6]"
      >
        <span className="text-[#8A867C]">
          {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </span>
        <div className="min-w-0 flex-1">
          <InlineTopicTitle
            as="p"
            title={heading.title}
            onSave={(title) => onRename?.(heading, title)}
            className="block truncate font-heading text-[14.5px] font-semibold text-[#1E2A24]"
          />
          <p className="mt-0.5 text-[11px] text-[#6B6A60]">
            {total === 0 ? "No subtopics" : `${known} of ${total} can recall`} · {freq}× papers
          </p>
        </div>
        <div
          className="flex items-center gap-1"
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          <select
            aria-label={`Merge ${heading.title} into`}
            value={mergeTarget}
            onChange={(event) => setMergeTarget(event.target.value)}
            disabled={busy}
            className="max-w-28 rounded-lg border border-[#E2D8C7] bg-white px-1.5 py-1 text-[10px] text-[#6B6A60]"
          >
            <option value="">Merge into…</option>
            {headings.filter((item) => item.id !== heading.id && item.exam_id === heading.exam_id && !item.parent_id).map((item) => (
              <option key={item.id} value={item.id}>{item.title}</option>
            ))}
          </select>
          <button type="button" title="Move subtopics and merge heading" onClick={merge} disabled={!mergeTarget || busy} className={iconBtn}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <GitMerge className="h-3.5 w-3.5" />}
          </button>
          <button type="button" title="Edit" onClick={() => setEditOpen(true)} className={iconBtn}>
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button type="button" title="Add subtopics with AI" onClick={subdivide} disabled={busy} className={iconBtn}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Split className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            title="Delete"
            onClick={() => onDeleteHeading?.(heading, children)}
            className="grid h-7 w-7 place-items-center rounded-lg text-[#6B6A60] transition-colors hover:bg-[#FBE6E6]"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      {editOpen && (
        <TopicEditDialog topic={heading} open={editOpen} onClose={() => setEditOpen(false)} onSaved={onChange} />
      )}
    </>
  );
}
import { useState } from "react";
import { ChevronDown, ChevronRight, Loader2, Pencil, Split, Trash2 } from "lucide-react";
import TopicEditDialog from "@/components/TopicEditDialog";
import { base44 } from "@/api/base44Client";
import { subdivideTopic } from "@/lib/study-fns";
import { toast } from "sonner";

const iconBtn =
  "grid h-7 w-7 place-items-center rounded-lg text-[#6B6A60] transition-colors hover:bg-[#F1EADF] disabled:opacity-50";

export default function HeadingRow({ heading, children = [], expanded, onToggle, onChange }) {
  const [editOpen, setEditOpen] = useState(false);
  const [busy, setBusy] = useState(false);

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

  const remove = async (event) => {
    event?.stopPropagation();
    if (!window.confirm(`Delete “${heading.title}”? Its ${total} subtopic${total === 1 ? "" : "s"} will move to Ungrouped.`)) return;
    setBusy(true);
    try {
      if (children.length) {
        await base44.entities.Topic.updateMany({ parent_id: heading.id }, { $unset: { parent_id: "" } });
      }
      await base44.entities.Topic.delete(heading.id);
      toast.success("Heading deleted.");
      onChange?.();
    } catch {
      toast.error("Could not delete that heading.");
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
          <p className="truncate font-heading text-[14.5px] font-semibold text-[#1E2A24]">{heading.title}</p>
          <p className="mt-0.5 text-[11px] text-[#6B6A60]">
            {total === 0 ? "No subtopics yet" : `${known} of ${total} can recall`} · {freq}× papers
          </p>
        </div>
        <div className="flex items-center gap-1" onClick={(event) => event.stopPropagation()}>
          <button type="button" title="Edit" onClick={() => setEditOpen(true)} className={iconBtn}>
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button type="button" title="Add subtopics with AI" onClick={subdivide} disabled={busy} className={iconBtn}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Split className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            title="Delete"
            onClick={remove}
            disabled={busy}
            className="grid h-7 w-7 place-items-center rounded-lg text-[#6B6A60] transition-colors hover:bg-[#FBE6E6] disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      {editOpen && <TopicEditDialog topic={heading} open={editOpen} onClose={() => setEditOpen(false)} onSaved={onChange} />}
    </>
  );
}
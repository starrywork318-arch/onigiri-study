import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Loader2, Pencil, Split, Trash2 } from "lucide-react";
import FamiliarityBadge from "@/components/FamiliarityBadge";
import TopicEditDialog from "@/components/TopicEditDialog";
import { base44 } from "@/api/base44Client";
import { subdivideTopic } from "@/lib/study-fns";
import { toast } from "sonner";

const iconBtn =
  "grid h-7 w-7 place-items-center rounded-lg text-[#6B6A60] transition-colors hover:bg-[#F1EADF] disabled:opacity-50";

export default function TopicRow({ topic, maxFrequency, nextReview, onChange, indent }) {
  const [editOpen, setEditOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const subdivide = async () => {
    setBusy(true);
    try {
      const result = await subdivideTopic({ data: { topicId: topic.id } });
      toast.success(`Split into ${result.added} smaller topic${result.added === 1 ? "" : "s"}.`);
      onChange?.();
    } catch {
      toast.error("Could not subdivide that topic.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(`Delete “${topic.title}”? This can't be undone.`)) return;
    setBusy(true);
    try {
      await base44.entities.Topic.delete(topic.id);
      toast.success("Topic deleted.");
      onChange?.();
    } catch {
      toast.error("Could not delete that topic.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className={`grid grid-cols-1 items-center gap-2 px-4 py-3 transition-colors hover:bg-[#FBF7F0] md:grid-cols-[1fr_120px_150px_110px_96px] md:gap-3 ${indent ? "pl-8" : ""}`}>
        <Link to="/topics/$topicId" params={{ topicId: topic.id }} className="min-w-0">
          <p className="truncate text-[13.5px] font-medium text-[#1E2A24] hover:underline">{topic.title}</p>
          {topic.summary && <p className="mt-0.5 line-clamp-1 text-[11px] text-[#8A867C]">{topic.summary}</p>}
        </Link>
        <div className="flex items-center gap-2">
          <div className="h-1 w-14 overflow-hidden rounded-full bg-[#F1EADF]">
            <div
              className="h-full rounded-full bg-[#E2705A]"
              style={{ width: `${Math.min(100, ((Number(topic.frequency) || 0) / Math.max(1, maxFrequency)) * 100)}%` }}
            />
          </div>
          <span className="font-mono text-[11px] text-[#6B6A60]">{topic.frequency || 0}×</span>
        </div>
        <div>
          <FamiliarityBadge level={topic.familiarity} />
        </div>
        <div className="font-mono text-[11px] text-[#6B6A60]">{nextReview}</div>
        <div className="flex items-center justify-end gap-1">
          <button type="button" title="Edit" onClick={() => setEditOpen(true)} className={iconBtn}>
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button type="button" title="Subdivide with AI" onClick={subdivide} disabled={busy} className={iconBtn}>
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
      {editOpen && (
        <TopicEditDialog topic={topic} open={editOpen} onClose={() => setEditOpen(false)} onSaved={onChange} />
      )}
    </>
  );
}
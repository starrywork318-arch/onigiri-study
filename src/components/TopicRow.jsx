import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Loader2, Pencil, Split, Trash2 } from "lucide-react";
import FamiliarityBadge from "@/components/FamiliarityBadge";
import TopicEditDialog from "@/components/TopicEditDialog";
import InlineTopicTitle from "@/components/InlineTopicTitle";
import { subdivideTopic } from "@/lib/study-fns";
import { toast } from "sonner";

const iconBtn =
  "grid h-7 w-7 place-items-center rounded-lg text-[#6B6A60] transition-colors hover:bg-[#F1EADF] disabled:opacity-50";

export default function TopicRow({ topic, maxFrequency, nextReview, onChange, onRename, onDelete, indent }) {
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

  const freq = Number(topic.frequency) || 0;

  return (
    <>
      <div className={`grid grid-cols-1 items-center gap-2 px-4 py-3 transition-colors hover:bg-[#FBF7F0] md:grid-cols-[1fr_120px_150px_110px_96px] md:gap-3 ${indent ? "pl-8" : ""}`}>
        <Link to="/topics/$topicId" params={{ topicId: topic.id }} className="min-w-0">
          <InlineTopicTitle
            as="p"
            title={topic.title}
            onSave={(title) => onRename?.(topic, title)}
            className="block truncate text-[13.5px] font-medium text-[#1E2A24] hover:underline"
          />
          {topic.summary && <p className="mt-0.5 line-clamp-1 text-[11px] text-[#8A867C]">{topic.summary}</p>}
          {topic.source_file_name && (
            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[#A9A296]">
              <span>from {topic.source_file_name}</span>
              {topic.source_removed && (
                <span className="rounded-full border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[9px] font-medium text-amber-700">source removed</span>
              )}
            </p>
          )}
          {((topic.manual_priority && topic.manual_priority !== "none") || (topic.manual_classification && topic.manual_classification !== "auto")) && (
            <p className="mt-1 flex flex-wrap gap-1">
              {topic.manual_priority === "high" && <span className="rounded-full border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[9px] font-medium text-rose-700">high priority</span>}
              {topic.manual_priority === "medium" && <span className="rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[9px] font-medium text-amber-700">medium priority</span>}
              {topic.manual_priority === "low" && <span className="rounded-full border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[9px] font-medium text-sky-700">low priority</span>}
              {topic.manual_classification === "must" && <span className="rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-medium text-emerald-700">always must</span>}
              {topic.manual_classification === "optional" && <span className="rounded-full border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[9px] font-medium text-sky-700">always optional</span>}
            </p>
          )}
        </Link>
        <div className="flex items-center gap-2">
          {freq > 0 ? (
            <>
              <div className="h-1 w-14 overflow-hidden rounded-full bg-[#F1EADF]">
                <div
                  className="h-full rounded-full bg-[#E2705A]"
                  style={{ width: `${Math.min(100, (freq / Math.max(1, maxFrequency)) * 100)}%` }}
                />
              </div>
              <span className="font-mono text-[11px] text-[#6B6A60]">{freq}×</span>
              {topic.frequency_manual && (
                <span className="rounded-full border border-[#E2D8C7] px-1.5 py-0.5 text-[9px] text-[#8A867C]">manual</span>
              )}
            </>
          ) : (
            <span className="text-[10px] text-[#A9A296]">not in any paper</span>
          )}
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
            onClick={() => onDelete?.(topic)}
            className="grid h-7 w-7 place-items-center rounded-lg text-[#6B6A60] transition-colors hover:bg-[#FBE6E6]"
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
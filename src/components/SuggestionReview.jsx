import { useState } from "react";
import { Check, Pencil, X } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

const CLASS_STYLE = {
  core: "bg-[#E8F0E9] text-[#2E4739]",
  subtopic: "bg-[#EAF0F6] text-[#3B6EA2]",
  supporting: "bg-[#F1EADF] text-[#6B6A60]",
};

// Review tray for topic suggestions, including findings from the multi-stage
// extraction pipeline (page refs, classification, confidence, evidence, and
// audit-sourced candidates). Approve / edit / reject per row, or add/reject all.
export default function SuggestionReview({ open, onOpenChange, suggestions = [], onReview, onReviewAll }) {
  const pending = suggestions.filter((s) => s.status === "pending");
  const [editing, setEditing] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editHeading, setEditHeading] = useState("");

  const startEdit = (sug) => {
    setEditing(sug.id);
    setEditTitle(sug.topic_title);
    setEditHeading(sug.suggested_heading || "");
  };

  const submitEdit = (sug) => {
    onReview(sug.id, "add", {
      title: editTitle.trim() || sug.topic_title,
      headingTitle: editHeading.trim() || sug.suggested_heading,
    });
    setEditing(null);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[80vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Review suggested topics ({pending.length})</DialogTitle>
        </DialogHeader>
        {pending.length === 0 ? (
          <p className="text-[12.5px] text-[#8A867C]">No pending suggestions. Add a source file to find new topics.</p>
        ) : (
          <>
            <div className="flex gap-2">
              <Button size="sm" className="bg-[#2E4739] text-[#FBF7F0] hover:bg-[#243a2e]" onClick={() => onReviewAll("add")}>
                Add all
              </Button>
              <Button size="sm" variant="outline" onClick={() => onReviewAll("reject")}>
                Reject all
              </Button>
            </div>
            <ul className="mt-3 space-y-2">
              {pending.map((sug) => {
                const cls = sug.classification || "supporting";
                const conf = sug.confidence != null ? Math.round(Number(sug.confidence) * 100) : null;
                const pages = Array.isArray(sug.page_numbers) && sug.page_numbers.length ? sug.page_numbers.join(", ") : null;
                const audit = sug.source_stage === "audit";
                const paper = sug.source_stage === "past_paper";
                const qcount = Number(sug.question_count) || 0;
                return (
                  <li key={sug.id} className="rounded-xl border border-[#EFE7D9] bg-white p-3">
                    {editing === sug.id ? (
                      <div className="space-y-2">
                        <input
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          placeholder="Topic title"
                          className="w-full rounded-lg border border-[#E2D8C7] px-2.5 py-1.5 text-[12px] outline-none focus:border-[#2E4739]"
                        />
                        <input
                          value={editHeading}
                          onChange={(e) => setEditHeading(e.target.value)}
                          placeholder="Grand heading"
                          className="w-full rounded-lg border border-[#E2D8C7] px-2.5 py-1.5 text-[12px] outline-none focus:border-[#2E4739]"
                        />
                        <div className="flex gap-2">
                          <Button size="sm" className="bg-[#2E4739] text-[#FBF7F0] hover:bg-[#243a2e]" onClick={() => submitEdit(sug)}>
                            Add
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-[12.5px] font-medium text-[#1E2A24]">{sug.topic_title}</p>
                            <span className={`rounded-full px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wide ${CLASS_STYLE[cls] || CLASS_STYLE.supporting}`}>
                              {cls}
                            </span>
                            {audit && (
                              <span className="rounded-full bg-[#ECE6F2] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wide text-[#6B4A8E]">
                                audit
                              </span>
                            )}
                            {paper && (
                              <span className="rounded-full bg-[#F5E8F2] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wide text-[#8E4A78]">
                                {qcount || ""} past-paper{qcount === 1 ? "" : "s"}
                              </span>
                            )}
                            {conf != null && (
                              <span className="font-mono text-[9px] text-[#B9AE9B]">{conf}%</span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#6B6A60]">
                            {sug.medical_system ? `${sug.medical_system} · ` : ""}Heading: {sug.suggested_heading || "—"}
                          </p>
                          <p className="text-[11px] text-[#8A867C]">{sug.evidence || sug.reason || "New topic not yet covered."}</p>
                          <p className="mt-0.5 font-mono text-[10px] text-[#B9AE9B]">
                            from {sug.source_section}
                            {pages ? ` · p.${pages}` : ""}
                          </p>
                        </div>
                        <div className="flex shrink-0 gap-1">
                          <button
                            type="button"
                            title="Add"
                            onClick={() => onReview(sug.id, "add")}
                            className="grid h-7 w-7 place-items-center rounded-lg bg-[#E8F0E9] text-[#2E4739] transition-colors hover:bg-[#DCE8DE]"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Edit then add"
                            onClick={() => startEdit(sug)}
                            className="grid h-7 w-7 place-items-center rounded-lg text-[#6B6A60] transition-colors hover:bg-[#F1EADF]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Reject"
                            onClick={() => onReview(sug.id, "reject")}
                            className="grid h-7 w-7 place-items-center rounded-lg text-[#6B6A60] transition-colors hover:bg-[#FBE6E6]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
import { useState } from "react";
import { Plus, Sparkles } from "lucide-react";
import { Label } from "@/lib/LabelsContext";

// Past-paper questions that matched no existing topic. Each can be turned into
// a topic by hand, or the "Suggest topics" action clusters them by theme into
// reviewable TopicSuggestions (clusters of 3+ that aren't already covered).
export default function UnmatchedQuestions({ questions = [], onCreate, onCluster, clustering = false }) {
  const [heading, setHeading] = useState({});
  if (!questions.length) return null;

  return (
    <section className="rounded-2xl border border-[#EFE7D9] bg-[#FFFDF9] p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#8A867C]">
            <Label k="panel.unmatched" />
          </p>
          <p className="mt-1 text-[11.5px] text-[#6B6A60]">
            {questions.length} past-paper question{questions.length === 1 ? "" : "s"} matched no existing topic.
          </p>
        </div>
        <button
          type="button"
          onClick={onCluster}
          disabled={clustering || questions.length < 3}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#2E4739] px-3 py-1.5 text-[11px] font-medium text-[#FBF7F0] transition-colors hover:bg-[#243a2e] disabled:opacity-50"
        >
          <Sparkles className="h-3.5 w-3.5" strokeWidth={2.2} />
          {clustering ? "Grouping…" : "Suggest topics"}
        </button>
      </div>
      {questions.length < 3 && (
        <p className="mt-2 text-[10.5px] text-[#A9A296]">
          Grouping needs at least 3 unmatched questions — add more past papers.
        </p>
      )}
      <ul className="mt-2 space-y-2">
        {questions.map((u) => (
          <li key={u.id} className="rounded-xl border border-[#EFE7D9] bg-white p-2.5">
            <p className="mb-1 font-mono text-[9.5px] text-[#A9A296]">
              {[u.material_name, u.question_ref, u.page_number ? `p.${u.page_number}` : ""].filter(Boolean).join(" · ")}
            </p>
            <p className="text-[12px] text-[#1E2A24]">{u.question_text}</p>
            {u.evidence && <p className="mt-1 text-[10.5px] text-[#8A867C]">Evidence: {u.evidence}</p>}
            <div className="mt-1.5 flex gap-1.5">
              <input
                value={heading[u.id] || ""}
                onChange={(e) => setHeading((h) => ({ ...h, [u.id]: e.target.value }))}
                placeholder="Grand heading (optional)"
                className="min-w-0 flex-1 rounded-lg border border-[#E2D8C7] px-2 py-1 text-[11px] outline-none focus:border-[#2E4739]"
              />
              <button
                type="button"
                onClick={() => onCreate(u.id, heading[u.id])}
                className="inline-flex items-center gap-1 rounded-full bg-[#2E4739] px-2.5 py-1 text-[10.5px] font-medium text-[#FBF7F0]"
              >
                <Plus className="h-3 w-3" strokeWidth={2.2} />
                Create topic
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
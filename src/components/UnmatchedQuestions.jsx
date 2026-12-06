import { useState } from "react";
import { ChevronDown, Plus, Sparkles } from "lucide-react";
import { Label } from "@/lib/LabelsContext";
import { groupTopicsByHeading } from "@/lib/topic-categorization";

// Past-paper questions that matched no existing topic. Each can be turned into
// a topic by hand, or the "Suggest topics" action clusters them by theme into
// reviewable TopicSuggestions (clusters of 3+ that aren't already covered).
export default function UnmatchedQuestions({
  questions = [],
  topics = [],
  onCreate,
  onAssign,
  assigningId,
  onCluster,
  clustering = false,
}) {
  const [heading, setHeading] = useState({});
  const topicGroups = groupTopicsByHeading(topics);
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
            <details className="group mt-2 rounded-lg border border-[#E2D8C7]">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-2.5 py-2 text-[10.5px] font-medium text-[#2E4739]">
                <span>Assign to an existing topic</span>
                <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
              </summary>
              <div className="max-h-52 space-y-1 overflow-y-auto border-t border-[#EFE7D9] p-1.5">
                {topicGroups.headings.map((group) => (
                  <details key={group.id} className="rounded-md bg-[#FBF7F0]">
                    <summary className="cursor-pointer px-2 py-1.5 text-[10.5px] font-semibold text-[#465548]">
                      {group.title}
                      <span className="ml-1 font-normal text-[#A9A296]">{group.children.length}</span>
                    </summary>
                    <div className="space-y-0.5 px-1 pb-1">
                      {group.children.map((topic) => (
                        <button
                          key={topic.id}
                          type="button"
                          disabled={assigningId === u.id}
                          onClick={() => onAssign?.(u.id, topic.id)}
                          className="block w-full rounded px-2 py-1.5 text-left text-[10.5px] text-[#1E2A24] hover:bg-white disabled:opacity-50"
                        >
                          {topic.title}
                        </button>
                      ))}
                      {group.children.length === 0 && (
                        <p className="px-2 py-1 text-[10px] text-[#A9A296]">No subtopics in this heading.</p>
                      )}
                    </div>
                  </details>
                ))}
                {topicGroups.ungrouped.length > 0 && (
                  <details className="rounded-md bg-[#FBF7F0]">
                    <summary className="cursor-pointer px-2 py-1.5 text-[10.5px] font-semibold text-[#465548]">
                      Ungrouped topics
                    </summary>
                    <div className="space-y-0.5 px-1 pb-1">
                      {topicGroups.ungrouped.map((topic) => (
                        <button
                          key={topic.id}
                          type="button"
                          disabled={assigningId === u.id}
                          onClick={() => onAssign?.(u.id, topic.id)}
                          className="block w-full rounded px-2 py-1.5 text-left text-[10.5px] text-[#1E2A24] hover:bg-white disabled:opacity-50"
                        >
                          {topic.title}
                        </button>
                      ))}
                    </div>
                  </details>
                )}
                {!topicGroups.headings.length && !topicGroups.ungrouped.length && (
                  <p className="px-2 py-1 text-[10.5px] text-[#8A867C]">Add a topic before assigning this question.</p>
                )}
              </div>
            </details>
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
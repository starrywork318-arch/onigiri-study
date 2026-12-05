import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, BadgeCheck, Pencil } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { FAMILIARITY_META, formatLongDate } from "@/lib/scheduler";
import FamiliarityBadge from "@/components/FamiliarityBadge";
import TeachPanel from "@/components/TeachPanel";
import RecallPanel from "@/components/RecallPanel";
import SkimPanel from "@/components/SkimPanel";
import TopicEditDialog from "@/components/TopicEditDialog";
import FamiliarityPicker from "@/components/FamiliarityPicker";
import SourceSuggestionChat from "@/components/SourceSuggestionChat";
import { Label } from "@/lib/LabelsContext";

export const Route = createFileRoute("/_authed/topics/$topicId")({
  validateSearch: z.object({ tab: z.enum(["teach", "recall", "skim", "self"]).optional() }),
  component: TopicPage,
});

const TABS = [
  { id: "teach", key: "method.teach" },
  { id: "recall", key: "method.recall" },
  { id: "skim", key: "method.skim" },
  { id: "self", label: "Self-rate" },
];

function TopicPage() {
  const { topicId } = Route.useParams();
  const search = Route.useSearch();
  const [state, setState] = useState({ loading: true, topic: null, exam: null });
  const [tab, setTab] = useState(search.tab || "teach");
  const [editOpen, setEditOpen] = useState(false);

  const load = useCallback(async () => {
    const topic = await base44.entities.Topic.get(topicId);
    const exam = await base44.entities.Exam.get(topic.exam_id);
    setState({ loading: false, topic, exam });
  }, [topicId]);

  useEffect(() => {
    load().catch(() => setState({ loading: false, topic: null, exam: null }));
  }, [load]);

  if (state.loading) {
    return <p className="mx-auto max-w-4xl px-5 py-12 text-[13px] text-[#8A867C]">Loading topic…</p>;
  }

  if (!state.topic) {
    return (
      <div className="mx-auto max-w-4xl px-5 py-16 text-center">
        <p className="text-[13px] text-[#8A867C]">That topic is no longer available.</p>
        <Link to="/exams" className="mt-3 inline-block text-[13px] font-semibold text-[#2E4739] underline">
          Back to exams
        </Link>
      </div>
    );
  }

  const { topic, exam } = state;
  const meta = FAMILIARITY_META[topic.familiarity] || FAMILIARITY_META.unknown;

  return (
    <div className="mx-auto w-full max-w-4xl px-5 py-8 md:px-8 md:py-12">
      <Link
        to="/exams/$examId"
        params={{ examId: topic.exam_id }}
        className="inline-flex items-center gap-1.5 text-[11.5px] text-[#8A867C] hover:text-[#2E4739]"
      >
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
        {exam?.name || "Exam"}
      </Link>

      <div className="mt-3 rounded-[26px] border border-[#E2D8C7] bg-[#FFFDF9] p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8A867C]">
              {[exam?.course_code, exam?.name].filter(Boolean).join(" · ")}
            </p>
            <h1 className="mt-2 font-heading text-[26px] font-semibold leading-tight text-[#1E2A24] md:text-[32px]">
              {topic.title}
            </h1>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E2D8C7] px-2.5 py-1 text-[11px] font-medium text-[#2E4739] hover:bg-[#F1EADF]"
            >
              <Pencil className="h-3 w-3" /> Edit
            </button>
            <FamiliarityBadge level={topic.familiarity} />
            <span className="font-mono text-[10px] text-[#A9A296]">{topic.frequency || 0}× past papers</span>
            {((topic.manual_priority && topic.manual_priority !== "none") || (topic.manual_classification && topic.manual_classification !== "auto")) && (
              <div className="flex flex-wrap justify-end gap-1">
                {topic.manual_priority === "high" && <span className="rounded-full border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[9px] font-medium text-rose-700">high priority</span>}
                {topic.manual_priority === "medium" && <span className="rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[9px] font-medium text-amber-700">medium priority</span>}
                {topic.manual_priority === "low" && <span className="rounded-full border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[9px] font-medium text-sky-700">low priority</span>}
                {topic.manual_classification === "must" && <span className="rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-medium text-emerald-700">always must</span>}
                {topic.manual_classification === "optional" && <span className="rounded-full border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[9px] font-medium text-sky-700">always optional</span>}
              </div>
            )}
          </div>
        </div>

        {topic.summary && (
          <div className="mt-3">
            <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[#A9A296]">AI summary</p>
            <p className="mt-1 text-[13px] leading-relaxed text-[#6B6A60]">{topic.summary}</p>
          </div>
        )}
        {topic.personal_notes && (
          <div className="mt-3 rounded-2xl border border-[#E2D8C7] bg-[#FBF7F0] p-3">
            <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[#2E4739]">Your notes</p>
            <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-[#1E2A24]">{topic.personal_notes}</p>
          </div>
        )}

        {topic.key_terms?.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {topic.key_terms.map((term) => (
              <span
                key={term}
                className="rounded-full border border-[#E9DFCF] bg-[#FBF7F0] px-2 py-0.5 font-mono text-[10px] text-[#6B6A60]"
              >
                {term}
              </span>
            ))}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#F3EBDE] pt-3 text-[11px] text-[#8A867C]">
          <span>{meta.hint}</span>
          {topic.verified_at && (
            <span className="inline-flex items-center gap-1 text-emerald-700">
              <BadgeCheck className="h-3.5 w-3.5" strokeWidth={2} />
              verified {formatLongDate(topic.verified_at)}
            </span>
          )}
          {topic.recall_score > 0 && <span>best recall {topic.recall_score}/40</span>}
        </div>
      </div>

      <SourceSuggestionChat examId={topic.exam_id} topicId={topic.id} />
      <div className="mt-6 flex gap-1.5 rounded-full border border-[#E2D8C7] bg-white p-1">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`flex-1 rounded-full px-3 py-2 text-[12px] font-medium transition-colors ${
              tab === item.id ? "bg-[#2E4739] text-[#FBF7F0]" : "text-[#6B6A60] hover:bg-[#F7F1E6]"
            }`}
          >
            {item.label ? item.label : <Label k={item.key} className="max-w-[140px]" />}
          </button>
        ))}
      </div>

      <div className="mt-4">
        {tab === "teach" && <TeachPanel topic={topic} onVerified={load} />}
        {tab === "recall" && <RecallPanel topic={topic} onVerified={load} />}
        {tab === "skim" && <SkimPanel topic={topic} onVerified={load} />}
        {tab === "self" && <FamiliarityPicker topic={topic} onSaved={load} onTest={(m) => setTab(m)} />}
      </div>

      {editOpen && (
        <TopicEditDialog topic={topic} open={editOpen} onClose={() => setEditOpen(false)} onSaved={load} />
      )}
    </div>
  );
}
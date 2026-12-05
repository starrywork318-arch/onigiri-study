import { useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ChevronDown, ChevronUp } from "lucide-react";
import { useStudyData } from "@/lib/study-cache";
import FamiliarityPicker from "@/components/FamiliarityPicker";
import FamiliarityBadge from "@/components/FamiliarityBadge";
import { formatDayLabel } from "@/lib/scheduler";

// Pre-scheduling (and any time) bulk familiarity review. Lists every subtopic
// grouped under its grand heading, each with the self-rate picker (level +
// confidence) or a hand-off to the quiz / teach-it if uncertain. Unset topics
// keep the default "never" — testing every topic is not required.
export default function SetFamiliarityScreen({ examId }) {
  const navigate = useNavigate();
  const { exams, topics, refreshTopics } = useStudyData();
  const exam = exams.find((e) => e.id === examId) || null;
  const examTopics = useMemo(() => topics.filter((t) => t.exam_id === examId), [topics, examId]);
  const headings = examTopics.filter((t) => t.is_heading);
  const subtopics = examTopics.filter((t) => !t.is_heading);
  const grouped = headings.map((h) => ({ heading: h, items: subtopics.filter((s) => s.parent_id === h.id) }));
  const ungrouped = subtopics.filter((s) => !s.parent_id);
  const [openId, setOpenId] = useState(null);

  const goTest = (topicId, method) =>
    navigate({ to: "/topics/$topicId", params: { topicId }, search: { tab: method } });

  return (
    <div className="mx-auto max-w-4xl px-5 py-8">
      <Link to="/exams/$examId" params={{ examId }} className="inline-flex items-center gap-1.5 text-[11.5px] text-[#8A867C] hover:text-[#2E4739]">
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} /> {exam?.name || "Exam"}
      </Link>
      <h1 className="mt-2 font-heading text-[28px] font-semibold text-[#1E2A24]">Set familiarity</h1>
      <p className="mt-1 text-[13px] text-[#6B6A60]">
        Set each subtopic’s level and your confidence — it feeds the FSRS rating directly. Unset topics show as “Unknown” (ranked by frequency only). You can reopen this any time.
      </p>

      <div className="mt-6 space-y-6">
        {grouped.map(({ heading, items }) => (
          <section key={heading.id}>
            <h2 className="font-heading text-[16px] font-semibold text-[#1E2A24]">
              {heading.title} <span className="text-[#B9AE9B]">({items.length})</span>
            </h2>
            <div className="mt-2 space-y-1.5">
              {items.map((t) => (
                <TopicFamiliarityRow
                  key={t.id}
                  topic={t}
                  open={openId === t.id}
                  onToggle={() => setOpenId(openId === t.id ? null : t.id)}
                  onSaved={refreshTopics}
                  onTest={(m) => goTest(t.id, m)}
                />
              ))}
              {items.length === 0 && <p className="text-[11.5px] text-[#A9A296]">No subtopics.</p>}
            </div>
          </section>
        ))}
        {ungrouped.length > 0 && (
          <section>
            <h2 className="font-heading text-[16px] font-semibold text-[#1E2A24]">
              Ungrouped <span className="text-[#B9AE9B]">({ungrouped.length})</span>
            </h2>
            <div className="mt-2 space-y-1.5">
              {ungrouped.map((t) => (
                <TopicFamiliarityRow
                  key={t.id}
                  topic={t}
                  open={openId === t.id}
                  onToggle={() => setOpenId(openId === t.id ? null : t.id)}
                  onSaved={refreshTopics}
                  onTest={(m) => goTest(t.id, m)}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function TopicFamiliarityRow({ topic, open, onToggle, onSaved, onTest }) {
  return (
    <div className="rounded-2xl border border-[#EFE7D9] bg-white">
      <button type="button" onClick={onToggle} className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <span className="min-w-0 flex-1 truncate text-[13px] text-[#1E2A24]">{topic.title}</span>
        <FamiliarityBadge level={topic.familiarity} />
        {topic.verification_method && topic.verification_method !== "none" && (
          <span className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-[#A9A296]">{topic.verification_method}</span>
        )}
        {topic.recheck_at && <span className="font-mono text-[10px] text-[#A9A296]">re-check {formatDayLabel(topic.recheck_at)}</span>}
        {open ? <ChevronUp className="h-4 w-4 shrink-0 text-[#8A867C]" /> : <ChevronDown className="h-4 w-4 shrink-0 text-[#8A867C]" />}
      </button>
      {open && (
        <div className="border-t border-[#EFE7D9] p-3">
          <FamiliarityPicker topic={topic} onSaved={onSaved} onTest={onTest} />
        </div>
      )}
    </div>
  );
}
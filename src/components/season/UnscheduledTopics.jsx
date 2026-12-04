import { Link } from "@tanstack/react-router";
import { AlertTriangle } from "lucide-react";
import { daysUntil } from "@/lib/scheduler";
import EditableText from "@/components/EditableText";

// Section E — studyable topics that have no scheduled date yet. Surfaces an
// incomplete plan so the student knows to rebalance.
export default function UnscheduledTopics({ topics = [], items = [], exams = [], colors }) {
  const scheduledTopicIds = new Set(items.map((i) => i.topic_id));
  const examById = new Map(exams.map((e) => [e.id, e]));
  const unscheduled = topics.filter(
    (t) => !t.is_heading && !scheduledTopicIds.has(t.id) && examById.has(t.exam_id) && daysUntil(examById.get(t.exam_id).exam_date) >= 0
  );
  if (!unscheduled.length) return null;
  return (
    <div className="rounded-2xl border border-amber-300 bg-amber-50/60 p-4">
      <div className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 text-amber-700" strokeWidth={1.9} />
        <h2 className="font-heading text-[15px] font-semibold text-[#1E2A24]">
          Unscheduled topics · {unscheduled.length}
        </h2>
      </div>
      <p className="mt-1 text-[11.5px] leading-relaxed text-[#7c6a4a]">
        These aren't on the plan yet. Rebalance to fit them in before their exam.
      </p>
      <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
        {unscheduled.map((t) => {
          const exam = examById.get(t.exam_id);
          const color = colors?.get(t.exam_id) || "#2E4739";
          return (
            <Link
              key={t.id}
              to="/topics/$topicId"
              params={{ topicId: t.id }}
              className="flex items-center gap-2 rounded-xl bg-white px-3 py-1.5 text-[12px] transition-colors hover:bg-[#FBF7F0]"
            >
              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: color }} />
              <span className="min-w-0 flex-1 truncate text-[#1E2A24]">{t.title}</span>
              <span className="hidden max-w-[120px] shrink-0 truncate text-[10px] text-[#8A867C] sm:inline">
                <EditableText id={`exam.name.${t.exam_id}`}>{exam.name}</EditableText>
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
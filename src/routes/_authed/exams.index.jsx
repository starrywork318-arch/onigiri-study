import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { AlertCircle, ArrowRight, GraduationCap, Loader2 } from "lucide-react";
import { daysUntil, formatLongDate } from "@/lib/scheduler";
import { useStudyData } from "@/lib/study-cache";
import ExamDialog from "@/components/ExamDialog";
import ImportSchedule from "@/components/ImportSchedule";
import EditableText from "@/components/EditableText";
import ExamCardMenu from "@/components/ExamCardMenu";

export const Route = createFileRoute("/_authed/exams/")({
  component: ExamsPage,
});

function ExamsPage() {
  const { exams, topics, status, fetchedAt, refetch } = useStudyData();
  const loading = !fetchedAt && (status === "loading" || status === "retrying");
  const retrying = status === "retrying" && !fetchedAt;
  const loadError = status === "error";

  const topicsByExam = useMemo(() => {
    const m = new Map();
    for (const t of topics) (m.get(t.exam_id) || m.set(t.exam_id, []).get(t.exam_id)).push(t);
    return m;
  }, [topics]);

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 md:px-8 md:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-[#8A867C]">
            <EditableText id="exams.eyebrow">Your exams</EditableText>
          </p>
          <h1 className="mt-2 font-heading text-[34px] font-semibold leading-[1.05] tracking-tight text-[#1E2A24] md:text-[42px]">
            <EditableText id="exams.title">Every paper, one plan</EditableText>
          </h1>
          <p className="mt-2 max-w-xl text-[13.5px] leading-relaxed text-[#6B6A60]">
            <EditableText id="exams.desc">Each exam holds its own topics, past-paper weights and daily schedule.</EditableText>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ImportSchedule onDone={refetch} />
          <ExamDialog />
        </div>
      </div>

      {loadError ? (
        <div className="mt-10 rounded-[26px] border border-rose-200 bg-rose-50 px-6 py-12 text-center">
          <AlertCircle className="mx-auto h-6 w-6 text-rose-500" strokeWidth={1.8} />
          <h2 className="mt-3 font-heading text-[20px] font-semibold text-[#1E2A24]">Couldn't load</h2>
          <p className="mx-auto mt-1.5 max-w-md text-[12.5px] leading-relaxed text-[#6B6A60]">
            A list call failed. Your exams are still safe.
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#2E4739] px-4 py-2 text-[12px] font-semibold text-[#FBF7F0]"
          >
            Try again
          </button>
        </div>
      ) : retrying ? (
        <div className="mt-10 flex items-center gap-2 text-[13px] text-[#8A867C]">
          <Loader2 className="h-4 w-4 animate-spin" /> Couldn't load, retrying…
        </div>
      ) : loading ? (
        <p className="mt-10 text-[13px] text-[#8A867C]">Loading your exams…</p>
      ) : exams.length === 0 ? (
        <div className="mt-10 rounded-[26px] border border-dashed border-[#DCCFBB] bg-[#FFFDF9] px-6 py-14 text-center">
          <GraduationCap className="mx-auto h-7 w-7 text-[#C4BAAB]" strokeWidth={1.6} />
          <h2 className="mt-3 font-heading text-[22px] font-semibold text-[#1E2A24]">
            <EditableText id="exams.empty.title">Start with your next exam</EditableText>
          </h2>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-[#6B6A60]">
            <EditableText id="exams.empty.desc">Add the date, then upload your notes and a past paper. We build the topic list, weight it by how often it is examined, and space it out until the exam.</EditableText>
          </p>
          <div className="mt-5 flex justify-center">
            <ExamDialog />
          </div>
        </div>
      ) : (
        <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {exams.map((exam) => {
            const examTopics = topicsByExam.get(exam.id) || [];
            const teachable = examTopics.filter((topic) => topic.familiarity === "teach").length;
            const left = daysUntil(exam.exam_date);
            return (
              <div
                key={exam.id}
                className="group relative flex flex-col justify-between rounded-[24px] border border-[#E2D8C7] bg-white p-5 transition-shadow hover:shadow-[0_24px_48px_-36px_rgba(30,42,36,0.5)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8A867C]">
                    {exam.course_code || "Course"}
                  </p>
                  <ExamCardMenu exam={exam} onChanged={refetch} />
                </div>
                <Link
                  to="/exams/$examId"
                  params={{ examId: exam.id }}
                  className="mt-2 flex flex-1 flex-col justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${
                          left < 7 ? "bg-rose-50 text-rose-700" : "bg-[#F1EADF] text-[#6B6A60]"
                        }`}
                      >
                        {left >= 0 ? `${left}d left` : "past"}
                      </span>
                      {exam.exam_type && (
                        <span className="rounded-full bg-[#F1EADF] px-2 py-0.5 font-mono text-[10px] text-[#6B6A60]">
                          {exam.exam_type}
                        </span>
                      )}
                    </div>
                    <h2 className="mt-2 font-heading text-[20px] font-semibold leading-tight text-[#1E2A24]">
                      <EditableText id={`exam.name.${exam.id}`}>{exam.name}</EditableText>
                    </h2>
                    <p className="mt-1 text-[11.5px] text-[#8A867C]">
                      {formatLongDate(exam.exam_date)}
                      {exam.exam_time ? ` · ${exam.exam_time}` : ""}
                    </p>
                    <div className="mt-4 flex gap-4">
                      <div>
                        <p className="font-heading text-[19px] font-semibold text-[#1E2A24]">{examTopics.length}</p>
                        <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-[#A9A296]">topics</p>
                      </div>
                      <div>
                        <p className="font-heading text-[19px] font-semibold text-[#1E2A24]">{teachable}</p>
                        <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-[#A9A296]">teachable</p>
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-[#F3EBDE] pt-3 text-[11.5px] font-medium text-[#2E4739]">
                    <EditableText id="exams.card.open">Open workspace</EditableText>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" strokeWidth={2} />
                  </div>
                </Link>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
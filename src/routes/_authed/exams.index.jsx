import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight, GraduationCap } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { asList } from "@/lib/list";
import { daysUntil, formatLongDate } from "@/lib/scheduler";
import ExamDialog from "@/components/ExamDialog";
import ImportSchedule from "@/components/ImportSchedule";

export const Route = createFileRoute("/_authed/exams/")({
  component: ExamsPage,
});

function ExamsPage() {
  const [state, setState] = useState({ loading: true, exams: [], topics: [] });

  const reload = () => {
    setState((prev) => ({ ...prev, loading: true }));
    Promise.all([
      base44.entities.Exam.list({ sort: "exam_date" }),
      base44.entities.Topic.list({ sort: "-created_date", limit: 500 }),
    ])
      .then(([exams, topics]) =>
        setState({ loading: false, exams: asList(exams), topics: asList(topics) })
      )
      .catch(() => setState({ loading: false, exams: [], topics: [] }));
  };

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 md:px-8 md:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-[#8A867C]">Your exams</p>
          <h1 className="mt-2 font-heading text-[34px] font-semibold leading-[1.05] tracking-tight text-[#1E2A24] md:text-[42px]">
            Every paper, one plan
          </h1>
          <p className="mt-2 max-w-xl text-[13.5px] leading-relaxed text-[#6B6A60]">
            Each exam holds its own topics, past-paper weights and daily schedule.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ImportSchedule onDone={reload} />
          <ExamDialog />
        </div>
      </div>

      {state.loading ? (
        <p className="mt-10 text-[13px] text-[#8A867C]">Loading your exams…</p>
      ) : state.exams.length === 0 ? (
        <div className="mt-10 rounded-[26px] border border-dashed border-[#DCCFBB] bg-[#FFFDF9] px-6 py-14 text-center">
          <GraduationCap className="mx-auto h-7 w-7 text-[#C4BAAB]" strokeWidth={1.6} />
          <h2 className="mt-3 font-heading text-[22px] font-semibold text-[#1E2A24]">Start with your next exam</h2>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-[#6B6A60]">
            Add the date, then upload your notes and a past paper. We build the topic list, weight it by how often
            it is examined, and space it out until the exam.
          </p>
          <div className="mt-5 flex justify-center">
            <ExamDialog />
          </div>
        </div>
      ) : (
        <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {state.exams.map((exam) => {
            const topics = state.topics.filter((topic) => topic.exam_id === exam.id);
            const teachable = topics.filter((topic) => topic.familiarity === "teach").length;
            const left = daysUntil(exam.exam_date);
            return (
              <Link
                key={exam.id}
                to="/exams/$examId"
                params={{ examId: exam.id }}
                className="group flex flex-col justify-between rounded-[24px] border border-[#E2D8C7] bg-white p-5 transition-shadow hover:shadow-[0_24px_48px_-36px_rgba(30,42,36,0.5)]"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8A867C]">
                      {exam.course_code || "Course"}
                    </p>
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${
                        left < 7 ? "bg-rose-50 text-rose-700" : "bg-[#F1EADF] text-[#6B6A60]"
                      }`}
                    >
                      {left >= 0 ? `${left}d left` : "past"}
                    </span>
                  </div>
                  <h2 className="mt-2 font-heading text-[20px] font-semibold leading-tight text-[#1E2A24]">
                    {exam.name}
                  </h2>
                  <p className="mt-1 text-[11.5px] text-[#8A867C]">
                    {formatLongDate(exam.exam_date)}
                    {exam.exam_time ? ` · ${exam.exam_time}` : ""}
                  </p>
                  <div className="mt-4 flex gap-4">
                    <div>
                      <p className="font-heading text-[19px] font-semibold text-[#1E2A24]">{topics.length}</p>
                      <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-[#A9A296]">topics</p>
                    </div>
                    <div>
                      <p className="font-heading text-[19px] font-semibold text-[#1E2A24]">{teachable}</p>
                      <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-[#A9A296]">teachable</p>
                    </div>
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-[#F3EBDE] pt-3 text-[11.5px] font-medium text-[#2E4739]">
                  Open workspace
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" strokeWidth={2} />
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight, CalendarRange } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { asList } from "@/lib/list";
import { buildSeasonPlan, daysUntil, formatLongDate, todayISO } from "@/lib/scheduler";
import SeasonToday from "@/components/SeasonToday";

export const Route = createFileRoute("/_authed/season")({
  ssr: false,
  head: () => ({ meta: [{ title: "Exam season" }] }),
  component: SeasonPage,
});

function SeasonPage() {
  const [state, setState] = useState({ loading: true, exams: [], topics: [] });

  useEffect(() => {
    let alive = true;
    Promise.all([
      base44.entities.Exam.list({ sort: "exam_date" }),
      base44.entities.Topic.list({ sort: "-created_date", limit: 500 }),
    ])
      .then(([exams, topics]) => {
        if (!alive) return;
        setState({ loading: false, exams: asList(exams), topics: asList(topics) });
      })
      .catch(() => {
        if (alive) setState({ loading: false, exams: [], topics: [] });
      });
    return () => {
      alive = false;
    };
  }, []);

  const today = todayISO();
  const plan = buildSeasonPlan(state.exams, state.topics, today);

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 md:px-8 md:py-12">
      <div className="flex items-center gap-2">
        <CalendarRange className="h-4 w-4 text-[#8A867C]" strokeWidth={1.8} />
        <p className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-[#8A867C]">Exam season</p>
      </div>
      <h1 className="mt-2 font-heading text-[34px] font-semibold leading-[1.05] tracking-tight text-[#1E2A24] md:text-[44px]">
        One plan for every paper
      </h1>
      <p className="mt-2 max-w-xl text-[13.5px] leading-relaxed text-[#6B6A60]">
        Every upcoming exam in one daily block. Topics from nearer exams are weighted higher, and anything
        due for re-verification floats to the top.
      </p>

      {state.loading ? (
        <div className="mt-8 grid gap-5 lg:grid-cols-[1.45fr_1fr]">
          <div className="h-[420px] animate-pulse rounded-[26px] border border-[#E2D8C7] bg-white/70" />
          <div className="h-[420px] animate-pulse rounded-[26px] border border-[#E2D8C7] bg-white/70" />
        </div>
      ) : plan.exams.length === 0 ? (
        <div className="mt-8 rounded-[26px] border border-dashed border-[#DCCFBB] bg-[#FFFDF9] px-6 py-14 text-center">
          <h2 className="font-heading text-[24px] font-semibold text-[#1E2A24]">No exams on the horizon</h2>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-[#6B6A60]">
            Add each paper in your season and its topics — the combined plan builds itself from there.
          </p>
          <Link
            to="/exams"
            className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-[#2E4739] px-4 py-2 text-[12px] font-semibold text-[#FBF7F0]"
          >
            Add your exams
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-5 lg:grid-cols-[1.45fr_1fr]">
          <SeasonToday
            dateLabel={formatLongDate(today)}
            must={plan.must}
            optional={plan.optional}
            recheck={plan.recheck}
            totalDue={plan.totalDue}
          />

          <div className="flex flex-col gap-4">
            <section className="rounded-[26px] border border-[#E2D8C7] bg-[#FFFDF9] p-5">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8A867C]">Your exams this season</p>
              <div className="mt-3 space-y-2.5">
                {plan.exams.map(({ exam, dLeft, mustCount, optionalCount, topicCount }) => (
                  <Link
                    key={exam.id}
                    to="/exams/$examId"
                    params={{ examId: exam.id }}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-[#E9DFCF] bg-white px-4 py-3 transition-colors hover:bg-[#F7F1E6]"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-heading text-[15px] font-semibold text-[#1E2A24]">
                        {exam.name}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-[#8A867C]">
                        {exam.course_code} · {formatLongDate(exam.exam_date)}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#8A867C]">
                        {dLeft}d left
                      </span>
                      <span className="mt-0.5 block text-[11px] text-[#6B6A60]">
                        {mustCount + optionalCount} today · {topicCount} topics
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
            </section>

            <section className="rounded-[26px] border border-[#E2D8C7] bg-white p-5">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8A867C]">How the season is ranked</p>
              <p className="mt-3 text-[12px] leading-relaxed text-[#6B6A60]">
                Each topic keeps its own priority (frequency × familiarity gap), then a paper due sooner pushes its
                topics up. Topics due for re-verification — set by how you scored last time — always come first.
              </p>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
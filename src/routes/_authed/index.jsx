import { createFileRoute, Link } from "@tanstack/react-router";
import { AlertCircle, ArrowRight, Brain, CalendarRange, Loader2, MessageSquareQuote, Sparkles, Timer } from "lucide-react";
import { daysUntil, formatLongDate } from "@/lib/scheduler";
import { useTodayPlan } from "@/lib/useTodayPlan";
import DayView from "@/components/season/DayView";
import ExamFilter from "@/components/ExamFilter";
import DevTodayControl from "@/components/DevTodayControl";
import ExamDialog from "@/components/ExamDialog";
import RebalancePreviewDialog from "@/components/season/RebalancePreviewDialog";
import EditableText from "@/components/EditableText";
import { useLabels } from "@/lib/LabelsContext";

export const Route = createFileRoute("/_authed/")({
  ssr: false,
  head: () => ({ meta: [{ title: "Today" }] }),
  component: TodayPage,
});

const METHODS = [
  {
    icon: MessageSquareQuote,
    title: "Teach it back",
    body: "The AI plays a confused first-year and asks you to explain the concept. Explain it clearly enough and the topic is marked mastered.",
    tag: "Verified by conversation",
  },
  {
    icon: Brain,
    title: "40-question recall",
    body: "Forty short-answer questions built from your past papers. Score high enough and the topic moves up a level.",
    tag: "Verified by score",
  },
  {
    icon: Timer,
    title: "Last revised",
    body: "Only skimmed it? Tell us when. Recency splits the level from “yesterday” down to “months ago”.",
    tag: "Verified by date",
  },
];

function TodayPage() {
  const plan = useTodayPlan();
  const { t } = useLabels();
  const { today, exam } = plan;

  const topics = exam ? plan.topics.filter((topic) => topic.exam_id === exam.id && !topic.is_heading) : [];
  const covered = topics.filter((topic) => topic.familiarity !== "never").length;
  const teachable = topics.filter((topic) => topic.familiarity === "teach").length;

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 md:px-8 md:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-[#8A867C]">{formatLongDate(today)}</p>
          <h1 className="mt-2 font-heading text-[34px] font-semibold leading-[1.05] tracking-tight text-[#1E2A24] md:text-[44px]">
            <EditableText id="today.title">Today’s study block</EditableText>
          </h1>
          <p className="mt-2 max-w-xl text-[13.5px] leading-relaxed text-[#6B6A60]">
            <EditableText id="today.desc">One combined day across every upcoming paper — re-verify first, then must-study by how near the exam is and how often the topic is examined. Mark items done as you finish them.</EditableText>
          </p>
        </div>
        <Link
          to="/exams"
          className="inline-flex h-10 items-center gap-2 rounded-full bg-[#2E4739] px-4 text-[12.5px] font-semibold text-[#FBF7F0] transition-transform hover:-translate-y-0.5"
        >
          <EditableText id="today.cta.open">{plan.upcoming.length ? "Open exam workspace" : "Add exam & materials"}</EditableText>
        </Link>
      </div>

      <div className="mt-4">
        <DevTodayControl />
      </div>

      {plan.loadError ? (
        <div className="mt-6 rounded-[26px] border border-rose-200 bg-rose-50 px-6 py-12 text-center">
          <AlertCircle className="mx-auto h-6 w-6 text-rose-500" strokeWidth={1.8} />
          <h2 className="mt-3 font-heading text-[20px] font-semibold text-[#1E2A24]">Couldn't load</h2>
          <p className="mx-auto mt-1.5 max-w-md text-[12.5px] leading-relaxed text-[#6B6A60]">
            {plan.error || "A list call failed. Your data is still safe."}
          </p>
          <button type="button" onClick={() => plan.refetch()} className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#2E4739] px-4 py-2 text-[12px] font-semibold text-[#FBF7F0]">Try again</button>
        </div>
      ) : plan.retrying ? (
        <div className="mt-6 flex items-center gap-2 text-[13px] text-[#8A867C]">
          <Loader2 className="h-4 w-4 animate-spin" /> Couldn't load, retrying…
        </div>
      ) : plan.loading ? (
        <div className="mt-6 grid gap-5 lg:grid-cols-[1.45fr_1fr]">
          <div className="h-[420px] animate-pulse rounded-[26px] border border-[#E2D8C7] bg-white/70" />
          <div className="h-[420px] animate-pulse rounded-[26px] border border-[#E2D8C7] bg-white/70" />
        </div>
      ) : plan.upcoming.length === 0 ? (
        <div className="mt-6 rounded-[26px] border border-dashed border-[#DCCFBB] bg-[#FFFDF9] px-6 py-14 text-center">
          <h2 className="font-heading text-[24px] font-semibold text-[#1E2A24]">No exam scheduled yet</h2>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-[#6B6A60]">
            Add your exam date, then upload your notes and a past paper. Topics are ranked by how often they are
            examined and how well you know them, then spread across the days you have left.
          </p>
          <div className="mt-5 flex justify-center">
            <ExamDialog />
          </div>
        </div>
      ) : (
        <>
          {plan.missedCount > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3">
              <Sparkles className="h-4 w-4 text-amber-700" strokeWidth={1.9} />
              <p className="text-[12.5px] text-amber-800">
                You missed <span className="font-semibold">{plan.missedCount}</span> item{plan.missedCount === 1 ? "" : "s"} over {plan.missedDays.size} day{plan.missedDays.size === 1 ? "" : "s"}. Rebalance?
              </p>
              <button
                type="button"
                onClick={() => plan.startRebalance("auto-banner")}
                disabled={plan.busy}
                className="ml-auto rounded-full bg-[#2E4739] px-3 py-1.5 text-[11.5px] font-semibold text-[#FBF7F0] disabled:opacity-50"
              >
                Rebalance
              </button>
            </div>
          )}

          <div className="mt-6 grid gap-5 lg:grid-cols-[1.45fr_1fr]">
            <div>
              <div className="mb-3">
                <ExamFilter
                  exams={plan.upcoming}
                  colors={plan.colors}
                  filter={plan.filter}
                  onToggleExam={plan.toggleExam}
                  onAll={plan.clearFilter}
                />
              </div>
              <DayView date={today} day={plan.day} colors={plan.colors} onMarkDone={plan.markDone} />
            </div>

            <div className="flex flex-col gap-5">
              <section className="rounded-[26px] border border-[#E2D8C7] bg-[#FFFDF9] p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8A867C]">
                  <EditableText id="today.nextexam">Next exam</EditableText>
                </p>
                <p className="mt-2 font-heading text-[22px] font-semibold leading-tight text-[#1E2A24]">
                  <EditableText id={`exam.name.${exam.id}`}>{exam.name}</EditableText>
                </p>
                <p className="mt-1 text-[12px] text-[#8A867C]">
                  {[exam.course_code, exam.semester, formatLongDate(exam.exam_date)].filter(Boolean).join(" · ")}
                  {exam.exam_time ? `, ${exam.exam_time}` : ""}
                </p>

                <div className="mt-5 space-y-3">
                  <div>
                    <div className="flex justify-between text-[11px] text-[#6B6A60]">
                      <span>Syllabus started</span>
                      <span className="font-mono">
                        {covered} / {topics.length} topics
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#F1EADF]">
                      <div
                        className="h-full rounded-full bg-[#2E4739]"
                        style={{ width: `${topics.length ? (covered / topics.length) * 100 : 0}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-[#6B6A60]">
                      <span>Verified as “{t("fam.teach")}”</span>
                      <span className="font-mono">{teachable} topics</span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#F1EADF]">
                      <div
                        className="h-full rounded-full bg-[#E2705A]"
                        style={{ width: `${topics.length ? (teachable / topics.length) * 100 : 0}%` }}
                      />
                    </div>
                  </div>
                </div>

                <Link
                  to="/exams/$examId"
                  params={{ examId: exam.id }}
                  className="mt-5 flex items-center justify-between rounded-2xl border border-[#E9DFCF] px-4 py-2.5 text-[12px] font-medium text-[#2E4739] transition-colors hover:bg-[#F7F1E6]"
                >
                  Open exam workspace
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
                </Link>
              </section>

              <section className="rounded-[26px] border border-[#E2D8C7] bg-white p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8A867C]">
                  <EditableText id="today.ranked">How it’s ranked</EditableText>
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-[#F1EADF] px-2.5 py-1.5 font-mono text-[11px] text-[#1E2A24]">
                    frequency
                  </span>
                  <span className="text-[#B9AE9B]">×</span>
                  <span className="rounded-lg bg-[#F1EADF] px-2.5 py-1.5 font-mono text-[11px] text-[#1E2A24]">
                    familiarity gap
                  </span>
                  <span className="text-[#B9AE9B]">=</span>
                  <span className="rounded-lg bg-[#2E4739] px-2.5 py-1.5 font-mono text-[11px] text-[#FBF7F0]">
                    priority
                  </span>
                </div>
                <p className="mt-3 text-[12px] leading-relaxed text-[#6B6A60]">
                  High-frequency topics you barely know start tomorrow and repeat at growing intervals. Topics you
                  can already teach sit at the back of the queue until closer to the exam.
                </p>
              </section>

              <Link
                to="/season"
                className="flex items-center justify-between rounded-2xl border border-[#E2D8C7] bg-white px-4 py-3 text-[12px] font-medium text-[#2E4739] hover:bg-[#F7F1E6]"
              >
                <span className="inline-flex items-center gap-2">
                  <CalendarRange className="h-3.5 w-3.5" strokeWidth={1.8} />
                  Open the season plan
                </span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
              </Link>
            </div>
          </div>
        </>
      )}

      <section className="mt-10">
        <div className="flex items-baseline justify-between">
          <h2 className="font-heading text-[22px] font-semibold text-[#1E2A24]">
            <EditableText id="today.test.heading">Test it before you trust it</EditableText>
          </h2>
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8A867C]">
            <EditableText id="today.test.count">3 methods</EditableText>
          </span>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {METHODS.map((method) => (
            <article
              key={method.title}
              className="rounded-[22px] border border-[#E2D8C7] bg-[#FFFDF9] p-5 transition-shadow hover:shadow-[0_20px_40px_-32px_rgba(30,42,36,0.5)]"
            >
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#F1EADF] text-[#2E4739]">
                <method.icon className="h-4 w-4" strokeWidth={1.9} />
              </span>
              <h3 className="mt-3 font-heading text-[16px] font-semibold text-[#1E2A24]">{method.title}</h3>
              <p className="mt-1.5 text-[12px] leading-relaxed text-[#6B6A60]">{method.body}</p>
              <p className="mt-3 font-mono text-[9.5px] uppercase tracking-[0.14em] text-[#B9AE9B]">{method.tag}</p>
            </article>
          ))}
        </div>
      </section>

      <RebalancePreviewDialog
        open={plan.previewOpen}
        onOpenChange={(o) => { if (!o) plan.cancelPreview(); }}
        preview={plan.preview}
        onApply={plan.applyPreview}
        applying={plan.busy}
      />
    </div>
  );
}
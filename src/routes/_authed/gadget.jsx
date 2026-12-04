import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, MonitorSmartphone } from "lucide-react";
import { daysUntil, formatLongDate, todayISO } from "@/lib/scheduler";
import { useTodayPlan } from "@/lib/useTodayPlan";
import TodayGadget from "@/components/TodayGadget";

export const Route = createFileRoute("/_authed/gadget")({
  ssr: false,
  head: () => ({ meta: [{ title: "Daily gadget" }] }),
  component: GadgetPage,
});

function GadgetPage() {
  const plan = useTodayPlan();
  const today = todayISO();
  const exam = plan.exam;
  const color = plan.colors?.get(exam?.id) || "#2E4739";

  return (
    <div className="mx-auto w-full max-w-xl px-5 py-10">
      <div className="flex items-center gap-2">
        <MonitorSmartphone className="h-4 w-4 text-[#8A867C]" strokeWidth={1.8} />
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#8A867C]">Daily gadget</p>
      </div>
      <h1 className="mt-2 font-heading text-[28px] font-semibold leading-tight text-[#1E2A24]">
        Keep today’s block in sight
      </h1>
      <p className="mt-2 text-[12.5px] leading-relaxed text-[#6B6A60]">
        Open this page in a narrow window beside your notes — it only shows what is due today, nothing else.
      </p>

      <div className="mt-6">
        {plan.loading && (
          <p className="rounded-[26px] border border-[#E2D8C7] bg-white px-5 py-10 text-center text-[12.5px] text-[#8A867C]">
            Loading today…
          </p>
        )}

        {!plan.loading && !exam && (
          <div className="rounded-[26px] border border-dashed border-[#DCCFBB] bg-[#FFFDF9] px-6 py-12 text-center">
            <p className="text-[13px] text-[#6B6A60]">No upcoming exam yet, so there is nothing scheduled.</p>
            <Link
              to="/exams"
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#2E4739] px-4 py-2 text-[12px] font-semibold text-[#FBF7F0]"
            >
              Add an exam
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
            </Link>
          </div>
        )}

        {!plan.loading && exam && (
          <TodayGadget
            dateLabel={formatLongDate(today)}
            examLabel={[exam.course_code, exam.name].filter(Boolean).join(" · ")}
            examId={exam.id}
            daysLeft={daysUntil(exam.exam_date, today)}
            day={plan.day}
            onDone={plan.markDone}
            color={color}
            compact
          />
        )}
      </div>

      {exam && (
        <Link
          to="/exams/$examId"
          params={{ examId: exam.id }}
          className="mt-5 flex items-center justify-between rounded-2xl border border-[#E2D8C7] bg-white px-4 py-3 text-[12px] font-medium text-[#2E4739]"
        >
          Open the full exam workspace
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
        </Link>
      )}
    </div>
  );
}
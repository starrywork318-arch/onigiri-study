import { createFileRoute, Link } from "@tanstack/react-router";
import { AlertCircle, ArrowRight, MonitorSmartphone } from "lucide-react";
import { daysUntil, formatLongDate } from "@/lib/scheduler";
import { useTodayPlan } from "@/lib/useTodayPlan";
import { Label } from "@/lib/LabelsContext";
import DayView from "@/components/season/DayView";
import ExamFilter from "@/components/ExamFilter";
import EditableText from "@/components/EditableText";

export const Route = createFileRoute("/_authed/gadget")({
  ssr: false,
  head: () => ({ meta: [{ title: "Daily gadget" }] }),
  component: GadgetPage,
});

function GadgetPage() {
  const plan = useTodayPlan();
  const { today, exam } = plan;

  return (
    <div className="mx-auto w-full max-w-xl px-5 py-10">
      <div className="flex items-center gap-2">
        <MonitorSmartphone className="h-4 w-4 text-[#8A867C]" strokeWidth={1.8} />
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#8A867C]">
          <Label k="gadget.eyebrow" />
        </p>
      </div>
      <Label
        as="h1"
        k="gadget.title"
        className="mt-2 font-heading text-[28px] font-semibold leading-tight text-[#1E2A24]"
      />
      <p className="mt-2 text-[12.5px] leading-relaxed text-[#6B6A60]">
        <EditableText id="gadget.desc">One combined day across every upcoming paper — open this in a narrow window beside your notes.</EditableText>
      </p>

      <div className="mt-6">
        {plan.loadError && (
          <div className="rounded-[26px] border border-rose-200 bg-rose-50 px-5 py-10 text-center">
            <AlertCircle className="mx-auto h-5 w-5 text-rose-500" strokeWidth={1.8} />
            <p className="mt-2 text-[12.5px] text-[#6B6A60]">Couldn't load your plan.</p>
            <button type="button" onClick={() => plan.refetch()} className="mt-3 rounded-full bg-[#2E4739] px-3 py-1.5 text-[11px] font-semibold text-[#FBF7F0]">Try again</button>
          </div>
        )}

        {!plan.loadError && plan.retrying && (
          <p className="rounded-[26px] border border-[#E2D8C7] bg-white px-5 py-10 text-center text-[12.5px] text-[#8A867C]">
            Couldn't load, retrying…
          </p>
        )}

        {!plan.loadError && !plan.retrying && plan.loading && (
          <p className="rounded-[26px] border border-[#E2D8C7] bg-white px-5 py-10 text-center text-[12.5px] text-[#8A867C]">
            Loading today…
          </p>
        )}

        {!plan.loadError && !plan.retrying && !plan.loading && plan.upcoming.length === 0 && (
          <div className="rounded-[26px] border border-dashed border-[#DCCFBB] bg-[#FFFDF9] px-6 py-12 text-center">
            <p className="text-[13px] text-[#6B6A60]">No upcoming exam yet, so there is nothing scheduled.</p>
            <Link
              to="/exams"
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#2E4739] px-4 py-2 text-[12px] font-semibold text-[#FBF7F0]"
            >
              <EditableText id="gadget.empty.cta">Add an exam</EditableText>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
            </Link>
          </div>
        )}

        {!plan.loadError && !plan.retrying && !plan.loading && plan.upcoming.length > 0 && (
          <>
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
          </>
        )}
      </div>

      {exam && (
        <Link
          to="/season"
          className="mt-5 flex items-center justify-between rounded-2xl border border-[#E2D8C7] bg-white px-4 py-3 text-[12px] font-medium text-[#2E4739]"
        >
          <EditableText id="gadget.cta.season">Open the season plan</EditableText>
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
        </Link>
      )}
    </div>
  );
}
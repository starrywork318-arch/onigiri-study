import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { AlertCircle, ArrowRight, CalendarRange, Loader2, Settings as SettingsIcon, Sparkles } from "lucide-react";
import { formatLongDate, todayISO } from "@/lib/scheduler";
import {
  addDaysISO,
  addMonthsISO,
  buildCalendarFromItems,
  monthGrid,
  monthLabel,
  weekDays,
  weekLabel,
} from "@/lib/season-calendar";
import { computeOverload } from "@/lib/rebalance";
import {
  applyRebalance,
  cancelRebalance,
  markItemDone,
  markRangeMissed,
  rebalancePreview,
  savePlanSettings,
  undoRebalance,
} from "@/lib/study-fns";
import { base44 } from "@/api/base44Client";
import { useStudyData } from "@/lib/study-cache";
import SeasonToolbar from "@/components/season/SeasonToolbar";
import DayView from "@/components/season/DayView";
import WeekView from "@/components/season/WeekView";
import MonthView from "@/components/season/MonthView";
import RebalancePreviewDialog from "@/components/season/RebalancePreviewDialog";
import OverloadWarning from "@/components/season/OverloadWarning";
import PlanSettingsDialog from "@/components/season/PlanSettingsDialog";
import MissedDaysDialog from "@/components/season/MissedDaysDialog";
import PlanHistory from "@/components/season/PlanHistory";
import { toast } from "sonner";
import { useAppToday } from "@/lib/app-today";
import { isMissed } from "@/lib/missed";
import DevTodayControl from "@/components/DevTodayControl";
import EditableText from "@/components/EditableText";

export const Route = createFileRoute("/_authed/season")({
  ssr: false,
  head: () => ({ meta: [{ title: "Exam season" }] }),
  component: SeasonPage,
});

const VIEW_KEY = "examplanner.season.view";

function rangeISO(from, to) {
  const out = [];
  let [y, m, d] = from.slice(0, 10).split("-").map(Number);
  let cur = from;
  let i = 0;
  while (cur <= to && i < 60) {
    out.push(cur);
    const ms = Date.UTC(y, m - 1, d + 1);
    cur = new Date(ms).toISOString().slice(0, 10);
    [y, m, d] = cur.split("-").map(Number);
    i += 1;
  }
  return out;
}

function LoadError({ message, onRetry, retrying }) {
  return (
    <div className="mt-6 rounded-[22px] border border-rose-200 bg-rose-50 px-6 py-10 text-center">
      <AlertCircle className="mx-auto h-6 w-6 text-rose-500" strokeWidth={1.8} />
      <h2 className="mt-3 font-heading text-[20px] font-semibold text-[#1E2A24]">
        {retrying ? "Couldn't load, retrying" : "Couldn't load"}
      </h2>
      <p className="mx-auto mt-1.5 max-w-md text-[12.5px] leading-relaxed text-[#6B6A60]">
        {message || "A list call failed. Your data is still safe."}
      </p>
      {retrying ? (
        <p className="mt-4 inline-flex items-center gap-1.5 text-[12px] text-[#6B6A60]">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Retrying after the rate-limit window…
        </p>
      ) : (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#2E4739] px-4 py-2 text-[12px] font-semibold text-[#FBF7F0]"
        >
          Try again
        </button>
      )}
    </div>
  );
}

function SeasonPage() {
  const {
    exams,
    topics,
    items,
    settings,
    changes,
    status,
    error,
    fetchedAt,
    refetch,
    invalidateItems,
    reloadChanges,
    patchItem,
  } = useStudyData();
  const [busy, setBusy] = useState(false);

  const [view, setView] = useState(() =>
    typeof window !== "undefined" ? window.localStorage.getItem(VIEW_KEY) || "week" : "week"
  );
  const [anchor, setAnchor] = useState(todayISO());
  const [filter, setFilter] = useState(null);
  const [preview, setPreview] = useState(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [missedOpen, setMissedOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [overloadDismissed, setOverloadDismissed] = useState(false);

  const setViewPersist = (v) => {
    setView(v);
    if (typeof window !== "undefined") window.localStorage.setItem(VIEW_KEY, v);
  };

  const upcoming = useMemo(
    () => exams.filter((e) => e.exam_date && e.exam_date.slice(0, 10) >= todayISO()).sort((a, b) => a.exam_date.localeCompare(b.exam_date)),
    [exams]
  );
  const allIds = useMemo(() => upcoming.map((e) => e.id), [upcoming]);

  const cal = useMemo(() => buildCalendarFromItems(items, exams, topics, todayISO()), [items, exams, topics]);

  const filteredDays = useMemo(() => {
    if (!filter) return cal.days;
    const m = new Map();
    for (const [date, day] of cal.days) {
      const keep = (arr) => arr.filter((it) => it.exam && filter.has(it.exam.id));
      const papers = day.papers.filter((p) => filter.has(p.id));
      const next = { ...day, must: keep(day.must), optional: keep(day.optional), recheck: keep(day.recheck), completed: keep(day.completed), missed: keep(day.missed), papers };
      if (next.must.length || next.optional.length || next.recheck.length || next.completed.length || next.missed.length || next.papers.length) m.set(date, next);
    }
    return m;
  }, [cal, filter]);

  const today = useAppToday();
  const missedItems = items.filter((it) => isMissed(it, today));
  const missedDays = new Set(missedItems.map((it) => it.date));
  const missedCount = missedItems.length;

  // Overload is computed client-side from the cached data — no server call.
  const overload = useMemo(() => {
    if (!upcoming.length) return [];
    const topicById = new Map(topics.map((t) => [t.id, t]));
    const withTopic = items.map((it) => ({ ...it, topic: topicById.get(it.topic_id) }));
    try {
      return computeOverload(upcoming, withTopic, settings, todayISO());
    } catch {
      return [];
    }
  }, [upcoming, items, topics, settings]);
  const shownOverload = overloadDismissed ? [] : overload;

  const step = (dir) => {
    if (view === "day") setAnchor(addDaysISO(anchor, dir));
    else if (view === "week") setAnchor(addDaysISO(anchor, dir * 7));
    else setAnchor(addMonthsISO(anchor, dir));
  };
  const pickDate = (d) => {
    setAnchor(d);
    setViewPersist("day");
  };

  const label = view === "day" ? formatLongDate(anchor) : view === "week" ? weekLabel(anchor) : monthLabel(anchor);

  const markDone = async (itemId) => {
    patchItem(itemId, { status: "done", completed_at: new Date().toISOString() });
    try {
      await markItemDone({ data: { itemId } });
    } catch {
      await invalidateItems();
      toast.error("Could not mark that done.");
    }
  };

  const startRebalance = async (trigger) => {
    if (!allIds.length) return;
    setBusy(true);
    try {
      const p = await rebalancePreview({ data: { examIds: allIds, trigger: trigger || "manual" } });
      setPreview(p);
      setPreviewOpen(true);
    } catch {
      toast.error("Could not build a rebalance preview.");
    } finally {
      setBusy(false);
    }
  };

  const applyPreview = async () => {
    if (!preview?.changeId) return;
    setBusy(true);
    try {
      await applyRebalance({ data: { changeId: preview.changeId } });
      await invalidateItems();
      await reloadChanges();
      setPreviewOpen(false);
      toast("Plan rebalanced.", {
        duration: 15000,
        action: {
          label: "Undo",
          onClick: async () => {
            try {
              await undoRebalance({ data: { changeId: preview.changeId } });
              await invalidateItems();
              await reloadChanges();
              toast.success("Rebalance undone.");
            } catch {
              toast.error("Could not undo.");
            }
          },
        },
      });
    } catch {
      toast.error("Could not apply the rebalance.");
    } finally {
      setBusy(false);
    }
  };

  const cancelPreview = async () => {
    if (preview?.changeId) await cancelRebalance({ data: { changeId: preview.changeId } }).catch(() => {});
    setPreviewOpen(false);
    setPreview(null);
  };

  const onMissedConfirm = async (from, to) => {
    setMissedOpen(false);
    if (!allIds.length) return;
    const dates = rangeISO(from, to);
    setBusy(true);
    try {
      await Promise.all(allIds.map((id) => markRangeMissed({ data: { examId: id, dates } }).catch(() => null)));
      await invalidateItems();
      await startRebalance("manual-missed");
    } finally {
      setBusy(false);
    }
  };

  const saveSettings = async (data) => {
    try {
      await savePlanSettings({ data });
      await refetch();
      setSettingsOpen(false);
      toast.success("Availability saved.");
    } catch {
      toast.error("Could not save settings.");
    }
  };

  const moveMustToOptional = async (itemIds) => {
    if (!itemIds.length) return;
    try {
      await base44.entities.ScheduledItem.bulkUpdate(itemIds.map((id) => ({ id, kind: "optional" })));
      await invalidateItems();
      toast.success(`Moved ${itemIds.length} must item${itemIds.length === 1 ? "" : "s"} to optional.`);
    } catch {
      toast.error("Could not move those items.");
    }
  };

  const toggleExam = (id) =>
    setFilter((prev) => {
      if (!prev) return new Set([id]);
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next.size === 0 ? null : next;
    });

  const loading = !fetchedAt && (status === "loading" || status === "retrying");
  const retrying = status === "retrying" && !fetchedAt;
  const loadError = status === "error";

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 md:px-8 md:py-12">
      <div className="flex items-center gap-2">
        <CalendarRange className="h-4 w-4 text-[#8A867C]" strokeWidth={1.8} />
        <p className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-[#8A867C]">
          <EditableText id="season.eyebrow">Exam season</EditableText>
        </p>
      </div>
      <h1 className="mt-2 font-heading text-[28px] font-semibold leading-[1.05] tracking-tight text-[#1E2A24] md:text-[40px]">
        <EditableText id="season.title">One plan for every paper</EditableText>
      </h1>

      {loadError ? (
        <LoadError message={error} onRetry={() => refetch()} />
      ) : retrying ? (
        <LoadError message={error} retrying />
      ) : loading ? (
        <div className="mt-6 h-[420px] animate-pulse rounded-[22px] border border-[#E2D8C7] bg-white/70" />
      ) : upcoming.length === 0 ? (
        <div className="mt-6 rounded-[22px] border border-dashed border-[#DCCFBB] bg-[#FFFDF9] px-6 py-12 text-center">
          <h2 className="font-heading text-[22px] font-semibold text-[#1E2A24]">
            <EditableText id="season.empty.title">No exams on the horizon</EditableText>
          </h2>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-[#6B6A60]">
            <EditableText id="season.empty.desc">Add each paper in your season and its topics — the calendar builds itself from there.</EditableText>
          </p>
          <Link to="/exams" className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-[#2E4739] px-4 py-2 text-[12px] font-semibold text-[#FBF7F0]">
            <EditableText id="season.empty.cta">Add your exams</EditableText> <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
          </Link>
        </div>
      ) : (
        <>
          {missedCount > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3">
              <Sparkles className="h-4 w-4 text-amber-700" strokeWidth={1.9} />
              <p className="text-[12.5px] text-amber-800">
                You missed <span className="font-semibold">{missedCount}</span> item{missedCount === 1 ? "" : "s"} over {missedDays.size} day{missedDays.size === 1 ? "" : "s"}. Rebalance?
              </p>
              <button
                type="button"
                onClick={() => startRebalance("auto-banner")}
                disabled={busy}
                className="ml-auto rounded-full bg-[#2E4739] px-3 py-1.5 text-[11.5px] font-semibold text-[#FBF7F0] disabled:opacity-50"
              >
                Rebalance
              </button>
            </div>
          )}

          {shownOverload.length > 0 && (
            <div className="mt-4">
              <OverloadWarning
                overload={shownOverload}
                onRaiseCapacity={() => setSettingsOpen(true)}
                onAddDayBack={() => setSettingsOpen(true)}
                onMoveToOptional={moveMustToOptional}
                onDismiss={() => setOverloadDismissed(true)}
              />
            </div>
          )}

          <div className="mt-5">
            <SeasonToolbar
              view={view}
              onView={setViewPersist}
              label={label}
              onPrev={() => step(-1)}
              onNext={() => step(1)}
              onToday={() => setAnchor(today)}
              exams={upcoming}
              colors={cal.colors}
              filter={filter}
              onToggleExam={toggleExam}
              onAllExams={() => setFilter(null)}
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMissedOpen(true)}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E2D8C7] bg-white px-3 py-1.5 text-[11.5px] font-medium text-[#2E4739] hover:bg-[#F7F1E6] disabled:opacity-50"
            >
              I missed days
            </button>
            <button
              type="button"
              onClick={() => startRebalance("manual")}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E2D8C7] bg-white px-3 py-1.5 text-[11.5px] font-medium text-[#2E4739] hover:bg-[#F7F1E6] disabled:opacity-50"
            >
              <EditableText id="season.btn.rebalance">Rebalance now</EditableText>
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E2D8C7] bg-white px-3 py-1.5 text-[11.5px] font-medium text-[#2E4739] hover:bg-[#F7F1E6]"
            >
              <SettingsIcon className="h-3.5 w-3.5" strokeWidth={1.9} />
              Availability
            </button>
          </div>
          <DevTodayControl />

          <div className="mt-4">
            {view === "day" && <DayView date={anchor} day={filteredDays.get(anchor)} colors={cal.colors} onMarkDone={markDone} />}
            {view === "week" && <WeekView weekDates={weekDays(anchor)} days={filteredDays} colors={cal.colors} today={today} />}
            {view === "month" && (
              <MonthView gridDates={monthGrid(anchor)} days={filteredDays} colors={cal.colors} today={today} anchor={anchor} onPickDate={pickDate} />
            )}
          </div>

          <div className="mt-6">
            <PlanHistory changes={changes} />
          </div>
        </>
      )}

      <RebalancePreviewDialog
        open={previewOpen}
        onOpenChange={(o) => { if (!o) cancelPreview(); }}
        preview={preview}
        onApply={applyPreview}
        applying={busy}
      />
      <MissedDaysDialog open={missedOpen} onOpenChange={setMissedOpen} onConfirm={onMissedConfirm} today={today} />
      <PlanSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} settings={settings} onSave={saveSettings} />
    </div>
  );
}
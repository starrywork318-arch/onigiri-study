import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CalendarRange,
  ChevronDown,
  Filter,
  Loader2,
  Settings as SettingsIcon,
  Sparkles,
} from "lucide-react";
import { todayISO } from "@/lib/scheduler";
import { buildCalendarFromItems, weeksFromToday } from "@/lib/season-calendar";
import { computeOverload } from "@/lib/rebalance";
import { getRebalanceActionErrorMessage, getRebalancePreviewErrorMessage } from "@/lib/rebalance-errors";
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
import UpcomingExams from "@/components/season/UpcomingExams";
import SeasonTodayCard from "@/components/season/SeasonTodayCard";
import SeasonTimeline from "@/components/season/SeasonTimeline";
import UnscheduledTopics from "@/components/season/UnscheduledTopics";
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
  const [filter, setFilter] = useState(null);
  const [preview, setPreview] = useState(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [missedOpen, setMissedOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [overloadDismissed, setOverloadDismissed] = useState(false);

  const today = useAppToday();

  const upcoming = useMemo(
    () =>
      exams
        .filter((e) => e.exam_date && e.exam_date.slice(0, 10) >= today)
        .sort((a, b) => a.exam_date.localeCompare(b.exam_date)),
    [exams, today]
  );
  const allIds = useMemo(() => upcoming.map((e) => e.id), [upcoming]);
  const lastExamDate = upcoming.length ? upcoming[upcoming.length - 1].exam_date : today;

  const cal = useMemo(() => buildCalendarFromItems(items, exams, topics, today), [items, exams, topics, today]);
  const weeks = useMemo(() => weeksFromToday(today, lastExamDate), [today, lastExamDate]);

  const filteredDays = useMemo(() => {
    if (!filter) return cal.days;
    const m = new Map();
    for (const [date, day] of cal.days) {
      const keep = (arr) => arr.filter((it) => it.exam && filter.has(it.exam.id));
      const papers = day.papers.filter((p) => filter.has(p.id));
      const next = {
        ...day,
        must: keep(day.must),
        optional: keep(day.optional),
        recheck: keep(day.recheck),
        completed: keep(day.completed),
        missed: keep(day.missed),
        papers,
      };
      if (
        next.must.length ||
        next.optional.length ||
        next.recheck.length ||
        next.completed.length ||
        next.missed.length ||
        next.papers.length
      )
        m.set(date, next);
    }
    return m;
  }, [cal, filter]);

  const missedItems = items.filter((it) => isMissed(it, today));
  const missedDays = new Set(missedItems.map((it) => it.date));
  const missedCount = missedItems.length;

  const overload = useMemo(() => {
    if (!upcoming.length) return [];
    const topicById = new Map(topics.map((t) => [t.id, t]));
    const withTopic = items.map((it) => ({ ...it, topic: topicById.get(it.topic_id) }));
    try {
      return computeOverload(upcoming, withTopic, settings, today);
    } catch {
      return [];
    }
  }, [upcoming, items, topics, settings, today]);
  const shownOverload = overloadDismissed ? [] : overload;

  const markDone = async (itemId) => {
    patchItem(itemId, { status: "done", completed_at: new Date().toISOString() });
    try {
      await markItemDone({ data: { itemId } });
    } catch {
      await invalidateItems();
      toast.error("Could not mark that done.");
    }
  };

  // Manual move: update the persisted item's date, then refresh. Preserved
  // unless a later rebalance (exam change / missed days) overrides it.
  // Manual move: mark the item manual so a later rebalance keeps it in place,
  // then persist the new date.
  const moveSession = async (itemId, newDate) => {
    if (!itemId || !newDate) return;
    patchItem(itemId, { date: newDate, manual: true });
    try {
      await base44.entities.ScheduledItem.update(itemId, { date: newDate, manual: true });
      await invalidateItems();
      toast.success("Session moved.");
    } catch {
      await invalidateItems();
      toast.error("Could not move that session.");
    }
  };

  // Remove a single session from the plan. The topic's other sessions (and the
  // topic itself) are kept; a topic with no sessions left shows under
  // "Unscheduled topics" so the student can decide what to do.
  const removeSession = async (itemId) => {
    if (!itemId) return;
    try {
      await base44.entities.ScheduledItem.delete(itemId);
      await invalidateItems();
      toast("Session removed from the plan.");
    } catch {
      await invalidateItems();
      toast.error("Could not remove that session.");
    }
  };

  const startRebalance = async (trigger) => {
    if (!allIds.length) return;
    setBusy(true);
    try {
      const p = await rebalancePreview({ data: { examIds: allIds, trigger: trigger || "manual" } });
      setPreview(p);
      setPreviewOpen(true);
    } catch (error) {
      toast.error(getRebalancePreviewErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const applyPreview = async (manualAssignments = []) => {
    if (!preview?.changeId) return;
    setBusy(true);
    try {
      await applyRebalance({ data: { changeId: preview.changeId, manualAssignments } });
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
            } catch (error) {
              toast.error(getRebalanceActionErrorMessage("undo", error));
            }
          },
        },
      });
    } catch (error) {
      toast.error(getRebalanceActionErrorMessage("apply", error));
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
        <EditableText id="season.title">What to study, all the way to exam day</EditableText>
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
            <EditableText id="season.empty.desc">Add each paper in your season and its topics — the plan builds itself from today onward.</EditableText>
          </p>
          <Link
            to="/exams"
            className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-[#2E4739] px-4 py-2 text-[12px] font-semibold text-[#FBF7F0]"
          >
            <EditableText id="season.empty.cta">Add your exams</EditableText> <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
          </Link>
        </div>
      ) : (
        <>
          {/* A — Upcoming examinations */}
          <section className="mt-5">
            <UpcomingExams exams={upcoming} colors={cal.colors} />
          </section>

          {missedCount > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3">
              <Sparkles className="h-4 w-4 text-amber-700" strokeWidth={1.9} />
              <p className="text-[12.5px] text-amber-800">
                You missed <span className="font-semibold">{missedCount}</span> item{missedCount === 1 ? "" : "s"} over{" "}
                {missedDays.size} day{missedDays.size === 1 ? "" : "s"}. Rebalance to spread them across the days left.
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

          {/* Actions + exam filter */}
          <div className="mt-5 flex flex-wrap items-center gap-2">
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
              <SettingsIcon className="h-3.5 w-3.5" strokeWidth={1.9} /> Availability
            </button>
            <div className="ml-auto">
              <details className="group relative">
                <summary className="inline-flex list-none items-center gap-1.5 rounded-full border border-[#E2D8C7] bg-white px-3 py-1.5 text-[11.5px] font-medium text-[#2E4739] hover:bg-[#F7F1E6] [&::-webkit-details-marker]:hidden">
                  <Filter className="h-3.5 w-3.5" strokeWidth={1.9} />
                  {filter ? `${filter.size} exam${filter.size === 1 ? "" : "s"}` : "All exams"}
                  <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" strokeWidth={1.9} />
                </summary>
                <div className="absolute right-0 z-20 mt-1 w-56 rounded-2xl border border-[#E2D8C7] bg-white p-2 shadow-lg">
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[12px] text-[#1E2A24] hover:bg-[#F7F1E6]">
                    <input type="checkbox" checked={!filter} onChange={() => setFilter(null)} /> All exams
                  </label>
                  <div className="my-1 border-t border-[#F3EBDE]" />
                  <div className="max-h-56 overflow-y-auto">
                    {upcoming.map((e) => (
                      <label
                        key={e.id}
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[12px] text-[#1E2A24] hover:bg-[#F7F1E6]"
                      >
                        <input type="checkbox" checked={Boolean(filter?.has(e.id))} onChange={() => toggleExam(e.id)} />
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: cal.colors.get(e.id) || "#2E4739" }} />
                        <span className="truncate">
                          <EditableText id={`exam.name.${e.id}`}>{e.name}</EditableText>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              </details>
            </div>
          </div>
          <DevTodayControl />

          {/* C — Today's study plan */}
          <section className="mt-5">
            <SeasonTodayCard
              date={today}
              day={filteredDays.get(today)}
              colors={cal.colors}
              today={today}
              onDone={markDone}
              onMove={moveSession}
              onRemove={removeSession}
            />
          </section>

          {/* B + D — Study timeline from today */}
          <section className="mt-5">
            <SeasonTimeline
              weeks={weeks}
              days={filteredDays}
              colors={cal.colors}
              today={today}
              onDone={markDone}
              onMove={moveSession}
              onRemove={removeSession}
            />
          </section>

          {/* E — Unscheduled topics */}
          <section className="mt-5">
            <UnscheduledTopics topics={topics} items={items} exams={upcoming} colors={cal.colors} />
          </section>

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
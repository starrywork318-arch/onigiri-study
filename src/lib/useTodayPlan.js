import { useCallback, useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { asList } from "@/lib/list";
import { daysUntil, todayISO } from "@/lib/scheduler";
import { buildCalendarFromItems } from "@/lib/season-calendar";
import {
  applyRebalance,
  cancelRebalance,
  ensurePlan,
  markItemDone,
  rebalancePreview,
  syncMissed,
  undoRebalance,
} from "@/lib/study-fns";
import { toast } from "sonner";

// Shared plan state for the Today home page and the gadget. Reads the same
// persisted ScheduledItem records the Season tab uses, so marking an item done
// in any of the three views is visible in the others after a normal navigation
// (no page reload). Only item status changes — FSRS and familiarity are untouched.
export function useTodayPlan() {
  const [exams, setExams] = useState([]);
  const [topics, setTopics] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const reloadItems = useCallback(async () => {
    setItems(asList(await base44.entities.ScheduledItem.list({ sort: "-created_date", limit: 1000 })));
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [examList, topicList] = await Promise.all([
          base44.entities.Exam.list({ sort: "exam_date" }),
          base44.entities.Topic.list({ sort: "-created_date", limit: 500 }),
        ]);
        if (!alive) return;
        const ex = asList(examList);
        setExams(ex);
        setTopics(asList(topicList));
        const initial = asList(await base44.entities.ScheduledItem.list({ sort: "-created_date", limit: 1000 }));
        if (!alive) return;
        setItems(initial);
        setLoading(false);
        // generate the plan only for exams without items; only sync missed
        // days for exams that actually have overdue pending items. Keeps a
        // repeat mount light once a plan exists.
        (async () => {
          const haveItems = new Set(initial.map((it) => it.exam_id));
          const needPlan = ex.filter((e) => !haveItems.has(e.id));
          const needSync = ex.filter((e) =>
            initial.some((it) => it.exam_id === e.id && it.status === "pending" && String(it.date).slice(0, 10) < today)
          );
          await Promise.all(needPlan.map((e) => ensurePlan({ data: { examId: e.id } }).catch(() => null)));
          await Promise.all(needSync.map((e) => syncMissed({ data: { examId: e.id } }).catch(() => null)));
          if (!alive) return;
          await reloadItems();
        })();
      } catch {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [reloadItems]);

  const today = todayISO();
  const upcoming = useMemo(
    () =>
      exams
        .filter((e) => e.exam_date && daysUntil(e.exam_date, today) >= 0)
        .sort((a, b) => String(a.exam_date).localeCompare(String(b.exam_date))),
    [exams, today]
  );
  const exam = upcoming[0] || null;

  const cal = useMemo(() => buildCalendarFromItems(items, exams, topics, today), [items, exams, topics, today]);
  const dayAll = cal.days.get(today) || { must: [], optional: [], recheck: [], completed: [], missed: [], papers: [] };
  // Today and the gadget focus on the next exam only — same scope as before —
  // but read from the persisted ScheduledItems so completion is shared with Season.
  const day = useMemo(() => {
    if (!exam) return dayAll;
    const forExam = (arr) => arr.filter((it) => it.exam?.id === exam.id);
    return {
      ...dayAll,
      must: forExam(dayAll.must),
      optional: forExam(dayAll.optional),
      recheck: forExam(dayAll.recheck),
      completed: forExam(dayAll.completed),
      missed: forExam(dayAll.missed),
      papers: dayAll.papers.filter((p) => p.id === exam.id),
    };
  }, [dayAll, exam]);

  const missedItems = items.filter((it) => it.status === "missed");
  const missedCount = missedItems.length;
  const missedDays = new Set(missedItems.map((it) => String(it.date).slice(0, 10)));

  const markDone = useCallback(
    async (itemId) => {
      setItems((prev) => prev.map((it) => (it.id === itemId ? { ...it, status: "done" } : it)));
      try {
        await markItemDone({ data: { itemId } });
      } catch {
        await reloadItems();
        toast.error("Could not mark that done.");
      }
    },
    [reloadItems]
  );

  const startRebalance = useCallback(
    async (trigger) => {
      if (!upcoming.length) return;
      setBusy(true);
      try {
        const p = await rebalancePreview({ data: { examIds: upcoming.map((e) => e.id), trigger: trigger || "manual" } });
        setPreview(p);
        setPreviewOpen(true);
      } catch {
        toast.error("Could not build a rebalance preview.");
      } finally {
        setBusy(false);
      }
    },
    [upcoming]
  );

  const applyPreview = useCallback(async () => {
    if (!preview?.changeId) return;
    setBusy(true);
    try {
      await applyRebalance({ data: { changeId: preview.changeId } });
      await reloadItems();
      setPreviewOpen(false);
      toast("Plan rebalanced.", {
        duration: 15000,
        action: {
          label: "Undo",
          onClick: async () => {
            try {
              await undoRebalance({ data: { changeId: preview.changeId } });
              await reloadItems();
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
  }, [preview, reloadItems]);

  const cancelPreview = useCallback(async () => {
    if (preview?.changeId) await cancelRebalance({ data: { changeId: preview.changeId } }).catch(() => {});
    setPreviewOpen(false);
    setPreview(null);
  }, [preview]);

  return {
    loading,
    exam,
    upcoming,
    topics,
    day,
    colors: cal.colors,
    markDone,
    missedCount,
    missedDays,
    preview,
    previewOpen,
    busy,
    startRebalance,
    applyPreview,
    cancelPreview,
    setPreviewOpen,
  };
}
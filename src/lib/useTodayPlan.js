import { useCallback, useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { daysUntil } from "@/lib/scheduler";
import { buildCalendarFromItems } from "@/lib/season-calendar";
import { useAppToday } from "@/lib/app-today";
import { missedItems } from "@/lib/missed";
import { getRebalanceActionErrorMessage, getRebalancePreviewErrorMessage } from "@/lib/rebalance-errors";
import {
  applyRebalance,
  cancelRebalance,
  markItemDone,
  rebalancePreview,
  undoRebalance,
} from "@/lib/study-fns";
import { useStudyData } from "@/lib/study-cache";
import { setItemStatus } from "@/lib/companion-fns";
import { useTodayAlternates } from "@/lib/today-alternates";
import { broadcastSync, onSyncEvent } from "@/lib/arcade/sync";
import { toast } from "sonner";

// Shared plan state for the Today home page and the gadget. Reads from the
// shared study cache (one fetch per entity, 60s stale) so switching between
// Today, the gadget and Season does not refetch. Shows today's items from ALL
// upcoming exams combined, colour-coded by exam, with an optional exam filter.
// Only item status changes; FSRS/familiarity/rebalance logic is untouched.
export function useTodayPlan() {
  const today = useAppToday();
  const {
    exams,
    topics,
    items,
    status,
    error,
    fetchedAt,
    refetch,
    invalidateItems,
    patchItem,
    refreshTopics,
  } = useStudyData();
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [filter, setFilter] = useState(null);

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
  const { alternates, setAlternate, restoreAlternate } = useTodayAlternates(today);
  const topicById = useMemo(() => new Map(topics.map((t) => [t.id, t])), [topics]);

  // Apply user-chosen alternate topics to AI-recommended must (and completed)
  // slots. The slot count is unchanged — only the displayed topic is swapped,
  // and the original AI recommendation is preserved on the slot for restore.
  const day = useMemo(() => {
    const keep = filter ? (arr) => arr.filter((it) => it.exam && filter.has(it.exam.id)) : (arr) => arr;
    const sub = (arr) =>
      arr.map((it) => {
        const alt = it.item_id ? alternates.get(it.item_id) : null;
        if (!alt) return it;
        const altTopic = topicById.get(alt.alternate_topic_id);
        return altTopic ? { ...it, topic: altTopic, alternateOf: { originalTopic: it.topic, alt } } : it;
      });
    const completedAll = sub(keep(dayAll.completed));
    const optionalDone = completedAll.filter((it) => it.originalKind === "optional");
    const mustCompleted = completedAll.filter((it) => it.originalKind !== "optional");
    return {
      ...dayAll,
      must: sub(keep(dayAll.must)),
      optional: keep(dayAll.optional),
      optionalDone,
      recheck: keep(dayAll.recheck),
      completed: mustCompleted,
      missed: keep(dayAll.missed),
      papers: filter ? dayAll.papers.filter((p) => filter.has(p.id)) : dayAll.papers,
    };
  }, [dayAll, filter, alternates, topicById]);

  const missed = useMemo(() => missedItems(items, today), [items, today]);
  const missedCount = missed.length;
  const optionalStats = useMemo(() => {
    const tod = items.filter(
      (it) =>
        String(it.date).slice(0, 10) === today &&
        it.kind === "optional" &&
        (!filter || (it.exam_id && filter.has(it.exam_id)))
    );
    return { done: tod.filter((it) => it.status === "done").length, total: tod.length };
  }, [items, today, filter]);
  const missedDays = useMemo(() => new Set(missed.map((it) => String(it.date).slice(0, 10))), [missed]);

  const markDone = useCallback(
    async (itemId) => {
      patchItem(itemId, { status: "done", completed_at: new Date().toISOString() });
      try {
        await markItemDone({ data: { itemId } });
        broadcastSync("checklist");
      } catch {
        await invalidateItems();
        toast.error("Could not mark that done.");
      }
    },
    [invalidateItems, patchItem]
  );

  // Toggle a scheduled item complete / incomplete. Updates the same ScheduledItem
  // the companion uses, so the website and companion stay in sync both ways.
  const setDone = useCallback(
    async (itemId, done) => {
      patchItem(itemId, done ? { status: "done", completed_at: new Date().toISOString() } : { status: "pending" });
      try {
        await setItemStatus({ data: { itemId, done } });
        broadcastSync("checklist");
      } catch {
        await invalidateItems();
        toast.error("Could not update that task.");
      }
    },
    [invalidateItems, patchItem]
  );

  // User-added Optional topics (Today page). A new Topic (source "manual") and a
  // manual ScheduledItem (kind "optional", locked from rebalance) are created
  // together so the auto-scheduler sees the topic as already planned and never
  // generates a Must item for it. Edit renames the Topic; remove deletes both.
  const addOptional = useCallback(
    async ({ name, examId }) => {
      const topic = await base44.entities.Topic.create({
        exam_id: examId,
        title: name,
        source: "manual",
        is_heading: false,
        familiarity: "unknown",
        verification_method: "none",
      });
      const item = await base44.entities.ScheduledItem.create({
        exam_id: examId,
        topic_id: topic.id,
        date: today,
        kind: "optional",
        manual: true,
        status: "pending",
      });
      await Promise.all([refreshTopics(), invalidateItems()]);
      broadcastSync("checklist");
      return { topic, item };
    },
    [today, refreshTopics, invalidateItems]
  );

  const editOptional = useCallback(
    async ({ itemId, topicId, name }) => {
      await base44.entities.Topic.update(topicId, { title: name });
      await refreshTopics();
    },
    [refreshTopics]
  );

  const removeOptional = useCallback(
    async ({ itemId, topicId }) => {
      await Promise.all([
        base44.entities.ScheduledItem.delete(itemId).catch(() => {}),
        base44.entities.Topic.delete(topicId).catch(() => {}),
      ]);
      await Promise.all([refreshTopics(), invalidateItems()]);
      broadcastSync("checklist");
    },
    [refreshTopics, invalidateItems]
  );

  // Same-browser cross-tab sync: another tab (companion) toggled a scheduled
  // item — refetch this tab's items so the Today plan stays in sync without a
  // refresh. The sender never receives its own message.
  useEffect(() => {
    return onSyncEvent((ev) => {
      if (ev?.type === "checklist") invalidateItems();
    });
  }, [invalidateItems]);

  const startRebalance = useCallback(
    async (trigger) => {
      if (!upcoming.length) return;
      setBusy(true);
      try {
        const p = await rebalancePreview({ data: { examIds: upcoming.map((e) => e.id), trigger: trigger || "manual" } });
        setPreview(p);
        setPreviewOpen(true);
      } catch (error) {
        toast.error(getRebalancePreviewErrorMessage(error));
      } finally {
        setBusy(false);
      }
    },
    [upcoming]
  );

  const applyPreview = useCallback(async (manualAssignments = []) => {
    if (!preview?.changeId) return;
    setBusy(true);
    try {
      await applyRebalance({ data: { changeId: preview.changeId, manualAssignments } });
      await invalidateItems();
      setPreviewOpen(false);
      toast("Plan rebalanced.", {
        duration: 15000,
        action: {
          label: "Undo",
          onClick: async () => {
            try {
              await undoRebalance({ data: { changeId: preview.changeId } });
              await invalidateItems();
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
  }, [preview, invalidateItems]);

  const cancelPreview = useCallback(async () => {
    if (preview?.changeId) await cancelRebalance({ data: { changeId: preview.changeId } }).catch(() => {});
    setPreviewOpen(false);
    setPreview(null);
  }, [preview]);

  const toggleExam = useCallback(
    (id) =>
      setFilter((prev) => {
        if (!prev) return new Set([id]);
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next.size === 0 ? null : next;
      }),
    []
  );

  return {
    today,
    loading: !fetchedAt && (status === "loading" || status === "retrying"),
    retrying: status === "retrying" && !fetchedAt,
    loadError: status === "error",
    error,
    refetch,
    exam,
    upcoming,
    topics,
    day,
    colors: cal.colors,
    markDone,
    setDone,
    setAlternate,
    restoreAlternate,
    addOptional,
    editOptional,
    removeOptional,
    missedCount,
    missedDays,
    optionalStats,
    filter,
    toggleExam,
    clearFilter: () => setFilter(null),
    preview,
    previewOpen,
    busy,
    startRebalance,
    applyPreview,
    cancelPreview,
    setPreviewOpen,
  };
}
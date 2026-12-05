import { useCallback, useEffect, useMemo, useState } from "react";
import { daysUntil } from "@/lib/scheduler";
import { buildCalendarFromItems } from "@/lib/season-calendar";
import { useAppToday } from "@/lib/app-today";
import { missedItems } from "@/lib/missed";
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
    return {
      ...dayAll,
      must: sub(keep(dayAll.must)),
      optional: keep(dayAll.optional),
      recheck: keep(dayAll.recheck),
      completed: sub(keep(dayAll.completed)),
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
import { useCallback, useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { asList } from "@/lib/list";
import { priorityFor } from "@/lib/scheduler";

// User-chosen alternate topics for AI-recommended Must-Study slots on the
// Today page. Stored in the TopicAlternate entity (owner-only) so a choice
// survives refresh and revisits. The slot is keyed by ScheduledItem id (must
// items); re-verify items are not swappable, so no composite key is needed.

let cache = { all: [], fetchedAt: 0 };
const subs = new Set();
function emit() {
  subs.forEach((s) => s());
}

async function load(force) {
  if (!force && cache.fetchedAt && Date.now() - cache.fetchedAt < 60000) return;
  try {
    const all = asList(await base44.entities.TopicAlternate.list({ limit: 500, sort: "-created_date" }));
    cache = { all, fetchedAt: Date.now() };
    emit();
  } catch {
    /* ignore — picker just won't show saved alternates until next load */
  }
}

export function useTodayAlternates(today) {
  const [, force] = useState(0);
  useEffect(() => {
    const cb = () => force((x) => x + 1);
    subs.add(cb);
    load(false);
    return () => subs.delete(cb);
  }, []);

  const forToday = cache.all.filter((a) => String(a.date).slice(0, 10) === today);
  const alternates = new Map(forToday.map((a) => [a.slot_key, a]));

  const setAlternate = useCallback(async ({ slotKey, date, examId, originalTopicId, alternateTopicId }) => {
    const existing = cache.all.find((a) => a.slot_key === slotKey);
    let rec;
    if (existing) {
      rec = await base44.entities.TopicAlternate.update(existing.id, { alternate_topic_id: alternateTopicId });
      cache = { ...cache, all: cache.all.map((a) => (a.id === existing.id ? rec : a)) };
    } else {
      rec = await base44.entities.TopicAlternate.create({
        slot_key: slotKey,
        date,
        exam_id: examId,
        original_topic_id: originalTopicId,
        alternate_topic_id: alternateTopicId,
      });
      cache = { ...cache, all: [rec, ...cache.all] };
    }
    emit();
    return rec;
  }, []);

  const restoreAlternate = useCallback(async (slotKey) => {
    const existing = cache.all.find((a) => a.slot_key === slotKey);
    if (!existing) return;
    await base44.entities.TopicAlternate.delete(existing.id);
    cache = { ...cache, all: cache.all.filter((a) => a.id !== existing.id) };
    emit();
  }, []);

  return { alternates, setAlternate, restoreAlternate, reloadAlternates: () => load(true) };
}

function examMaxFrequency(topics, examId) {
  let max = 0;
  for (const t of topics) if (t.exam_id === examId && !t.is_heading) max = Math.max(max, Number(t.frequency) || 0);
  return max;
}

// Eligible alternate topics for an AI-recommended Must-Study topic: same exam,
// similar urgency (priority within a band of the original), not already shown
// or reserved today, and not the original itself. Uses the app's existing
// priorityFor urgency rules — no separate ranking source.
export function alternateCandidates(originalTopic, topics, usedTopicIds) {
  if (!originalTopic) return [];
  const examId = originalTopic.exam_id;
  const maxFreq = examMaxFrequency(topics, examId);
  const oPrio = priorityFor(originalTopic, maxFreq);
  const used = new Set(usedTopicIds);
  used.add(originalTopic.id);
  const cands = topics
    .filter((t) => t && t.exam_id === examId && !t.is_heading && !used.has(t.id))
    .map((t) => {
      const priority = priorityFor(t, maxFreq);
      const delta = priority - oPrio;
      const ratio = oPrio > 0 ? Math.abs(delta) / oPrio : 0;
      const rel = ratio <= 0.12 ? "match" : delta < 0 ? "lower" : "higher";
      return { topic: t, priority, delta, rel };
    })
    .sort((a, b) => Math.abs(a.delta) - Math.abs(b.delta));
  const band = cands.filter((c) => (oPrio > 0 ? c.priority >= oPrio * 0.5 && c.priority <= oPrio * 1.5 : true));
  const list = band.length ? band : cands.slice(0, 6);
  return list.slice(0, 10);
}
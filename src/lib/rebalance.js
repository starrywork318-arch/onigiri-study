import { daysUntil, masteryFor, todayISO } from "@/lib/scheduler";

export const MINUTES = { must: 25, optional: 15, recheck: 10 };

function toMs(iso) {
  const [y, m, d] = String(iso || "").slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return null;
  return Date.UTC(y, m - 1, d);
}
function toISO(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

// Days available for an exam, from today up to (but not including) the exam
// date, with days-off and blackout dates removed. The last study day before the
// exam is capped at 60% so the eve of an exam is lighter.
export function availableDays(exam, settings, today) {
  const start = toMs(today);
  const end = toMs(exam?.exam_date);
  if (start == null || end == null) return [];
  const cap = Math.max(15, Number(settings?.capacity_minutes) || 180);
  const daysOff = new Set(Array.isArray(settings?.days_off) ? settings.days_off : []);
  const blackout = new Set(Array.isArray(settings?.blackout_dates) ? settings.blackout_dates : []);
  const out = [];
  for (let ms = start; ms < end; ms += 86400000) {
    const date = toISO(ms);
    const dow = new Date(ms).getUTCDay();
    if (daysOff.has(dow) || blackout.has(date)) continue;
    const isLast = ms + 86400000 >= end;
    out.push({ date, cap: isLast ? Math.round(cap * 0.6) : cap });
  }
  return out;
}

function priorityKey(item) {
  const t = item.topic || {};
  const exam = item.exam || {};
  const recheckDue = t.recheck_at && daysUntil(t.recheck_at, item.today) <= 0 ? 1 : 0;
  const proximity = Math.max(0, daysUntil(exam.exam_date, item.today)); // nearer = smaller
  const freq = Number(t.frequency) || 0;
  const mastery = masteryFor(t, item.today); // lower = less retrievable
  // Sort: recheckDue desc, proximity asc, frequency desc, mastery asc.
  return [recheckDue, -proximity, freq, -mastery];
}

// Pure placement: returns { placement: Map<itemId, date>, unplaced: [items], dayLoad: Map<date, minutes> }
export function computeRebalance(items, exams, settings, today) {
  const dayLoad = new Map();
  const examsById = new Map(exams.map((e) => [e.id, e]));
  const daysByExam = new Map();
  for (const e of exams) daysByExam.set(e.id, availableDays(e, settings, today));

  const enriched = items
    .filter((it) => it.status !== "done")
    .map((it) => ({ ...it, exam: examsById.get(it.exam_id), topic: it.topic, today }));

  // Sessions the student moved themselves are locked in place — they consume
  // capacity first, then auto-planned sessions fill the remaining days. A
  // manual session whose date is no longer possible (the exam moved earlier, or
  // the date slipped into the past) falls back to automatic placement instead
  // of being silently dropped or kept on an impossible day.
  const manualValid = (item) => {
    const exam = examsById.get(item.exam_id);
    if (!exam) return false;
    const d = String(item.date).slice(0, 10);
    return d >= today && d < String(exam.exam_date).slice(0, 10);
  };
  const manualItems = enriched.filter((it) => it.manual && manualValid(it));
  const autoItems = enriched.filter((it) => !(it.manual && manualValid(it)));

  const placement = new Map();
  const unplaced = [];
  for (const item of manualItems) {
    const date = String(item.date).slice(0, 10);
    placement.set(item.id, date);
    dayLoad.set(date, (dayLoad.get(date) || 0) + MINUTES[item.kind]);
  }

  // Must-study first so they are never silently dropped; within that, the priority order.
  autoItems.sort((a, b) => {
    const ka = priorityKey(a);
    const kb = priorityKey(b);
    for (let i = 0; i < ka.length; i++) {
      if (ka[i] !== kb[i]) return kb[i] - ka[i];
    }
    return 0;
  });

  for (const item of autoItems) {
    const days = daysByExam.get(item.exam_id) || [];
    // Pick the available day with the most remaining capacity (spreads backlog).
    let best = null;
    let bestRemaining = -1;
    for (const day of days) {
      const used = dayLoad.get(day.date) || 0;
      const remaining = day.cap - used;
      if (remaining < MINUTES[item.kind]) continue;
      if (remaining > bestRemaining) {
        bestRemaining = remaining;
        best = day;
      }
    }
    if (!best) {
      unplaced.push(item);
      continue;
    }
    placement.set(item.id, best.date);
    dayLoad.set(best.date, (dayLoad.get(best.date) || 0) + MINUTES[item.kind]);
  }

  return { placement, unplaced, dayLoad };
}

// Per-exam overload: must-study minutes vs available capacity before that exam.
export function computeOverload(exams, items, settings, today) {
  const out = [];
  for (const exam of exams) {
    const days = availableDays(exam, settings, today);
    const cap = days.reduce((a, d) => a + d.cap, 0);
    const mustItems = items.filter((it) => it.exam_id === exam.id && it.kind === "must" && it.status !== "done");
    const mustMin = mustItems.reduce((a, it) => a + MINUTES.must, 0);
    if (mustMin > cap) {
      // Option (c): lowest-frequency must items moved to optional until it fits.
      const sorted = [...mustItems].sort((a, b) => (Number(a.topic?.frequency) || 0) - (Number(b.topic?.frequency) || 0));
      let moving = [];
      let remaining = mustMin;
      for (const it of sorted) {
        if (remaining <= cap) break;
        moving.push(it);
        remaining -= MINUTES.must;
      }
      out.push({
        exam,
        mustMinutes: mustMin,
        availableMinutes: cap,
        moveToOptional: moving.map((it) => ({ item: it, title: it.topic?.title || "" })),
      });
    }
  }
  return out;
}

export function hhmm(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h && m) return `${h}h ${m}m`;
  if (h) return `${h}h`;
  return `${m}m`;
}
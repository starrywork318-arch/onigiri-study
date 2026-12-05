import { buildSchedule, daysUntil, todayISO } from "@/lib/scheduler";

const PALETTE = ["#2E4739", "#B5572B", "#3A6A8C", "#7A5A8C", "#8A6B2C", "#5C7A4A", "#9C4B5A", "#4A6A7A"];

export function examColors(exams = []) {
  const map = new Map();
  exams.forEach((e, i) => map.set(e.id, PALETTE[i % PALETTE.length]));
  return map;
}

function toMs(iso) {
  const [y, m, d] = String(iso || "").slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return null;
  return Date.UTC(y, m - 1, d);
}
function toISO(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}
function weekdayIndex(iso) {
  const ms = toMs(iso);
  if (ms == null) return 0;
  return (new Date(ms).getUTCDay() + 6) % 7; // 0 = Monday
}

export function weekDays(iso) {
  const ms = toMs(iso);
  if (ms == null) return [];
  const start = ms - weekdayIndex(iso) * 86400000;
  return Array.from({ length: 7 }, (_, i) => toISO(start + i * 86400000));
}

// Continuous week list starting at `today` (no past dates): week 0 runs today →
// next Sunday, then full Mon–Sun weeks until `until` is passed. Used by the
// Season timeline so the first visible date is always today.
export function weeksFromToday(today, until) {
  const start = toMs(today);
  const end = toMs(until);
  if (start == null) return [];
  const out = [];
  const firstDow = (new Date(start).getUTCDay() + 6) % 7; // 0 = Monday
  const firstLen = 7 - firstDow; // today → Sunday inclusive
  const week0 = [];
  for (let i = 0; i < firstLen; i++) week0.push(toISO(start + i * 86400000));
  out.push(week0);
  let cursor = toISO(start + firstLen * 86400000); // next Monday
  while (toMs(cursor) <= (end == null ? start + 84 * 86400000 : end)) {
    const week = [];
    for (let i = 0; i < 7; i++) week.push(toISO(toMs(cursor) + i * 86400000));
    out.push(week);
    cursor = toISO(toMs(cursor) + 7 * 86400000);
    if (out.length > 26) break; // safety cap (~6 months)
  }
  return out;
}

export function monthGrid(iso) {
  const [y, m] = String(iso).slice(0, 10).split("-").map(Number);
  const first = toISO(Date.UTC(y, m - 1, 1));
  const start = toMs(first) - weekdayIndex(first) * 86400000;
  return Array.from({ length: 42 }, (_, i) => toISO(start + i * 86400000));
}

export function addDaysISO(iso, n) {
  const ms = toMs(iso);
  return ms == null ? iso : toISO(ms + n * 86400000);
}

export function addMonthsISO(iso, n) {
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + n, 1));
  const ty = target.getUTCFullYear();
  const tm = target.getUTCMonth();
  const lastDay = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  return toISO(Date.UTC(ty, tm, Math.min(d, lastDay)));
}

export function monthLabel(iso) {
  const ms = toMs(iso);
  if (ms == null) return "";
  return new Date(ms).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}

export function weekLabel(iso) {
  const days = weekDays(iso);
  if (!days.length) return "";
  const fmt = (d) =>
    new Date(toMs(d)).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const yr = new Date(toMs(days[0])).toLocaleDateString("en-GB", { year: "numeric", timeZone: "UTC" });
  return `${fmt(days[0])} – ${fmt(days[6])} ${yr}`;
}

// Estimated study minutes per item kind.
export const MINUTES = { must: 25, optional: 15, recheck: 10, completed: 20, missed: 15 };
export function dayMinutes(day) {
  if (!day) return 0;
  return (
    (day.must.length || 0) * MINUTES.must +
    (day.optional.length || 0) * MINUTES.optional +
    (day.recheck.length || 0) * MINUTES.recheck
  );
}

// Build a date -> day map across the whole season. Future days come from each
// exam's schedule (today -> exam date); past days show completed verification
// events and missed (overdue) re-checks. Does not change scheduling logic.
export function buildSeasonCalendar(exams = [], allTopics = [], attempts = [], sessions = [], fromISO = todayISO()) {
  const colors = examColors(exams);
  const headingsById = new Map(allTopics.filter((t) => t.is_heading).map((t) => [t.id, t.title]));
  const examById = new Map(exams.map((e) => [e.id, e]));
  const upcoming = exams
    .filter((e) => e.exam_date && daysUntil(e.exam_date, fromISO) >= 0)
    .sort((a, b) => String(a.exam_date).localeCompare(String(b.exam_date)));

  const days = new Map();
  const ensure = (date) => {
    if (!days.has(date))
      days.set(date, { date, must: [], optional: [], recheck: [], completed: [], missed: [], papers: [] });
    return days.get(date);
  };

  const stamp = (topic, exam, kind) => ({
    topic,
    exam,
    kind,
    heading: headingsById.get(topic.parent_id) || "",
  });

  for (const exam of upcoming) {
    const topics = allTopics.filter((t) => t.exam_id === exam.id && !t.is_heading);
    const sched = buildSchedule(topics, exam.exam_date, fromISO);
    for (const day of sched) {
      const entry = ensure(day.date);
      for (const item of day.must) entry.must.push(stamp(item.topic, exam, "must"));
      for (const item of day.optional) entry.optional.push(stamp(item.topic, exam, "optional"));
    }
    ensure(exam.exam_date).papers.push(exam);
  }

  const withRecheck = allTopics.filter(
    (t) => !t.is_heading && t.verification_method && t.verification_method !== "none" && t.recheck_at
  );
  for (const t of withRecheck) {
    const exam = examById.get(t.exam_id);
    if (!exam) continue;
    const d = String(t.recheck_at).slice(0, 10);
    if (daysUntil(d, fromISO) <= 0) ensure(fromISO).recheck.push(stamp(t, exam, "recheck"));
    else ensure(d).recheck.push(stamp(t, exam, "recheck"));
  }

  const eventsByDate = (list) => {
    for (const ev of list) {
      const t = allTopics.find((x) => x.id === ev.topic_id);
      if (!t) continue;
      const exam = examById.get(t.exam_id);
      const d = String(ev.created_date || "").slice(0, 10);
      if (!d) continue;
      ensure(d).completed.push(stamp(t, exam, "completed"));
    }
  };
  eventsByDate(attempts);
  eventsByDate(sessions);

  for (const t of withRecheck) {
    const d = String(t.recheck_at).slice(0, 10);
    if (daysUntil(d, fromISO) >= 0) continue; // only past recheck dates count as missed
    const exam = examById.get(t.exam_id);
    if (!exam) continue;
    const verifiedAfter = [...attempts, ...sessions].some(
      (ev) => ev.topic_id === t.id && String(ev.created_date || "").slice(0, 10) >= d
    );
    if (!verifiedAfter) ensure(d).missed.push(stamp(t, exam, "missed"));
  }

  return { days, colors, exams: upcoming };
}

// Build the calendar day map from persisted ScheduledItems. Must/optional come
// from pending items; completed/missed from item status; re-verify from each
// topic's recheck_at; papers from exam dates. Only placement is stored here —
// no FSRS or familiarity is changed.
export function buildCalendarFromItems(items = [], exams = [], topics = [], today = todayISO()) {
  const colors = examColors(exams);
  const headingsById = new Map(topics.filter((t) => t.is_heading).map((t) => [t.id, t.title]));
  const topicById = new Map(topics.map((t) => [t.id, t]));
  const examById = new Map(exams.map((e) => [e.id, e]));
  const days = new Map();
  const ensure = (date) => {
    if (!days.has(date)) days.set(date, { date, must: [], optional: [], recheck: [], completed: [], missed: [], papers: [] });
    return days.get(date);
  };
  const stamp = (it, kind) => {
    const topic = topicById.get(it.topic_id);
    const exam = examById.get(it.exam_id);
    return { item_id: it.id, topic, exam, kind, originalKind: it.kind, manual: Boolean(it.manual), heading: topic ? headingsById.get(topic.parent_id) || "" : "" };
  };
  for (const it of items) {
    // Skip orphan items whose Topic was deleted: they can't be studied, so they
    // must not count toward Must/Optional totals or render as a row.
    if (!topicById.has(it.topic_id)) continue;
    const d = String(it.date).slice(0, 10);
    // Done → completed; pending on a day that has passed → missed (appToday-aware,
    // so the dev simulate-today control works without server mutation); else its kind.
    const kind =
      it.status === "done"
        ? "completed"
        : it.status === "missed" || (it.status === "pending" && d < today)
        ? "missed"
        : it.kind;
    const entry = ensure(d);
    if (kind === "completed") entry.completed.push(stamp(it, "completed"));
    else if (kind === "missed") entry.missed.push(stamp(it, "missed"));
    else if (kind === "must") entry.must.push(stamp(it, "must"));
    else if (kind === "optional") entry.optional.push(stamp(it, "optional"));
  }
  for (const t of topics) {
    if (t.is_heading || !t.verification_method || t.verification_method === "none" || !t.recheck_at) continue;
    const exam = examById.get(t.exam_id);
    const d = String(t.recheck_at).slice(0, 10);
    const target = daysUntil(d, today) <= 0 ? today : d;
    ensure(target).recheck.push({ topic: t, exam, kind: "recheck", originalKind: "recheck", heading: headingsById.get(t.parent_id) || "" });
  }
  for (const exam of exams) {
    if (exam.exam_date) ensure(exam.exam_date).papers.push(exam);
  }
  // Order each day's study items: nearer exam first, then higher frequency.
  const byPriority = (arr) =>
    arr.sort((a, b) => {
      const ea = String(a.exam?.exam_date || "9999");
      const eb = String(b.exam?.exam_date || "9999");
      if (ea !== eb) return ea.localeCompare(eb);
      return (b.topic?.frequency || 0) - (a.topic?.frequency || 0);
    });
  for (const d of days.values()) {
    byPriority(d.must);
    byPriority(d.optional);
    byPriority(d.recheck);
  }
  return { days, colors };
}
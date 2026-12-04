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
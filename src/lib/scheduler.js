export const FAMILIARITY_LEVELS = ["never", "skimmed", "recall", "teach"];

export const FAMILIARITY_META = {
  teach: { label: "Can teach it", short: "Teach", hint: "Verified by explaining it to an AI learner" },
  recall: { label: "Can recall it", short: "Recall", hint: "Verified by 40 short-answer questions" },
  skimmed: { label: "Skimmed only", short: "Skimmed", hint: "Scored by how recently you revised it" },
  never: { label: "Never heard of it", short: "New", hint: "Not studied yet" },
};

export function todayISO() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function toMs(value) {
  const [y, m, d] = String(value || "").slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return null;
  return Date.UTC(y, m - 1, d);
}

function toISO(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

export function daysUntil(dateISO, fromISO = todayISO()) {
  const target = toMs(dateISO);
  const start = toMs(fromISO);
  if (target == null || start == null) return 0;
  return Math.round((target - start) / 86400000);
}

export function formatDayLabel(dateISO) {
  const ms = toMs(dateISO);
  if (ms == null) return "";
  return new Date(ms).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export function formatLongDate(dateISO) {
  const ms = toMs(dateISO);
  if (ms == null) return "";
  return new Date(ms).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function daysSince(dateISO, fromISO = todayISO()) {
  const past = toMs(dateISO);
  const now = toMs(fromISO);
  if (past == null || now == null) return null;
  return Math.max(0, Math.round((now - past) / 86400000));
}

// How much of the topic the student already holds, 0 = nothing, 1 = can teach it.
export function masteryFor(topic, fromISO = todayISO()) {
  const level = topic?.familiarity || "never";
  if (level === "teach") return 0.88;
  if (level === "recall") return 0.62;
  if (level === "skimmed") {
    const days = daysSince(topic?.last_revised_date, fromISO);
    if (days == null) return 0.28;
    if (days <= 7) return 0.5;
    if (days <= 30) return 0.4;
    if (days <= 90) return 0.3;
    return 0.22;
  }
  return 0.06;
}

export function importanceFor(frequency, maxFrequency) {
  const top = Math.max(1, Number(maxFrequency) || 1);
  const share = Math.min(1, (Number(frequency) || 0) / top);
  return 0.45 + 0.55 * share;
}

export function priorityFor(topic, maxFrequency, fromISO = todayISO()) {
  const mastery = masteryFor(topic, fromISO);
  return importanceFor(topic?.frequency, maxFrequency) * (1.15 - mastery);
}

// Anki-style spacing: the better you know a topic the later it starts and the
// wider it spreads; the more often it is examined the more repetitions it gets.
export function buildSchedule(topics = [], examDate, fromISO = todayISO(), options = {}) {
  const mustCap = options.mustCap ?? 5;
  const optionalCap = options.optionalCap ?? 4;
  const examMs = toMs(examDate);
  const startMs = toMs(fromISO);
  const horizon = examMs == null || startMs == null ? 1 : Math.max(1, Math.round((examMs - startMs) / 86400000));

  const days = Array.from({ length: horizon }, (_, index) => {
    const date = toISO(startMs + index * 86400000);
    return { date, label: formatDayLabel(date), reviews: [] };
  });

  const maxFrequency = topics.reduce((max, topic) => Math.max(max, Number(topic?.frequency) || 0), 0);

  topics.forEach((topic) => {
    const mastery = masteryFor(topic, fromISO);
    const priority = priorityFor(topic, maxFrequency, fromISO);
    const importance = importanceFor(topic?.frequency, maxFrequency);
    const startOffset = Math.min(horizon - 1, Math.max(0, Math.round(mastery * 3.5)));
    const growth = 1.9 + (1 - mastery) * 0.7;
    const targetReps = 1 + Math.round(importance * 3);

    let offset = startOffset;
    let interval = Math.max(1, startOffset + 1);
    let reps = 0;
    while (offset < horizon && reps < targetReps) {
      days[offset].reviews.push({ topic, priority, mastery, rep: reps });
      reps += 1;
      interval = Math.max(1, Math.round(interval * growth));
      offset += interval;
    }
    if (reps === 0 && days.length) {
      days[Math.min(startOffset, days.length - 1)].reviews.push({ topic, priority, mastery, rep: 0 });
    }
  });

  days.forEach((day, index) => {
    day.reviews.sort((a, b) => b.priority - a.priority);
    const overflow = day.reviews.splice(mustCap + optionalCap);
    if (overflow.length) {
      const target = days[index + 1] || days[index];
      target.reviews.push(...overflow);
    }
  });

  return days.map((day) => {
    const ordered = [...day.reviews].sort((a, b) => b.priority - a.priority);
    const mustCount = ordered.length === 0 ? 0 : Math.max(1, Math.ceil(ordered.length * 0.6));
    return {
      date: day.date,
      label: day.label,
      must: ordered.slice(0, mustCount),
      optional: ordered.slice(mustCount),
      total: ordered.length,
    };
  });
}

export function nextReviewFor(schedule = [], topicId) {
  const day = schedule.find((entry) => [...entry.must, ...entry.optional].some((item) => item.topic?.id === topicId));
  return day ? day.date : null;
}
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
    const dueRecheck = topic.recheck_at && daysUntil(topic.recheck_at, fromISO) <= 0;
    const priority = priorityFor(topic, maxFrequency, fromISO) + (dueRecheck ? 5 : 0);
    const importance = importanceFor(topic?.frequency, maxFrequency);
    const startOffset = dueRecheck ? 0 : Math.min(horizon - 1, Math.max(0, Math.round(mastery * 3.5)));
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

// --- Re-verification: an FSRS-inspired stability / difficulty model ----------
// Each verified topic carries a `stability` (days until it fades) and a
// `difficulty` (0..1). A pass grows stability and eases difficulty; a lapse
// collapses stability, bumps difficulty and drops the familiarity a level.
const BASE_INTERVAL = { teach: 14, recall: 7, skimmed: 3, never: 1 };

export function dropLevel(level) {
  if (level === "teach") return "recall";
  if (level === "recall") return "skimmed";
  return "skimmed";
}

function addDaysISO(dateISO, days) {
  const ms = toMs(dateISO);
  if (ms == null) return null;
  return toISO(ms + Math.max(1, Math.round(days)) * 86400000);
}

export function scheduleSkimRecheck(fromISO = todayISO()) {
  return { stability: 3, difficulty: 0.3, recheck_at: addDaysISO(fromISO, 3) };
}

// Returns the Topic patch that records one re-verification result and books
// the next re-check. `passed` decides grow vs lapse.
export function applyRecheck(topic, passed, fromISO = todayISO()) {
  const familiarity = passed
    ? topic.familiarity === "teach" ? "teach" : "recall"
    : dropLevel(topic.familiarity);
  const isFirst = !topic.verified_at;
  let difficulty = Number(topic.difficulty) || 0.3;
  let stability = Number(topic.stability) || BASE_INTERVAL[topic.familiarity] || 3;

  if (isFirst && passed) {
    stability = BASE_INTERVAL[familiarity] || 3;
    difficulty = 0.3;
  } else if (passed) {
    const ease = 2.2 - difficulty * 1.2;
    stability = Math.min(60, Math.max(2, Math.round(stability * ease)));
    difficulty = Math.max(0.05, difficulty - 0.12);
  } else {
    stability = Math.max(1, Math.round(stability * 0.35));
    difficulty = Math.min(0.95, difficulty + 0.2);
  }

  const recheckCount = (Number(topic.recheck_count) || 0) + 1;
  const interval = passed ? stability : Math.max(1, Math.round(stability));
  return {
    familiarity,
    stability,
    difficulty,
    recheck_count: recheckCount,
    recheck_at: addDaysISO(fromISO, interval),
    verified_at: new Date(`${fromISO}T00:00:00Z`).toISOString(),
  };
}

// --- Combined plan across a whole exam season -------------------------------
// Merges every upcoming exam's today-block into one list, weighting each
// topic by how soon its exam is, and separates anything due for re-verification.
export function buildSeasonPlan(exams = [], allTopics = [], fromISO = todayISO()) {
  const upcoming = exams
    .filter((exam) => exam.exam_date && daysUntil(exam.exam_date, fromISO) >= 0)
    .sort((a, b) => String(a.exam_date).localeCompare(String(b.exam_date)));
  const examById = new Map(upcoming.map((exam) => [exam.id, exam]));

  const due = [];
  const examSummaries = upcoming.map((exam) => {
    const topics = allTopics.filter((topic) => topic.exam_id === exam.id);
    const dLeft = Math.max(0, daysUntil(exam.exam_date, fromISO));
    const urgency = dLeft <= 0 ? 1 : 1 / (1 + dLeft / 10);
    const schedule = buildSchedule(topics, exam.exam_date, fromISO);
    const block = schedule[0];
    (block ? [...block.must, ...block.optional] : []).forEach((item) => {
      due.push({
        topic: item.topic,
        exam,
        priority: item.priority,
        seasonPriority: item.priority * (0.35 + 0.65 * urgency),
      });
    });
    return {
      exam,
      dLeft,
      mustCount: block?.must.length || 0,
      optionalCount: block?.optional.length || 0,
      topicCount: topics.length,
    };
  });

  const recheck = allTopics
    .filter(
      (topic) =>
        topic.verification_method && topic.verification_method !== "none" &&
        topic.recheck_at && daysUntil(topic.recheck_at, fromISO) <= 0
    )
    .map((topic) => ({ topic, exam: examById.get(topic.exam_id) }))
    .filter((entry) => entry.exam);

  const recheckIds = new Set(recheck.map((entry) => entry.topic.id));
  const study = due
    .filter((entry) => !recheckIds.has(entry.topic.id))
    .sort((a, b) => b.seasonPriority - a.seasonPriority);

  const mustCap = 6;
  return {
    must: study.slice(0, mustCap),
    optional: study.slice(mustCap),
    recheck,
    exams: examSummaries,
    totalDue: study.length + recheck.length,
  };
}
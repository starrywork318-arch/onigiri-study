import { initStability, initDifficulty, nextInterval, review as fsrsReview } from "@/lib/fsrs";

export const FAMILIARITY_LEVELS = ["unknown", "never", "skimmed", "recall", "teach"];

export const FAMILIARITY_META = {
  unknown: { label: "Unknown", short: "Unknown", hint: "Not assessed yet — ranked by frequency only" },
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

// Skim-recency: maps days-since-last-revised to the FSRS rating AND the label/
// detail the user sees. One source of truth shared by SkimPanel, FamiliarityPicker
// and selfRateTopic, so the tier shown in the UI and the rating actually applied
// to FSRS can never diverge. Boundaries are the existing 7/30/90-day tiers:
//   <=7 days  -> rating 3 (good)  — still warm, strongest skim
//   <=30 days -> rating 2 (hard)
//   <=90 days -> rating 2 (hard)  — kept as its own case so it can be tuned later
//   >90 days or no date -> rating 1 (again)
export function recencyTier(days) {
  if (days == null) return { tier: "none", label: "No date given", detail: "Pick the last time you looked at it.", rating: 1 };
  if (days <= 7) return { tier: "week", label: "Revised this week", detail: "Still warm — treated as your strongest skim.", rating: 3 };
  if (days <= 30) return { tier: "month", label: "Revised this month", detail: "Fading, but the shape is still there.", rating: 2 };
  if (days <= 90) return { tier: "term", label: "Revised this term", detail: "Needs a proper pass soon.", rating: 2 };
  return { tier: "distant", label: "Distant memory", detail: "Treated almost like a new topic.", rating: 1 };
}

// How much of the topic the student already holds, 0 = nothing, 1 = can teach it.
export function masteryFor(topic, fromISO = todayISO()) {
  const level = topic?.familiarity || "unknown";
  if (level === "unknown") return 0.5;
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
  // Manual priority override: when set, it replaces the automatic ranking
  // score entirely. Topics without an override keep the original algorithm.
  const mp = topic?.manual_priority;
  if (mp === "high") return 100;
  if (mp === "medium") return 20;
  if (mp === "low") return 0.01;
  // Unknown: rank by frequency only — familiarity is excluded entirely, so the
  // topic is neither pushed up (like Never) nor held back (like Teach).
  if (topic?.familiarity === "unknown") return importanceFor(topic?.frequency, maxFrequency);
  const mastery = masteryFor(topic, fromISO);
  return importanceFor(topic?.frequency, maxFrequency) * (1.15 - mastery);
}

// Spread first-coverage across the whole study period (one topic per available
// study day, in priority order), then add FSRS-spaced follow-ups on the nearest
// available day. This fills the calendar instead of cramming every topic into
// the first few days and leaving the rest empty. SM-2/FSRS intervals are
// preserved — only the day a rep lands on is adjusted to a non-rest day.
export function buildSchedule(topics = [], examDate, fromISO = todayISO(), options = {}) {
  const studyable = topics.filter((t) => t && !t.is_heading);
  const mustCap = options.mustCap ?? 5;
  const optionalCap = options.optionalCap ?? 4;
  const examMs = toMs(examDate);
  const startMs = toMs(fromISO);
  const horizon = examMs == null || startMs == null ? 1 : Math.max(1, Math.round((examMs - startMs) / 86400000));

  // Rest days are a scheduling preference, not an absolute restriction. Default
  // to one day per week (Sunday) so the calendar isn't an unbroken wall of study;
  // callers pass daysOff to override (including [] for "study every day").
  // Sessions only avoid rest days — nothing is dropped.
  const daysOffSet = new Set(Array.isArray(options.daysOff) ? options.daysOff : [0]);
  const allDays = Array.from({ length: horizon }, (_, index) => {
    const ms = startMs + index * 86400000;
    const date = toISO(ms);
    const dow = new Date(ms).getUTCDay();
    return { date, label: formatDayLabel(date), raw: index, isRest: daysOffSet.has(dow), reviews: [] };
  });
  const placementDays = allDays.filter((d) => !d.isRest);
  const studyDays = placementDays.length ? placementDays : allDays;
  const cap = mustCap + optionalCap;

  const maxFrequency = studyable.reduce((max, topic) => Math.max(max, Number(topic?.frequency) || 0), 0);

  const ranked = studyable
    .map((topic) => {
      const mastery = masteryFor(topic, fromISO);
      const dueRecheck = topic.recheck_at && daysUntil(topic.recheck_at, fromISO) <= 0;
      const priority = priorityFor(topic, maxFrequency, fromISO) + (dueRecheck ? 5 : 0);
      const importance = importanceFor(topic?.frequency, maxFrequency);
      let s = Number(topic.stability);
      let d = Number(topic.difficulty);
      const hasState = Number.isFinite(s) && s > 0 && Number.isFinite(d);
      if (!hasState) {
        const seed = topic.familiarity === "teach" ? 4 : topic.familiarity === "recall" ? 3 : topic.familiarity === "skimmed" ? 2 : 1;
        s = initStability(seed);
        d = initDifficulty(seed);
      }
      return { topic, priority, mastery, importance, s, d, hasState, dueRecheck };
    })
    .sort((a, b) => b.priority - a.priority);

  // Nearest available (non-rest) study day at/after a raw offset that still has
  // capacity. Scans forward, then backward as a fallback — never onto a rest day.
  const placeFrom = (raw) => {
    const start = Math.max(0, Math.min(raw, horizon - 1));
    for (let j = start; j < horizon; j++) if (!allDays[j].isRest && allDays[j].reviews.length < cap) return allDays[j];
    for (let j = start - 1; j >= 0; j--) if (!allDays[j].isRest && allDays[j].reviews.length < cap) return allDays[j];
    return null;
  };

  // FIRST PASS: one topic per available study day, in priority order (recheck-due
  // / weak / urgent first). Verified topics keep their FSRS re-verification date.
  ranked.forEach((item, rank) => {
    let firstRaw;
    if (item.dueRecheck) firstRaw = 0;
    else if (item.hasState && item.topic.recheck_at) firstRaw = Math.min(horizon - 1, Math.max(0, daysUntil(item.topic.recheck_at, fromISO)));
    else firstRaw = studyDays[Math.min(rank, studyDays.length - 1)].raw;
    const day = placeFrom(firstRaw);
    if (!day) return;
    item.firstRaw = day.raw;
    day.reviews.push({ topic: item.topic, priority: item.priority, mastery: item.mastery, rep: 0 });
  });

  // FOLLOW-UPS: genuine FSRS spacing from the first rep, landed on the nearest
  // available study day with capacity. The SM-2/FSRS interval is unchanged.
  ranked.forEach((item) => {
    if (item.firstRaw == null) return;
    let s = item.s;
    let d = item.d;
    let raw = item.firstRaw;
    const targetReps = 1 + Math.round(item.importance * 3);
    let reps = 1;
    while (reps < targetReps) {
      s = fsrsReview({ s, d }, 3, nextInterval(s)).s;
      raw += nextInterval(s);
      if (raw >= horizon) break;
      const day = placeFrom(raw);
      if (!day) break;
      day.reviews.push({ topic: item.topic, priority: item.priority, mastery: item.mastery, rep: reps });
      reps += 1;
    }
  });

  allDays.forEach((day) => day.reviews.sort((a, b) => b.priority - a.priority));

  return allDays.map((day) => {
    const ordered = [...day.reviews].sort((a, b) => b.priority - a.priority);
    // Manual Must/Optional override: forced topics are placed first, then the
    // automatic 60/40 split runs over the remaining (auto) topics.
    const forcedMust = ordered.filter((o) => o.topic.manual_classification === "must");
    const forcedOptional = ordered.filter((o) => o.topic.manual_classification === "optional");
    const auto = ordered.filter(
      (o) => !o.topic.manual_classification || o.topic.manual_classification === "auto"
    );
    const autoMustCount = auto.length === 0 ? 0 : Math.max(1, Math.ceil(auto.length * 0.6));
    return {
      date: day.date,
      label: day.label,
      must: [...forcedMust, ...auto.slice(0, autoMustCount)],
      optional: [...forcedOptional, ...auto.slice(autoMustCount)],
      total: ordered.length,
    };
  });
}

export function nextReviewFor(schedule = [], topicId) {
  const day = schedule.find((entry) => [...entry.must, ...entry.optional].some((item) => item.topic?.id === topicId));
  return day ? day.date : null;
}

// --- Re-verification driven by genuine FSRS-5 -------------------------------
// Each verified topic carries FSRS Stability (days) and Difficulty (1-10).
// applyRecheck runs one FSRS review on the topic's state and books the next
// re-check at the FSRS interval for the target retention.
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

// rating: 1 again, 2 hard, 3 good, 4 easy. Returns the Topic patch (no
// familiarity — the caller decides the level from the test result).
export function applyRecheck(topic, rating, fromISO = todayISO()) {
  const s = Number(topic.stability);
  const d = Number(topic.difficulty);
  const hasState = Number.isFinite(s) && s > 0 && Number.isFinite(d);
  const lastISO = topic.verified_at ? String(topic.verified_at).slice(0, 10) : topic.last_revised_date || null;
  const elapsed = hasState && lastISO ? Math.max(0, daysSince(lastISO, fromISO) || 0) : 0;

  const next = hasState
    ? fsrsReview({ s, d }, rating, elapsed)
    : { s: initStability(rating), d: initDifficulty(rating) };

  const interval = nextInterval(next.s);
  const recheckCount = (Number(topic.recheck_count) || 0) + 1;
  return {
    stability: Number(next.s.toFixed(4)),
    difficulty: Number(next.d.toFixed(4)),
    recheck_count: recheckCount,
    recheck_at: addDaysISO(fromISO, interval),
    verified_at: new Date(`${fromISO}T00:00:00Z`).toISOString(),
  };
}

// Skim-path re-verification. applyRecheck only lets elapsed time affect the
// outcome when a topic already has FSRS state; on a first-ever skim it seeded
// stability from the rating alone, so two tiers sharing a rating (e.g. 30- and
// 90-day, both "hard") always collapsed to the same schedule. applySkimRecheck
// instead seeds a baseline "good" review state when there is no prior state,
// then runs the REAL elapsed days through fsrsReview — so every recency tier
// produces a distinct stability and recheck date. Only the skim path uses this;
// quiz and teach-it keep calling applyRecheck unchanged. Returns the same shape
// as applyRecheck so callers don't change how they use the result.
export function applySkimRecheck(topic, lastRevisedDate, fromISO = todayISO()) {
  const s = Number(topic.stability);
  const d = Number(topic.difficulty);
  const hasState = Number.isFinite(s) && s > 0 && Number.isFinite(d);
  const elapsed = lastRevisedDate ? daysSince(lastRevisedDate, fromISO) : null;
  const rating = recencyTier(elapsed).rating;
  const state = hasState ? { s, d } : { s: initStability(3), d: initDifficulty(3) };
  const next = fsrsReview(state, rating, elapsed ?? 0);
  const interval = nextInterval(next.s);
  const recheckCount = (Number(topic.recheck_count) || 0) + 1;
  return {
    stability: Number(next.s.toFixed(4)),
    difficulty: Number(next.d.toFixed(4)),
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
    const topics = allTopics.filter((topic) => topic.exam_id === exam.id && !topic.is_heading);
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
        !topic.is_heading &&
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
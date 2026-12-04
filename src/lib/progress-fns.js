import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { asList } from "@/lib/list";

// Server-side aggregation for the Mastery dashboard. Reconstructs how many
// topics sit at each familiarity level over time by replaying VerificationEvent
// history on top of topic creation, and reports the current distribution,
// weekly verification activity, and headline totals. All scoped to the caller
// via RLS; an optional exam filter narrows the pool.

const LEVELS = ["never", "skimmed", "recall", "teach"];
const LEVEL_SET = new Set(LEVELS);

function tsKey(iso) {
  return String(iso || "").slice(0, 19);
}
function dayKey(iso) {
  return String(iso || "").slice(0, 10);
}
// ISO week start (Monday) as YYYY-MM-DD.
function weekKey(iso) {
  const d = new Date(String(iso || ""));
  if (isNaN(d.getTime())) return null;
  const dow = d.getUTCDay(); // 0 Sun .. 6 Sat
  const back = dow === 0 ? 6 : dow - 1;
  const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - back));
  return monday.toISOString().slice(0, 10);
}

export const getProgressData = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ examIds: z.array(z.string()).optional() }).optional())
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const ids = data?.examIds?.length ? data.examIds : null;
    const query = ids ? { exam_id: { $in: ids } } : {};

    const allTopics = asList(await base44.entities.Topic.filter(query));
    const topics = allTopics.filter((t) => t.is_heading !== true);
    const topicSet = new Set(topics.map((t) => t.id));

    // Current distribution — source of truth is Topic.familiarity (includes any
    // manual edits; the timeline below only reflects logged verifications).
    const dist = { never: 0, skimmed: 0, recall: 0, teach: 0 };
    for (const t of topics) {
      const lv = LEVEL_SET.has(t.familiarity) ? t.familiarity : "never";
      dist[lv] += 1;
    }

    const allEvents = asList(await base44.entities.VerificationEvent.filter(query));
    const events = allEvents
      .filter((e) => e.topic_id && topicSet.has(e.topic_id))
      .sort((a, b) => String(a.created_date || "").localeCompare(String(b.created_date || "")));

    // Reconstruct the timeline: a "created" moment adds a topic as "never"; a
    // "verify" moment moves it from its previous level to familiarity_after.
    const moments = [];
    for (const t of topics) {
      const ts = tsKey(t.created_date);
      if (ts) moments.push({ ts, type: "created", topic: t.id });
    }
    for (const e of events) {
      const ts = tsKey(e.created_date);
      if (!ts) continue;
      const after = LEVEL_SET.has(e.familiarity_after) ? e.familiarity_after : null;
      if (!after) continue;
      moments.push({ ts, type: "verify", topic: e.topic_id, after });
    }
    // created before verify when timestamps tie, so a just-added topic exists in
    // the pool before its first verification moves it.
    moments.sort((a, b) => a.ts.localeCompare(b.ts) || (a.type === "created" ? -1 : 1));

    const state = new Map();
    const tally = { never: 0, skimmed: 0, recall: 0, teach: 0 };
    const snapshot = (date) => ({ date, never: tally.never, skimmed: tally.skimmed, recall: tally.recall, teach: tally.teach });
    const timeline = [];
    let lastDate = null;
    for (const m of moments) {
      const dk = m.ts.slice(0, 10);
      if (m.type === "created") {
        if (!state.has(m.topic)) { state.set(m.topic, "never"); tally.never += 1; }
      } else {
        const prev = state.get(m.topic) || "never";
        if (tally[prev] > 0) tally[prev] -= 1;
        state.set(m.topic, m.after);
        tally[m.after] += 1;
      }
      if (dk !== lastDate) { timeline.push(snapshot(dk)); lastDate = dk; }
      else timeline[timeline.length - 1] = snapshot(dk);
    }
    const today = new Date().toISOString().slice(0, 10);
    if (lastDate !== today) timeline.push(snapshot(today));

    // Weekly verification activity by method.
    const weekMap = new Map();
    for (const e of events) {
      const wk = weekKey(e.created_date);
      if (!wk) continue;
      const row = weekMap.get(wk) || { week: wk, self: 0, quiz: 0, teach: 0 };
      if (e.method && row[e.method] !== undefined) row[e.method] += 1;
      weekMap.set(wk, row);
    }
    const activity = [...weekMap.values()].sort((a, b) => a.week.localeCompare(b.week)).slice(-14);

    const methodCounts = { self: 0, quiz: 0, teach: 0 };
    for (const e of events) if (e.method && methodCounts[e.method] !== undefined) methodCounts[e.method] += 1;

    const verified = topics.filter((t) => t.verification_method && t.verification_method !== "none").length;
    const progressed = dist.skimmed + dist.recall + dist.teach;

    return {
      totals: { topics: topics.length, events: events.length, verified, progressed, teachable: dist.teach },
      distribution: dist,
      timeline,
      activity,
      methodCounts,
    };
  });
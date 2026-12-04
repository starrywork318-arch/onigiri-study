import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { asList } from "@/lib/list";

// Narrow, authenticated endpoints for the Pac-Man companion (and the future
// native macOS app). They reuse ScheduledItem / Topic / Exam directly — no new
// checklist entity, no duplicate completion records. The website planner and
// the companion read and write the same records, so changes sync both ways.

// Today's checklist: topics scheduled for a given local calendar date
// (YYYY-MM-DD, supplied by the client in the user's local time), grouped by
// exam. Headings are never study tasks (the planner never schedules them, and
// we skip any that slip through). `done` reflects the ScheduledItem status, so
// only items scheduled today AND completed count as today's completion —
// previous days' completeds are not counted here.
export const getTodayChecklist = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).optional())
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const date = data?.date || new Date().toISOString().slice(0, 10);
    const items = asList(await base44.entities.ScheduledItem.filter({ date }));
    const topicIds = [...new Set(items.map((i) => i.topic_id).filter(Boolean))];
    const examIds = [...new Set(items.map((i) => i.exam_id).filter(Boolean))];
    const topics = topicIds.length ? asList(await base44.entities.Topic.filter({ id: { $in: topicIds } })) : [];
    const exams = examIds.length ? asList(await base44.entities.Exam.filter({ id: { $in: examIds } })) : [];
    const topicMap = new Map(topics.map((t) => [t.id, t]));
    const examMap = new Map(exams.map((e) => [e.id, e]));

    const byExam = new Map();
    for (const it of items) {
      const t = topicMap.get(it.topic_id);
      if (!t || t.is_heading) continue;
      const key = it.exam_id;
      if (!byExam.has(key)) {
        const e = examMap.get(key);
        byExam.set(key, { exam_id: key, exam_name: e?.name || "Study", items: [] });
      }
      byExam.get(key).items.push({
        item_id: it.id,
        topic_id: it.topic_id,
        title: t.title,
        kind: it.kind,
        done: it.status === "done",
        manual: !!it.manual,
      });
    }
    const groups = [...byExam.values()];
    const total = groups.reduce((a, g) => a + g.items.length, 0);
    const done = groups.reduce((a, g) => a + g.items.filter((i) => i.done).length, 0);
    return { date, groups, total, done, completion: total ? Math.round((done / total) * 100) : 0 };
  });

// Toggle a scheduled item complete / incomplete. Updates the same ScheduledItem
// record the website uses, so the planner stays in sync.
export const setItemStatus = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ itemId: z.string().min(1), done: z.boolean() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const patch = data.done
      ? { status: "done", completed_at: new Date().toISOString() }
      : { status: "pending" };
    const updated = await base44.entities.ScheduledItem.update(data.itemId, patch);
    return { item: { id: updated.id, status: updated.status, done: updated.status === "done" } };
  });
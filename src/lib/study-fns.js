import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { asList } from "@/lib/list";
import { applyRecheck, applySkimRecheck, dropLevel, buildSchedule, daysUntil, daysSince, recencyTier, todayISO } from "@/lib/scheduler";
import { availableDays, computeRebalance, computeOverload, MINUTES } from "@/lib/rebalance";
import { fetchRebalanceData } from "@/lib/rebalance-data";
import {
  buildRebalanceHistoryItems,
  buildRebalanceSnapshotDocuments,
  bulkUpdateInBatches,
  fetchRebalanceSnapshotDocuments,
  fetchRebalanceSnapshotItems,
} from "@/lib/rebalance-history";
import {
  buildRebalanceApplyUpdates,
  buildRebalanceUndoUpdates,
  prepareManualRebalance,
} from "@/lib/manual-rebalance";
import { runExtractionPipeline } from "@/lib/extraction.server";
import { extractPastPaperQuestions, maybeCreateSourceSuggestion } from "@/lib/reliable-sources";
import { readGoogleDriveConnectorConfig } from "@/lib/google-drive-config.server";
import { buildGoogleDriveListParams, formatGoogleDriveError } from "@/lib/google-drive-api";
import {
  buildPaperCountRows,
  deriveTopicFrequencyUpdates,
  prepareQuestionTopicMatches,
  prepareUnmatchedQuestions,
} from "@/lib/past-paper-matches";
import { buildHeadingMergePlan, createManualTopicMatch } from "@/lib/topic-categorization";

const TOPIC_SCHEMA = {
  type: "object",
  properties: {
    topics: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          summary: { type: "string" },
          key_terms: { type: "array", items: { type: "string" } },
          appearances: { type: "number" },
        },
        required: ["title"],
      },
    },
  },
  required: ["topics"],
};

const GROUP_SCHEMA = {
  type: "object",
  properties: {
    groups: {
      type: "array",
      items: {
        type: "object",
        properties: {
          heading: { type: "string" },
          subtopics: {
            type: "array",
            items: {
              type: "object",
              properties: {
                title: { type: "string" },
                summary: { type: "string" },
                key_terms: { type: "array", items: { type: "string" } },
                appearances: { type: "number" },
              },
              required: ["title"],
            },
          },
        },
        required: ["heading", "subtopics"],
      },
    },
  },
  required: ["groups"],
};

const SUGGEST_SCHEMA = {
  type: "object",
  properties: {
    candidates: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          heading: { type: "string" },
          reason: { type: "string" },
          section: { type: "string" },
        },
        required: ["title", "heading", "reason"],
      },
    },
  },
  required: ["candidates"],
};

const PAST_PAPER_SCHEMA = {
  type: "object",
  properties: {
    matches: {
      type: "array",
      items: {
        type: "object",
        properties: {
          topic_id: { type: "string" },
          question_ref: { type: "string", maxLength: 120 },
          page_number: { type: "number", minimum: 1 },
          question_text: { type: "string", maxLength: 1000 },
          evidence: { type: "string", maxLength: 1000 },
          confidence: { type: "number", minimum: 0, maximum: 1 },
        },
        required: ["topic_id", "question_ref", "page_number", "question_text", "evidence", "confidence"],
      },
    },
    unmatched: {
      type: "array",
      items: {
        type: "object",
        properties: {
          question_ref: { type: "string", maxLength: 120 },
          page_number: { type: "number", minimum: 1 },
          question_text: { type: "string", maxLength: 1000 },
          evidence: { type: "string", maxLength: 1000 },
        },
        required: ["question_ref", "page_number", "question_text", "evidence"],
      },
    },
  },
  required: ["matches", "unmatched"],
};

function examLabel(exam) {
  return [exam?.course_code, exam?.name].filter(Boolean).join(" · ");
}

function topicContext(topic, exam) {
  return [
    `Course: ${examLabel(exam)}`,
    `Topic: ${topic.title}`,
    topic.summary ? `Core content: ${topic.summary}` : "",
    topic.key_terms?.length ? `Key terms: ${topic.key_terms.join(", ")}` : "",
    `Appeared in ${topic.frequency || 0} past-paper question(s).`,
  ]
    .filter(Boolean)
    .join("\n");
}

// Grounding for quiz/teach: the user's own uploaded past papers and notes for
// the exam. Past papers are the source of real exam questions; notes/source
// materials are the source of model answers. The topic's own source file is
// preferred first among notes. Capped to bound cost. NOTE: the "reliable
// sources" section (curated sources for guideline/locality-specific answers)
// is NOT built yet — until it exists this uses whatever notes/past papers the
// user uploaded for the exam.
async function groundingFiles(base44, examId, topic) {
  const materials = asList(await base44.entities.Material.filter({ exam_id: examId }));
  const papers = materials.filter((m) => m.kind === "past_paper" && m.file_uri);
  const sourceNotes = materials.filter((m) => m.is_source && m.file_uri);
  const otherNotes = materials.filter((m) => m.kind === "notes" && m.file_uri && !m.is_source);
  const notes = sourceNotes.concat(otherNotes);
  if (topic?.source_material_id) {
    notes.sort((a, b) => (a.id === topic.source_material_id ? -1 : b.id === topic.source_material_id ? 1 : 0));
  }
  const reliableSources = asList(await base44.entities.ReliableSource.filter({ exam_id: examId })).filter((s) => s.active);
  return { reliableSources, notes, papers };
}

// Recompute every non-manual subtopic's frequency as the sum of its per-paper
// counts across the past papers currently in the Materials panel.
async function recalcFrequencies(base44, examId) {
  const topics = asList(await base44.entities.Topic.filter({ exam_id: examId }));
  const subtopics = topics.filter((t) => !t.is_heading && !t.frequency_manual);
  if (!subtopics.length) return;
  const counts = asList(await base44.entities.TopicPaperCount.filter({ exam_id: examId }));
  const updates = deriveTopicFrequencyUpdates(subtopics, counts);
  if (updates.length) await base44.entities.Topic.bulkUpdate(updates);
}

const normTitle = (s) => String(s || "").trim().toLowerCase();

async function syncRowsByKey(entity, existingRows, nextRows, getKey) {
  const existingByKey = new Map();
  for (const row of existingRows) {
    const key = getKey(row);
    if (key && !existingByKey.has(key)) existingByKey.set(key, row);
  }
  const retainedIds = new Set();
  const updates = [];
  const creates = [];
  for (const row of nextRows) {
    const existing = existingByKey.get(getKey(row));
    if (existing?.id) {
      retainedIds.add(existing.id);
      updates.push({ id: existing.id, ...row });
    } else {
      creates.push(row);
    }
  }
  if (updates.length) await entity.bulkUpdate(updates);
  if (creates.length) {
    const created = asList(await entity.bulkCreate(creates));
    created.forEach((row) => {
      if (row.id) retainedIds.add(row.id);
    });
  }
  const staleIds = existingRows.filter((row) => row.id && !retainedIds.has(row.id)).map((row) => row.id);
  if (staleIds.length) await entity.deleteMany({ id: { $in: staleIds } });
}

async function findOrCreateHeading(base44, examId, title, cache) {
  const key = normTitle(title);
  if (!key) return null;
  if (cache?.has(key)) return cache.get(key);
  let heading = cache?.values && [...cache.values()].find((h) => normTitle(h.title) === key);
  if (!heading) {
    const existing = asList(await base44.entities.Topic.filter({ exam_id: examId, is_heading: true }));
    heading = existing.find((h) => normTitle(h.title) === key);
  }
  if (!heading) {
    heading = await base44.entities.Topic.create({
      exam_id: examId,
      title: String(title).trim().slice(0, 180),
      is_heading: true,
      familiarity: "unknown",
      verification_method: "none",
      frequency: 0,
      source: "manual",
    });
  }
  cache?.set(key, heading);
  return heading;
}

// Migration: mark existing materials as baseline sources. Does not touch existing topics.
export const markBaseline = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ materialIds: z.array(z.string().min(1)).min(1).max(50) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    for (const id of data.materialIds) {
      await base44.entities.Material.update(id, { is_source: true, source_tier: "baseline" }).catch(() => {});
    }
    return { marked: data.materialIds.length };
  });

// Add a file to the extraction sources section. Baseline extracts topics
// (labelled with the file); additional creates pending suggestions for new topics only.
export const addExtractionSource = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ materialId: z.string().min(1), examId: z.string().min(1), tier: z.enum(["baseline", "additional"]) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const exam = await base44.entities.Exam.get(data.examId);
    const material = await base44.entities.Material.get(data.materialId);
    await base44.entities.Material.update(data.materialId, { is_source: true, source_tier: data.tier, parse_status: "pending" });

    const existing = asList(await base44.entities.Topic.filter({ exam_id: data.examId }));
    const headings = existing.filter((t) => t.is_heading);
    const headingCache = new Map(headings.map((h) => [normTitle(h.title), h]));
    const subByTitle = new Set(existing.filter((t) => !t.is_heading).map((s) => normTitle(s.title)));

    if (data.tier === "baseline") {
      // Multi-stage pipeline (discovery → match → audit → validate). Core/subtopic,
      // high-confidence findings are auto-created; supporting, low-confidence and
      // audit-sourced findings go to the review tray as TopicSuggestions. Existing
      // topics are never overwritten or duplicated; a legacy one-shot call is the
      // fallback if the vision pass yields nothing.
      try {
        const result = await runExtractionPipeline(base44, { exam, material, existingTopics: existing });
        if (result.tooLarge) {
          await base44.entities.Material.update(data.materialId, { parse_status: "failed", parse_note: "File too large for AI extraction (over 35 MB). Split it into smaller PDFs." }).catch(() => {});
          return { tier: "baseline", added: 0, auditPending: 0, matchedCount: 0, error: "too-large" };
        }
        const note = [
          `${result.added} topic${result.added === 1 ? "" : "s"} extracted`,
          result.matchedCount ? `${result.matchedCount} already in your plan` : "",
          result.auditPending ? `${result.auditPending} to review` : "",
          result.scanned ? "scanned doc — OCR applied" : "",
        ].filter(Boolean).join(" · ");
        await base44.entities.Material.update(data.materialId, { topic_count: result.added, parse_status: "parsed", parse_note: note });
        await base44.entities.Exam.update(data.examId, { notes_uri: material.file_uri }).catch(() => {});
        return { tier: "baseline", added: result.added, auditPending: result.auditPending, matchedCount: result.matchedCount };
      } catch (e) {
        const msg = String(e?.message || e).slice(0, 220);
        await base44.entities.Material.update(data.materialId, { parse_status: "failed", parse_note: `Pipeline error: ${msg}` }).catch(() => {});
        return { tier: "baseline", added: 0, auditPending: 0, matchedCount: 0, error: msg };
      }
    }

    // additional: suggest only genuinely new topics
    const existingTitles = existing.filter((t) => !t.is_heading).map((t) => t.title);
    const rejected = asList(await base44.entities.TopicSuggestion.filter({ exam_id: data.examId, status: "rejected" })).map((r) => r.topic_title);
    const pendingAll = asList(await base44.entities.TopicSuggestion.filter({ exam_id: data.examId, status: "pending" }));
    const pendingSet = new Set(pendingAll.map((p) => normTitle(p.topic_title)));
    const prompt = `You help a university student find topics in their notes that are NOT yet in their study plan.\nCourse: ${examLabel(exam)}.\nSource file: ${material.file_name}.\nThe student already has these topics (do NOT suggest anything covered by them, even if worded differently — compare by meaning, so "MI management" is covered by "Myocardial infarction treatment"):\n${existingTitles.map((t) => `- ${t}`).join("\n") || "(none yet)"}\nThe student already rejected these (never suggest them again):\n${rejected.map((t) => `- ${t}`).join("\n") || "(none)"}\nRead the attached file and list ONLY topics that are genuinely new and not covered above.\nFor each: "title" (short, max 9 words), "heading" (an existing grand heading name if it fits, otherwise a new heading name), "reason" (one line why it's new and worth adding), "section" (the file or section it came from).\nIf nothing is new, return an empty candidates array.`;
    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt,
      file_urls: [material.file_uri],
      response_json_schema: SUGGEST_SCHEMA,
    });
    let candidates = Array.isArray(result?.candidates) ? result.candidates : [];
    const existingSet = new Set(existingTitles.map(normTitle));
    const rejectedSet = new Set(rejected.map(normTitle));
    // Second pass: drop candidates already covered by meaning, so "MI management"
    // does not slip in when "Myocardial infarction treatment" already exists.
    if (candidates.length && existingTitles.length) {
      const dedup = await base44.asServiceRole.integrations.Core.InvokeLLM({
        prompt: `A student already has these topics:\n${existingTitles.map((t) => `- ${t}`).join("\n")}\n\nHere are candidate new topics:\n${candidates.map((c, i) => `${i + 1}. ${c.title}`).join("\n")}\n\nReturn the NUMBERS of candidates that are already covered by an existing topic by meaning (so "MI management" is covered by "Myocardial infarction treatment"). Return { "covered": [numbers] }. An empty array if none are covered.`,
        response_json_schema: {
          type: "object",
          properties: { covered: { type: "array", items: { type: "number" } } },
          required: ["covered"],
        },
      });
      const covered = new Set(Array.isArray(dedup?.covered) ? dedup.covered : []);
      candidates = candidates.filter((_, i) => !covered.has(i + 1));
    }
    let created = 0;
    for (const c of candidates) {
      const title = String(c?.title || "").trim();
      if (!title) continue;
      const n = normTitle(title);
      if (existingSet.has(n) || rejectedSet.has(n) || pendingSet.has(n)) continue;
      await base44.entities.TopicSuggestion.create({
        exam_id: data.examId,
        material_id: data.materialId,
        topic_title: title.slice(0, 180),
        suggested_heading: String(c.heading || "New topics").trim().slice(0, 180),
        heading_id: headingCache.get(normTitle(String(c.heading || "")))?.id || null,
        reason: String(c.reason || "").slice(0, 300),
        source_section: `${material.file_name}${c.section ? ` · ${String(c.section).slice(0, 80)}` : ""}`,
        status: "pending",
      });
      pendingSet.add(n);
      created += 1;
    }
    await base44.entities.Material.update(data.materialId, {
      parse_status: "parsed",
      parse_note: created ? `${created} new topic${created === 1 ? "" : "s"} suggested` : "No new topics found",
    });
    return { tier: "additional", suggested: created };
  });

export const reviewSuggestion = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      suggestionId: z.string().min(1),
      action: z.enum(["add", "reject"]),
      title: z.string().max(180).optional(),
      headingId: z.string().optional(),
      headingTitle: z.string().max(180).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const sug = await base44.entities.TopicSuggestion.get(data.suggestionId);
    if (data.action === "reject") {
      await base44.entities.TopicSuggestion.update(data.suggestionId, { status: "rejected" });
      return { rejected: true };
    }
    let headingId = data.headingId;
    if (!headingId) {
      const name = data.headingTitle?.trim() || sug.suggested_heading || "New topics";
      headingId = (await findOrCreateHeading(base44, sug.exam_id, name))?.id;
    }
    const material = await base44.entities.Material.get(sug.material_id).catch(() => null);
    const topic = await base44.entities.Topic.create({
      exam_id: sug.exam_id,
      parent_id: headingId || null,
      title: (data.title?.trim() || sug.topic_title).slice(0, 180),
      familiarity: "unknown",
      verification_method: "none",
      frequency: 0,
      source: "notes",
      source_material_id: sug.material_id,
      source_file_name: material?.file_name || sug.source_section,
    });
    // Past-paper cluster suggestions link back to their source questions; adding
    // the topic clears those questions from the Unmatched tray.
    if (Array.isArray(sug.question_ids) && sug.question_ids.length) {
      await base44.entities.UnmatchedQuestion.updateMany(
        { id: { $in: sug.question_ids } },
        { $set: { status: "created", created_topic_id: topic.id } }
      );
    }
    await base44.entities.TopicSuggestion.update(data.suggestionId, { status: "added" });
    return { added: true, topic };
  });

export const reviewAllSuggestions = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ examId: z.string().min(1), materialId: z.string().min(1).optional(), action: z.enum(["add", "reject"]) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const query = { exam_id: data.examId, status: "pending" };
    if (data.materialId) query.material_id = data.materialId;
    const pending = asList(await base44.entities.TopicSuggestion.filter(query));
    if (!pending.length) return { count: 0 };
    if (data.action === "reject") {
      await base44.entities.TopicSuggestion.updateMany(
        { id: { $in: pending.map((p) => p.id) } },
        { $set: { status: "rejected" } }
      );
      return { count: pending.length };
    }
    let count = 0;
    const uqUpdates = [];
    for (const sug of pending) {
      let headingId = sug.heading_id;
      if (!headingId) headingId = (await findOrCreateHeading(base44, sug.exam_id, sug.suggested_heading || "New topics"))?.id;
      const material = await base44.entities.Material.get(sug.material_id).catch(() => null);
      const topic = await base44.entities.Topic.create({
        exam_id: sug.exam_id,
        parent_id: headingId || null,
        title: sug.topic_title.slice(0, 180),
        familiarity: "unknown",
        verification_method: "none",
        frequency: 0,
        source: "notes",
        source_material_id: sug.material_id,
        source_file_name: material?.file_name || sug.source_section,
      });
      if (Array.isArray(sug.question_ids)) {
        for (const qid of sug.question_ids) uqUpdates.push({ id: qid, status: "created", created_topic_id: topic.id });
      }
      await base44.entities.TopicSuggestion.update(sug.id, { status: "added" });
      count += 1;
    }
    if (uqUpdates.length) await base44.entities.UnmatchedQuestion.bulkUpdate(uqUpdates);
    return { count };
  });

// Past papers create auditable question/topic matches and list unmatched
// questions. Only accepted matches contribute to frequency; papers never create topics.
export const analysePastPaper = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ materialId: z.string().min(1).max(200), examId: z.string().min(1).max(200) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const exam = await base44.entities.Exam.get(data.examId);
    const material = await base44.entities.Material.get(data.materialId);
    if (material.exam_id !== data.examId || material.kind !== "past_paper" || !material.file_uri) {
      throw new Error("The selected material is not a past paper for this exam.");
    }
    if (Number(material.size) > 35 * 1024 * 1024) {
      throw new Error("Past papers over 35 MB must be split before they can be analysed.");
    }
    const topics = asList(await base44.entities.Topic.filter({ exam_id: data.examId }));
    const subtopics = topics.filter((t) => !t.is_heading);
    const list = subtopics.map((s) => ({ id: s.id, title: s.title, summary: s.summary || "", key_terms: s.key_terms || [] }));
    const prompt = `You analyse a past exam paper for a university student. Do NOT create new topics. Return one entry for each independently assessable question or subpart; do not count a parent question again when its independently assessable subparts are listed. For each question/subpart, return its printed reference (including the section when numbering resets and the subpart, e.g. Q2(b)(ii)), 1-based PDF page number, exact question wording, and a short evidence explanation. Match it to every existing leaf topic it genuinely tests, allowing multiple topic matches only when each has direct supporting evidence. Return one match entry per question-reference/topic pair with a confidence from 0 to 1. Put each question/subpart with no genuine topic match in "unmatched". Do not infer a match from a passing mention, and do not include answers or mark-scheme content.\nCourse: ${examLabel(exam)}.\nExisting leaf topics:\n${list.map((s) => `- [${s.id}] ${s.title}${s.summary ? ` — ${s.summary}` : ""}${s.key_terms.length ? ` (key terms: ${s.key_terms.join(", ")})` : ""}`).join("\n") || "(none)"}`;
    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt,
      file_urls: [material.file_uri],
      response_json_schema: PAST_PAPER_SCHEMA,
    });

    const validTopicIds = new Set(subtopics.map((topic) => topic.id));
    const existingMatches = asList(await base44.entities.PastPaperMatch.filter({ material_id: data.materialId }));
    const existingUnmatched = asList(await base44.entities.UnmatchedQuestion.filter({ material_id: data.materialId }));
    const rawMatches = Array.isArray(result?.matches) ? result.matches : [];
    const matches = prepareQuestionTopicMatches(rawMatches, {
      examId: data.examId,
      materialId: data.materialId,
      validTopicIds,
      existingMatches,
    });
    const matchedQuestionKeys = [...new Set(matches.map((match) => match.question_key))];
    const invalidTopicQuestions = rawMatches
      .filter((match) => !validTopicIds.has(String(match?.topic_id || "")))
      .map((match) => ({
        question_ref: match?.question_ref,
        page_number: match?.page_number,
        question_text: match?.question_text,
        evidence: match?.evidence,
      }));
    const unmatched = prepareUnmatchedQuestions(result?.unmatched, {
      examId: data.examId,
      materialId: data.materialId,
      existingQuestions: existingUnmatched,
      matchedQuestionKeys,
    });
    const invalidUnmatched = prepareUnmatchedQuestions(invalidTopicQuestions, {
      examId: data.examId,
      materialId: data.materialId,
      existingQuestions: existingUnmatched,
      matchedQuestionKeys,
    });
    const unmatchedByKey = new Map([...unmatched, ...invalidUnmatched].map((question) => [question.question_key, question]));
    const reconciledUnmatched = [...unmatchedByKey.values()];

    await syncRowsByKey(
      base44.entities.PastPaperMatch,
      existingMatches,
      matches,
      (match) => `${match.question_key}\u0000${match.topic_id}`
    );
    const counts = buildPaperCountRows(matches, { examId: data.examId, materialId: data.materialId });
    const existingCounts = asList(await base44.entities.TopicPaperCount.filter({ material_id: data.materialId }));
    await syncRowsByKey(base44.entities.TopicPaperCount, existingCounts, counts, (count) => count.topic_id);
    await syncRowsByKey(
      base44.entities.UnmatchedQuestion,
      existingUnmatched,
      reconciledUnmatched,
      (question) => question.question_key
    );
    await recalcFrequencies(base44, data.examId);
    await base44.entities.Exam.update(data.examId, { past_paper_uri: material.file_uri }).catch(() => {});
    await base44.entities.Material.update(data.materialId, {
      parse_status: "parsed",
      parse_note: `${matches.filter((match) => match.review_status === "auto_accepted" || match.review_status === "accepted").length} accepted, ${matches.filter((match) => match.review_status === "pending").length} to review, ${reconciledUnmatched.length} unmatched`,
    });
    return {
      matched: matches.filter((match) => match.review_status === "auto_accepted" || match.review_status === "accepted").length,
      review: matches.filter((match) => match.review_status === "pending").length,
      unmatched: reconciledUnmatched.length,
    };
  });

export const reviewPastPaperMatch = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ matchId: z.string().min(1), action: z.enum(["accept", "reject"]) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const match = await base44.entities.PastPaperMatch.get(data.matchId);
    if (match.review_status !== "pending") throw new Error("This match is no longer awaiting review.");

    await base44.entities.PastPaperMatch.update(data.matchId, {
      review_status: data.action === "accept" ? "accepted" : "rejected",
    });
    const matches = asList(await base44.entities.PastPaperMatch.filter({ material_id: match.material_id }));
    const reviewedMatches = matches.map((item) =>
      item.id === match.id
        ? { ...item, review_status: data.action === "accept" ? "accepted" : "rejected" }
        : item
    );
    const counts = buildPaperCountRows(reviewedMatches, { examId: match.exam_id, materialId: match.material_id });
    const existingCounts = asList(await base44.entities.TopicPaperCount.filter({ material_id: match.material_id }));
    await syncRowsByKey(base44.entities.TopicPaperCount, existingCounts, counts, (count) => count.topic_id);
    await recalcFrequencies(base44, match.exam_id);
    const unmatched = asList(await base44.entities.UnmatchedQuestion.filter({ material_id: match.material_id }));
    const acceptedCount = reviewedMatches.filter((item) => item.review_status === "auto_accepted" || item.review_status === "accepted").length;
    const pendingCount = reviewedMatches.filter((item) => item.review_status === "pending").length;
    await base44.entities.Material.update(match.material_id, {
      parse_note: `${acceptedCount} accepted, ${pendingCount} to review, ${unmatched.length} unmatched`,
    });
    return { review_status: data.action === "accept" ? "accepted" : "rejected" };
  });

export const assignUnmatchedQuestionToTopic = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ unmatchedId: z.string().min(1), topicId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const question = await base44.entities.UnmatchedQuestion.get(data.unmatchedId);
    if (question.status !== "pending") throw new Error("This question is no longer awaiting categorization.");
    const [material, topic] = await Promise.all([
      base44.entities.Material.get(question.material_id),
      base44.entities.Topic.get(data.topicId),
    ]);
    if (material.exam_id !== question.exam_id || material.kind !== "past_paper") {
      throw new Error("This question does not belong to a past paper in the selected exam.");
    }

    const match = createManualTopicMatch(question, topic);
    const existingMatches = asList(await base44.entities.PastPaperMatch.filter({ material_id: question.material_id }));
    const matchingRecord = existingMatches.find(
      (row) => row.question_key === match.question_key && row.topic_id === topic.id
    );
    if (matchingRecord) {
      await base44.entities.PastPaperMatch.update(matchingRecord.id, match);
    } else {
      await base44.entities.PastPaperMatch.create(match);
    }

    const matches = existingMatches
      .filter((row) => !(row.question_key === match.question_key && row.topic_id === topic.id))
      .concat({ ...match, id: matchingRecord?.id });
    const counts = buildPaperCountRows(matches, { examId: question.exam_id, materialId: question.material_id });
    const existingCounts = asList(await base44.entities.TopicPaperCount.filter({ material_id: question.material_id }));
    await syncRowsByKey(base44.entities.TopicPaperCount, existingCounts, counts, (count) => count.topic_id);
    await recalcFrequencies(base44, question.exam_id);
    await base44.entities.UnmatchedQuestion.delete(question.id);

    const remainingUnmatched = asList(await base44.entities.UnmatchedQuestion.filter({ material_id: question.material_id }));
    const acceptedCount = matches.filter((row) => row.review_status === "auto_accepted" || row.review_status === "accepted").length;
    const pendingCount = matches.filter((row) => row.review_status === "pending").length;
    await base44.entities.Material.update(question.material_id, {
      parse_note: `${acceptedCount} accepted, ${pendingCount} to review, ${remainingUnmatched.length} unmatched`,
    });
    return { topic_id: topic.id };
  });

export const mergeTopicHeadings = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ sourceId: z.string().min(1), targetId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const [source, target] = await Promise.all([
      base44.entities.Topic.get(data.sourceId),
      base44.entities.Topic.get(data.targetId),
    ]);
    if (source.exam_id !== target.exam_id) throw new Error("Headings must belong to the same exam.");
    const topics = asList(await base44.entities.Topic.filter({ exam_id: source.exam_id }));
    const plan = buildHeadingMergePlan(topics, data.sourceId, data.targetId);
    try {
      if (plan.updates.length) await base44.entities.Topic.bulkUpdate(plan.updates);
      await base44.entities.Topic.delete(plan.source.id);
    } catch (error) {
      if (plan.updates.length) {
        try {
          await base44.entities.Topic.bulkUpdate(plan.children.map((topic) => ({ id: topic.id, parent_id: plan.source.id })));
        } catch (rollbackError) {
          throw new Error("Heading merge failed and its subtopics could not be restored. Refresh before retrying.", {
            cause: rollbackError,
          });
        }
      }
      throw error;
    }
    return { moved: plan.children.length };
  });

export const createTopicFromUnmatched = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ unmatchedId: z.string().min(1), headingId: z.string().optional(), headingTitle: z.string().max(180).optional() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const u = await base44.entities.UnmatchedQuestion.get(data.unmatchedId);
    let headingId = data.headingId;
    if (!headingId) headingId = (await findOrCreateHeading(base44, u.exam_id, data.headingTitle?.trim() || "Unmatched"))?.id;
    const material = await base44.entities.Material.get(u.material_id).catch(() => null);
    const topic = await base44.entities.Topic.create({
      exam_id: u.exam_id,
      parent_id: headingId || null,
      title: u.question_text.slice(0, 180),
      familiarity: "unknown",
      verification_method: "none",
      frequency: 0,
      source: "past_paper",
      source_material_id: u.material_id,
      source_file_name: material?.file_name || "",
    });
    await base44.entities.UnmatchedQuestion.update(data.unmatchedId, { status: "created", created_topic_id: topic.id });
    return { topic };
  });

// Cluster pending unmatched past-paper questions into examinable themes and
// propose new topics for clusters of 3+ that are not already covered by an
// existing topic. Reuses the TopicSuggestion review tray (source_stage
// "past_paper"); each suggestion carries question_ids so adding it marks those
// questions created and clears them from the Unmatched tray. Re-running the
// pass skips questions already referenced by a pending suggestion, so it never
// creates duplicate suggestions.
export const clusterUnmatched = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ examId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const exam = await base44.entities.Exam.get(data.examId);
    const pending = asList(await base44.entities.UnmatchedQuestion.filter({ exam_id: data.examId, status: "pending" }));
    if (pending.length < 3) return { suggested: 0, questionsGrouped: 0, pending: pending.length };

    const existingSugs = asList(await base44.entities.TopicSuggestion.filter({ exam_id: data.examId, status: "pending" }));
    const alreadyClustered = new Set();
    for (const s of existingSugs) {
      if (Array.isArray(s.question_ids)) for (const qid of s.question_ids) alreadyClustered.add(qid);
    }
    const questions = pending.filter((q) => !alreadyClustered.has(q.id));
    if (questions.length < 3) return { suggested: 0, questionsGrouped: 0, pending: pending.length };

    const existingTopics = asList(await base44.entities.Topic.filter({ exam_id: data.examId }));
    const existingTitles = existingTopics.filter((t) => !t.is_heading).map((t) => t.title);
    const headings = existingTopics.filter((t) => t.is_heading);
    const headingCache = new Map(headings.map((h) => [normTitle(h.title), h]));

    const prompt = `You group past exam questions into examinable topic themes for a university student.\nCourse: ${examLabel(exam)}.\nThe student already has these topics (do NOT propose a group covered by one of them, even if worded differently — compare by meaning):\n${existingTitles.map((t) => `- ${t}`).join("\n") || "(none)"}\n\nHere are past-paper questions that matched no existing topic:\n${questions.map((q, i) => `${i + 1}. ${q.question_text}`).join("\n")}\n\nGroup questions that test the SAME examinable theme. For each group return:\n- "title": a short topic title (max 9 words) a student would recognise.\n- "heading": an existing grand heading name if it fits, otherwise a new heading name.\n- "reason": one line why this is a distinct, examinable topic worth adding.\n- "question_numbers": the 1-indexed numbers of the questions in the group.\nOnly return groups with 3 or more questions. A question belongs to at most one group. If no group reaches 3, return an empty clusters array.`;
    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt,
      response_json_schema: {
        type: "object",
        properties: {
          clusters: {
            type: "array",
            items: {
              type: "object",
              properties: {
                title: { type: "string" },
                heading: { type: "string" },
                reason: { type: "string" },
                question_numbers: { type: "array", items: { type: "number" } },
              },
              required: ["title", "heading", "question_numbers"],
            },
          },
        },
        required: ["clusters"],
      },
    });
    let clusters = (Array.isArray(result?.clusters) ? result.clusters : [])
      .map((c) => {
        const ids = (Array.isArray(c.question_numbers) ? c.question_numbers : [])
          .map((n) => questions[Number(n) - 1]?.id)
          .filter(Boolean);
        return { ...c, ids };
      })
      .filter((c) => c.ids.length >= 3);
    if (!clusters.length) return { suggested: 0, questionsGrouped: 0, pending: pending.length };

    // Dedup by meaning so a cluster isn't proposed when an equivalent topic
    // already exists under a different name.
    if (clusters.length && existingTitles.length) {
      const dedup = await base44.asServiceRole.integrations.Core.InvokeLLM({
        prompt: `A student already has these topics:\n${existingTitles.map((t) => `- ${t}`).join("\n")}\n\nHere are candidate new topics:\n${clusters.map((c, i) => `${i + 1}. ${c.title}`).join("\n")}\n\nReturn the NUMBERS of candidates already covered by an existing topic BY MEANING (so "MI management" is covered by "Ischaemic heart disease"). Return { "covered": [numbers] }. An empty array if none are covered.`,
        response_json_schema: { type: "object", properties: { covered: { type: "array", items: { type: "number" } } }, required: ["covered"] },
      });
      const covered = new Set(Array.isArray(dedup?.covered) ? dedup.covered : []);
      clusters = clusters.filter((_, i) => !covered.has(i + 1));
    }
    if (!clusters.length) return { suggested: 0, questionsGrouped: 0, pending: pending.length };

    let suggested = 0;
    let questionsGrouped = 0;
    for (const c of clusters) {
      const title = String(c.title || "").trim().slice(0, 180);
      if (!title) continue;
      const heading = String(c.heading || "New topics").trim().slice(0, 180);
      await base44.entities.TopicSuggestion.create({
        exam_id: data.examId,
        material_id: questions[0]?.material_id || "",
        topic_title: title,
        suggested_heading: heading,
        heading_id: headingCache.get(normTitle(heading))?.id || null,
        reason: String(c.reason || "").slice(0, 300),
        source_section: "Past-paper cluster",
        classification: "core",
        confidence: Math.min(1, c.ids.length / 5),
        medical_system: "",
        source_stage: "past_paper",
        question_ids: c.ids,
        question_count: c.ids.length,
        evidence: `${c.ids.length} past-paper question${c.ids.length === 1 ? "" : "s"} group under this theme`,
        status: "pending",
      });
      suggested += 1;
      questionsGrouped += c.ids.length;
    }
    return { suggested, questionsGrouped, pending: pending.length };
  });

// Removing a source file either keeps its topics (marked "source removed") or,
// when the user chooses to delete them, removes the topics extracted from that
// file along with their scheduled sessions and paper-count rows so no orphans
// remain. Headings are never affected (they are not tagged with a source file).
export const removeSourceFile = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ materialId: z.string().min(1), keepTopics: z.boolean().optional() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const material = await base44.entities.Material.get(data.materialId).catch(() => null);
    let deletedTopics = 0;
    if (data.keepTopics === false) {
      const topics = asList(await base44.entities.Topic.filter({ source_material_id: data.materialId }));
      const topicIds = topics.map((t) => t.id);
      if (topicIds.length) {
        await base44.entities.ScheduledItem.deleteMany({ topic_id: { $in: topicIds } });
        await base44.entities.TopicPaperCount.deleteMany({ topic_id: { $in: topicIds } });
        await base44.entities.PastPaperMatch.deleteMany({ topic_id: { $in: topicIds } });
        await base44.entities.Topic.deleteMany({ id: { $in: topicIds } });
        deletedTopics = topicIds.length;
      }
    } else {
      await base44.entities.Topic.updateMany(
        { source_material_id: data.materialId },
        { $set: { source_removed: true, source_material_id: "" } }
      );
    }
    await base44.entities.Material.delete(data.materialId);
    if (material?.exam_id) await recalcFrequencies(base44, material.exam_id);
    return { ok: true, deletedTopics };
  });

export const generateRecallQuiz = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ topicId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const topic = await base44.entities.Topic.get(data.topicId);
    const exam = await base44.entities.Exam.get(topic.exam_id);
    const { reliableSources, notes } = await groundingFiles(base44, topic.exam_id, topic);
    const reliableUris = reliableSources.filter((s) => s.file_uri).map((s) => s.file_uri);
    const reliableNames = reliableSources.map((s) => s.title).join(", ") || "(none)";
    const noteUris = notes.slice(0, 3).map((m) => m.file_uri);
    const noteNames = notes.map((m) => m.file_name).join(", ") || "(none)";
    // Past papers contribute ONLY question text (never answers/mark schemes).
    const paperQuestions = await extractPastPaperQuestions(base44, topic.exam_id, topic);
    const paperQList = paperQuestions.length ? paperQuestions.map((q, i) => `${i + 1}. ${q}`).join("\n") : "(none available for this topic)";

    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: `${topicContext(topic, exam)}\n\nGrounding priority for ANSWERS (use in this order):\n1. Active reliable sources (attached): ${reliableNames}\n2. Your uploaded notes (attached): ${noteNames}\n3. General knowledge — only as a last resort, and you MUST tag that question "source": "unverified".\nNEVER use any answer, mark scheme, or model solution from a past-paper file. Past papers are only a source of question wording.\n\nPast-paper questions already known to test this topic (use these as question wording where they fit, rephrased to short-answer form):\n${paperQList}\n\nWrite exactly 40 short-answer recall questions for THIS topic.\nRules:\n- Where a past-paper question above fits, base the question wording on it (set "original_question" to that wording). Otherwise write a new question.\n- "answer": the model answer, max 20 words, taken from the attached reliable sources first, then the notes. If neither covers it, use general knowledge and set "source": "unverified".\n- "source": "reliable" if the answer comes from a reliable source (also set "source_title" to that source's title), "notes" if from your notes (set "source_file" to the notes file name), "unverified" if from general knowledge.\n- Each question tests one fact and is answerable in under 25 words. Number them 1 to 40 in "id". Spread difficulty; no duplicate questions.\n- If you notice a sub-area where guidance is commonly locality- or professor-specific (e.g. a management protocol, dosing regimen, diagnostic cutoff) AND it is not covered by the attached reliable sources or notes, return one "guidance_gap" object: { "suggested_source_title", "suggested_source_type" (guideline/professor/textbook/notes/other), "suggested_source_url" (optional), "rationale" }. Otherwise omit it.`,
      file_urls: [...reliableUris, ...noteUris],
      response_json_schema: {
        type: "object",
        properties: {
          questions: {
            type: "array",
            items: {
              type: "object",
              properties: {
                id: { type: "number" },
                question: { type: "string" },
                answer: { type: "string" },
                source: { type: "string", enum: ["reliable", "notes", "unverified"] },
                source_title: { type: "string" },
                source_file: { type: "string" },
                original_question: { type: "string" },
              },
              required: ["id", "question", "answer", "source"],
            },
          },
          guidance_gap: {
            type: "object",
            properties: {
              suggested_source_title: { type: "string" },
              suggested_source_type: { type: "string" },
              suggested_source_url: { type: "string" },
              rationale: { type: "string" },
            },
          },
        },
        required: ["questions"],
      },
    });

    const questions = (Array.isArray(result?.questions) ? result.questions : [])
      .slice(0, 40)
      .map((item, index) => ({
        id: index + 1,
        question: String(item.question || "").slice(0, 500),
        answer: String(item.answer || "").slice(0, 400),
        source: ["reliable", "notes", "unverified"].includes(item.source) ? item.source : "unverified",
        source_title: String(item.source_title || "").slice(0, 200),
        source_file: String(item.source_file || "").slice(0, 200),
        original_question: String(item.original_question || "").slice(0, 500),
      }));
    if (result?.guidance_gap) {
      await maybeCreateSourceSuggestion(base44, topic.exam_id, topic, result.guidance_gap).catch(() => {});
    }
    return { questions, topicTitle: topic.title, grounding: { reliableSources: reliableSources.length, notes: notes.length, paperQuestions: paperQuestions.length } };
  });

export const gradeRecallQuiz = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      topicId: z.string().min(1),
      questions: z.array(z.object({ id: z.number(), question: z.string(), answer: z.string() })).min(1).max(40),
      answers: z.array(z.string().max(2000)).min(1).max(40),
    })
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const topic = await base44.entities.Topic.get(data.topicId);
    const exam = await base44.entities.Exam.get(topic.exam_id);

    const pairs = data.questions.map((question, index) => ({
      id: question.id,
      question: question.question,
      model_answer: question.answer,
      student_answer: data.answers[index] || "",
    }));

    const { reliableSources, notes } = await groundingFiles(base44, topic.exam_id, topic);
    const reliableUris = reliableSources.filter((s) => s.file_uri).map((s) => s.file_uri);
    const noteUris = notes.slice(0, 3).map((m) => m.file_uri);

    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: `${topicContext(topic, exam)}\n\nGrade the student's short answers. Ground truth priority: (1) the attached reliable sources, then (2) the attached notes. Mark an answer correct only if it contains the required fact or an unambiguous equivalent supported by those sources; ignore spelling slips and extra detail. An empty answer is incorrect. NEVER consult any past-paper answer or mark scheme — past papers are not ground truth. Where the sources disagree with the model answer, prefer the sources.\n\n${JSON.stringify(pairs)}`,
      file_urls: [...reliableUris, ...noteUris],
      response_json_schema: {
        type: "object",
        properties: {
          results: {
            type: "array",
            items: {
              type: "object",
              properties: {
                id: { type: "number" },
                correct: { type: "boolean" },
                note: { type: "string" },
              },
              required: ["id", "correct"],
            },
          },
        },
        required: ["results"],
      },
    });

    const results = Array.isArray(result?.results) ? result.results : [];
    const score = results.filter((item) => item.correct).length;
    const total = data.questions.length;
    const passed = total > 0 && score / total >= 0.7;

    const attempt = await base44.entities.QuizAttempt.create({
      exam_id: topic.exam_id,
      topic_id: topic.id,
      topic_title: topic.title,
      questions: data.questions,
      answers: data.answers,
      score,
      total,
      passed,
    });

    const ratio = total > 0 ? score / total : 0;
    const rating = ratio >= 0.9 ? 4 : ratio >= 0.7 ? 3 : ratio >= 0.5 ? 2 : 1;
    const nextLevel = passed ? (topic.familiarity === "teach" ? "teach" : "recall") : dropLevel(topic.familiarity);
    const recheck = applyRecheck(topic, rating);
    await base44.entities.Topic.update(topic.id, {
      ...recheck,
      familiarity: nextLevel,
      verification_method: "recall",
      recall_score: Math.max(Number(topic.recall_score) || 0, score),
    });
    await base44.entities.VerificationEvent.create({
      exam_id: topic.exam_id,
      topic_id: topic.id,
      method: "quiz",
      rating,
      familiarity_before: topic.familiarity || "never",
      familiarity_after: nextLevel,
      score,
      passed,
      ref_id: attempt.id,
    });

    return { score, total, passed, results };
  });

export const teachTurn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      topicId: z.string().min(1),
      messages: z
        .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) }))
        .max(30),
    })
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const topic = await base44.entities.Topic.get(data.topicId);
    const exam = await base44.entities.Exam.get(topic.exam_id);

    const transcript = data.messages
      .map((message) => `${message.role === "user" ? "Student" : "You"}: ${message.content}`)
      .join("\n");

    const { reliableSources, notes } = await groundingFiles(base44, topic.exam_id, topic);
    const file_urls = [...reliableSources.filter((s) => s.file_uri).map((s) => s.file_uri), ...notes.slice(0, 3).map((m) => m.file_uri)];
    const paperQuestions = await extractPastPaperQuestions(base44, topic.exam_id, topic);
    const pqLine = paperQuestions.length ? paperQuestions.map((q) => `- ${q}`).join("\n") : "(none)";

    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: `You are a first-year university student who has NOT studied this topic. The student is teaching it to you so you can check their understanding.\n\n${topicContext(topic, exam)}\n\nYou have the topic's reliable sources and uploaded notes (attached), and these real past-paper questions for the topic (text only — no answers):\n${pqLine}\nUse the past-paper questions to ask the student the kind of question a real exam would ask, and to notice when their explanation would not let a peer answer those questions. Do NOT look up or reveal any mark-scheme answer.\n\nRules:\n- Stay in character as a curious, slightly confused learner.\n- Reply in 1-2 short sentences and end with exactly one specific question about the content just explained.\n- Never lecture, never correct them with facts they have not mentioned, never give the answer away.\n- If they have not explained anything yet, ask them to explain the topic from the start.\n\nConversation so far:\n${transcript || "(nothing yet)"}\n\nYour reply:`,
      file_urls,
    });

    return { reply: String(result || "").trim() };
  });

export const evaluateTeach = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      topicId: z.string().min(1),
      messages: z
        .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) }))
        .min(2)
        .max(30),
    })
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const topic = await base44.entities.Topic.get(data.topicId);
    const exam = await base44.entities.Exam.get(topic.exam_id);

    const transcript = data.messages
      .map((message) => `${message.role === "user" ? "Student" : "Learner"}: ${message.content}`)
      .join("\n");

    const { reliableSources, notes } = await groundingFiles(base44, topic.exam_id, topic);
    const file_urls = [...reliableSources.filter((s) => s.file_uri).map((s) => s.file_uri), ...notes.slice(0, 3).map((m) => m.file_uri)];
    const paperQuestions = await extractPastPaperQuestions(base44, topic.exam_id, topic);
    const pqLine = paperQuestions.length ? paperQuestions.map((q) => `- ${q}`).join("\n") : "(none)";

    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: `Judge whether a university student can teach this topic well enough to be considered "familiar enough to teach".\n\n${topicContext(topic, exam)}\n\nGround truth priority for your judgement: (1) the attached reliable sources, then (2) the attached notes. NEVER treat any past-paper answer or mark scheme as ground truth. These are the topic's real past-paper questions (text only, no answers) — judge whether the student's explanation would let a peer answer them:\n${pqLine}\n\nTranscript of the student explaining it to a learner:\n${transcript}\n\nPass only if the explanation is accurate, covers the core mechanisms and terminology, and would let a peer answer an exam question on it. Be strict but fair.\n"score" is 0-100. "strengths" and "gaps" are 1-3 short bullets each. "verdict" is 1-2 sentences addressed to the student, and must state whether your judgement relied on a reliable source, the notes, or was unverified (not grounded in the user's sources).`,
      file_urls,
      response_json_schema: {
        type: "object",
        properties: {
          passed: { type: "boolean" },
          score: { type: "number" },
          strengths: { type: "array", items: { type: "string" } },
          gaps: { type: "array", items: { type: "string" } },
          verdict: { type: "string" },
        },
        required: ["passed", "score", "verdict"],
      },
    });

    const passed = Boolean(result?.passed);
    const score = Math.max(0, Math.min(100, Math.round(Number(result?.score) || 0)));

    const session = await base44.entities.TeachSession.create({
      exam_id: topic.exam_id,
      topic_id: topic.id,
      topic_title: topic.title,
      messages: data.messages,
      passed,
      score,
      verdict: String(result?.verdict || "").slice(0, 800),
    });

    const rating = passed ? (score >= 85 ? 4 : 3) : 1;
    const nextLevel = passed ? "teach" : dropLevel(topic.familiarity);
    const recheck = applyRecheck(topic, rating);
    await base44.entities.Topic.update(topic.id, { ...recheck, familiarity: nextLevel, verification_method: "teach" });
    await base44.entities.VerificationEvent.create({
      exam_id: topic.exam_id,
      topic_id: topic.id,
      method: "teach",
      rating,
      familiarity_before: topic.familiarity || "never",
      familiarity_after: nextLevel,
      score,
      passed,
      ref_id: session.id,
    });

    return {
      passed,
      score,
      verdict: String(result?.verdict || ""),
      strengths: Array.isArray(result?.strengths) ? result.strengths.slice(0, 3) : [],
      gaps: Array.isArray(result?.gaps) ? result.gaps.slice(0, 3) : [],
    };
  });

// Self-rate: the user sets familiarity + their own FSRS confidence (again/hard/
// good/easy) directly. The chosen rating is passed straight into applyRecheck()
// with no adjustment — the user's stated confidence is taken at face value.
// "never" always maps to rating 1; "skimmed" keeps the recency-based rating 2
// (and the last-revised date). The FSRS formulas are unchanged; only the rating
// source differs. Logs a VerificationEvent (method "self") for audit; that record
// never feeds back into stability/difficulty.
export const selfRateTopic = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      topicId: z.string().min(1),
      level: z.enum(["never", "skimmed", "recall", "teach", "unknown"]),
      rating: z.number().int().min(1).max(4).optional(),
      lastRevisedDate: z.string().max(10).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const topic = await base44.entities.Topic.get(data.topicId);
    const before = topic.familiarity || "unknown";
    if (data.level === "unknown") {
      // Clear the assessment: no familiarity rating, no re-verification scheduled.
      await base44.entities.Topic.update(topic.id, {
        familiarity: "unknown",
        verification_method: "none",
        recheck_at: null,
        verified_at: null,
      });
      return { ok: true, familiarity: "unknown", recheck_at: null };
    }
    let rating;
    let nextLevel;
    let method;
    let recheck;
    if (data.level === "never") {
      rating = 1;
      nextLevel = "never";
      method = "self";
      recheck = applyRecheck(topic, rating);
    } else if (data.level === "skimmed") {
      // Skim uses its own recheck so elapsed recency always shapes the schedule,
      // even on a first skim. The nominal recency rating is still logged below.
      const days = data.lastRevisedDate ? daysSince(data.lastRevisedDate) : null;
      rating = recencyTier(days).rating;
      nextLevel = "skimmed";
      method = "skim";
      recheck = applySkimRecheck(topic, data.lastRevisedDate);
    } else {
      if (!data.rating) throw new Error("Confidence rating is required for recall/teach.");
      rating = Number(data.rating);
      nextLevel = data.level;
      method = "self";
      recheck = applyRecheck(topic, rating);
    }
    const patch = { familiarity: nextLevel, verification_method: method };
    if (data.level === "skimmed" && data.lastRevisedDate) patch.last_revised_date = data.lastRevisedDate;
    await base44.entities.Topic.update(topic.id, { ...patch, ...recheck });
    await base44.entities.VerificationEvent.create({
      exam_id: topic.exam_id,
      topic_id: topic.id,
      method: "self",
      rating,
      familiarity_before: before,
      familiarity_after: nextLevel,
      note: data.level === "skimmed" ? "recency" : `${data.level}:${rating}`,
    });
    return { ok: true, rating, recheck_at: recheck.recheck_at, familiarity: nextLevel, stability: recheck.stability, difficulty: recheck.difficulty };
  });

export const importSchedule = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ fileUri: z.string().min(1).max(2000), fileName: z.string().max(200).optional() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();

    const normalise = (list) =>
      (Array.isArray(list) ? list : [])
        .map((entry) => ({
          name: String(entry?.name || "").trim().slice(0, 180),
          course_code: entry?.course_code ? String(entry.course_code).trim().slice(0, 40) : undefined,
          exam_date: String(entry?.exam_date || "").slice(0, 10),
          exam_time: entry?.exam_time ? String(entry.exam_time).trim().slice(0, 8) : undefined,
        }))
        .filter((exam) => exam.name && /^\d{4}-\d{2}-\d{2}$/.test(exam.exam_date));

    let exams = [];

    if (/\.ics$/i.test(data.fileName || "")) {
      // Calendar export (Google/Apple): parse directly — exact and free.
      const { signed_url } = await base44.asServiceRole.integrations.Core.CreateFileSignedUrl({ file_uri: data.fileUri });
      const text = await (await fetch(signed_url)).text();
      const events = [];
      for (const block of text.split("BEGIN:VEVENT").slice(1)) {
        const end = block.indexOf("END:VEVENT");
        if (end === -1) continue;
        const body = block.slice(0, end);
        const pick = (key) => {
          const m = body.match(new RegExp("^" + key + "[^:]*:(.+)$", "m"));
          return m ? m[1].trim().replace(/\\,/g, ",") : null;
        };
        const summary = pick("SUMMARY");
        const dtstart = pick("DTSTART");
        if (!summary || !dtstart) continue;
        const d = dtstart.replace(/Z$/, "");
        let exam_date = null;
        let exam_time = undefined;
        if (/^\d{8}T\d{6}/.test(d)) {
          exam_date = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
          exam_time = `${d.slice(9, 11)}:${d.slice(11, 13)}`;
        } else if (/^\d{8}$/.test(d)) {
          exam_date = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
        }
        if (exam_date) events.push({ name: summary, exam_date, exam_time });
      }
      exams = normalise(events);
    } else {
      // Word / PDF / image / spreadsheet: let the AI read it.
      const prompt =
        "You read a student's exam schedule. It may be a Word document, a PDF, an image or a spreadsheet.\n" +
        "Extract every distinct exam or paper as one entry.\n" +
        'Rules:\n- "name": subject plus paper, e.g. "Medicine – Paper I".\n' +
        '- "course_code": the course code if present, otherwise omit.\n' +
        '- "exam_date": the date as YYYY-MM-DD.\n' +
        '- "exam_time": the start time as 24-hour HH:MM if stated, otherwise omit.\n' +
        '- "format": one of "SAQ", "MCQ", "EMQ", "Mixed" if the format is stated, otherwise omit.\n' +
        "- Merge split sessions on the same date into one entry, keeping the earliest start time.\n" +
        "- Skip anything that is not an exam or paper.";
      const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
        prompt,
        file_urls: [data.fileUri],
        response_json_schema: {
          type: "object",
          properties: {
            exams: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  course_code: { type: "string" },
                  exam_date: { type: "string" },
                  exam_time: { type: "string" },
                  format: { type: "string" },
                },
                required: ["name", "exam_date"],
              },
            },
          },
          required: ["exams"],
        },
      });
      exams = normalise(result?.exams);
    }

    const created = exams.length ? await base44.entities.Exam.bulkCreate(exams) : [];
    return { added: created.length, exams: created };
  });

export const subdivideTopic = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ topicId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const topic = await base44.entities.Topic.get(data.topicId);
    const exam = await base44.entities.Exam.get(topic.exam_id);

    const isHeading = Boolean(topic.is_heading);
    const prompt = isHeading
      ? `Suggest 2-5 examinable subtopics that belong under this heading, for a university student.\nCourse: ${examLabel(exam)}.\nHeading: ${topic.title}\nRules:\n- Each subtopic gets a short title a student would recognise (max 9 words).\n- "summary": 1-2 sentences on what to test.\n- "key_terms": up to 5 precise terms.\n- "appearances": 0.\n- Cover the heading with no overlap.`
      : `Break this exam subtopic into 2-5 smaller, distinct examinable sub-topics.\nCourse: ${examLabel(exam)}.\nTopic: ${topic.title}\n${topic.summary ? `Summary: ${topic.summary}\n` : ""}${topic.key_terms?.length ? `Key terms: ${topic.key_terms.join(", ")}\n` : ""}Rules:\n- Each sub-topic gets a short title a student would recognise (max 9 words).\n- "summary": 1-2 sentences on what to test.\n- "key_terms": up to 5 precise terms.\n- "appearances": 0.\n- Cover the subtopic with no overlap.`;

    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt,
      response_json_schema: TOPIC_SCHEMA,
    });

    const extracted = (Array.isArray(result?.topics) ? result.topics : [])
      .map((item) => ({
        title: String(item?.title || "").trim().slice(0, 180),
        summary: String(item?.summary || "").slice(0, 1200),
        key_terms: Array.isArray(item.key_terms) ? item.key_terms.slice(0, 6).map(String) : [],
      }))
      .filter((item) => item.title);

    if (!extracted.length) return { added: 0 };

    const parentId = isHeading ? topic.id : topic.parent_id || null;
    const share = Math.max(1, Math.round((Number(topic.frequency) || 1) / extracted.length));
    const children = extracted.map((item) => ({
      exam_id: topic.exam_id,
      title: item.title,
      summary: item.summary,
      key_terms: item.key_terms,
      frequency: isHeading ? 0 : share,
      source: topic.source || "manual",
      familiarity: "unknown",
      verification_method: "none",
      parent_id: parentId,
    }));

    await base44.entities.Topic.bulkCreate(children);
    if (!isHeading) await base44.entities.Topic.delete(topic.id);
    return { added: children.length };
  });

export const deletePastPaper = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ materialId: z.string().min(1).max(200), examId: z.string().min(1).max(200) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const material = await base44.entities.Material.get(data.materialId);
    if (material.exam_id !== data.examId || material.kind !== "past_paper") {
      throw new Error("The selected material is not a past paper for this exam.");
    }
    await base44.entities.TopicPaperCount.deleteMany({ material_id: data.materialId });
    await base44.entities.PastPaperMatch.deleteMany({ material_id: data.materialId });
    await base44.entities.UnmatchedQuestion.deleteMany({ material_id: data.materialId });
    await base44.entities.Material.delete(data.materialId);
    await recalcFrequencies(base44, data.examId);
    return { ok: true };
  });

// --- Missed-day rebalancing -------------------------------------------------
// Persists the plan as ScheduledItems, tracks completion, and re-places missed
// + future items across available days. Only placement changes — never FSRS
// stability/difficulty or familiarity.

function addDays(iso, n) {
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

async function getSettingsRecord(base44) {
  const list = asList(await base44.entities.PlanSettings.list({ limit: 1 }));
  // Default to one rest day per week (Sunday) — a scheduling preference, not a
  // hard restriction. Users who want a different rest day (or none) set it in
  // the Availability dialog, which overwrites this record.
  return list[0] || { capacity_minutes: 180, days_off: [0], blackout_dates: [] };
}

function itemsFromSchedule(examId, sched) {
  const out = [];
  sched.forEach((day) => {
    day.must.forEach((it) => out.push({ exam_id: examId, topic_id: it.topic.id, date: day.date, kind: "must", status: "pending", priority: it.priority }));
    day.optional.forEach((it) => out.push({ exam_id: examId, topic_id: it.topic.id, date: day.date, kind: "optional", status: "pending", priority: it.priority }));
  });
  return out;
}

export const ensurePlan = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ examId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const settings = await getSettingsRecord(base44);
    const exam = await base44.entities.Exam.get(data.examId);
    const topics = asList(await base44.entities.Topic.filter({ exam_id: data.examId }));
    const studyable = topics.filter((t) => !t.is_heading);
    const existing = asList(await base44.entities.ScheduledItem.filter({ exam_id: data.examId }));
    const seen = new Set(existing.map((i) => `${i.topic_id}|${i.date}`));
    if (existing.length === 0) {
      const items = itemsFromSchedule(data.examId, buildSchedule(studyable, exam.exam_date, todayISO(), { daysOff: settings.days_off })).filter((it) => {
        const k = `${it.topic_id}|${it.date}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      if (items.length) await base44.entities.ScheduledItem.bulkCreate(items);
      return { generated: items.length };
    }
    const planned = new Set(existing.map((i) => i.topic_id));
    const newTopics = studyable.filter((t) => !planned.has(t.id));
    if (!newTopics.length) return { generated: 0 };
    const items = itemsFromSchedule(data.examId, buildSchedule(newTopics, exam.exam_date, todayISO(), { daysOff: settings.days_off })).filter((it) => {
      const k = `${it.topic_id}|${it.date}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    if (items.length) await base44.entities.ScheduledItem.bulkCreate(items);
    return { generated: items.length };
  });

export const markItemDone = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ itemId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    await base44.entities.ScheduledItem.update(data.itemId, { status: "done", completed_at: new Date().toISOString() });
    return { ok: true };
  });

export const markRangeMissed = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ examId: z.string().min(1), dates: z.array(z.string()).max(60) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const items = asList(await base44.entities.ScheduledItem.filter({ exam_id: data.examId, status: "pending" }));
    const set = new Set(data.dates);
    const ids = items.filter((it) => set.has(it.date)).map((i) => i.id);
    if (ids.length) await base44.entities.ScheduledItem.updateMany({ id: { $in: ids } }, { $set: { status: "missed" } });
    return { marked: ids.length };
  });

export const syncMissed = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ examId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const today = todayISO();
    const items = asList(await base44.entities.ScheduledItem.filter({ exam_id: data.examId, status: "pending" }));
    const ids = items.filter((it) => String(it.date).slice(0, 10) < today).map((i) => i.id);
    if (ids.length) await base44.entities.ScheduledItem.updateMany({ id: { $in: ids } }, { $set: { status: "missed" } });
    return { marked: ids.length };
  });

// Batched ensure + missed-sync for a whole exam season in one call: 3 list
// calls + at most one bulkCreate and one updateMany, instead of 2 filter calls
// per exam. Same result as ensurePlan + syncMissed run per exam.
export const ensureSeasonPlan = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ examIds: z.array(z.string().min(1)).min(1).max(50) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const today = todayISO();
    const settings = await getSettingsRecord(base44);
    const exams = asList(await base44.entities.Exam.filter({ id: { $in: data.examIds } }));
    const topics = asList(await base44.entities.Topic.filter({ exam_id: { $in: data.examIds } }));
    const items = asList(await base44.entities.ScheduledItem.filter({ exam_id: { $in: data.examIds } }));
    const examById = new Map(exams.map((e) => [e.id, e]));
    const itemsByExam = new Map();
    for (const it of items) {
      if (!itemsByExam.has(it.exam_id)) itemsByExam.set(it.exam_id, []);
      itemsByExam.get(it.exam_id).push(it);
    }
    const newItems = [];
    const missedIds = [];
    for (const id of data.examIds) {
      const exam = examById.get(id);
      if (!exam) continue;
      const studyable = topics.filter((t) => t.exam_id === id && !t.is_heading);
      const existing = itemsByExam.get(id) || [];
      const seen = new Set(existing.map((i) => `${i.topic_id}|${i.date}`));
      for (const it of existing) {
        if (it.status === "pending" && String(it.date).slice(0, 10) < today) missedIds.push(it.id);
      }
      const build = (src) => {
        for (const it of itemsFromSchedule(id, buildSchedule(src, exam.exam_date, today, { daysOff: settings.days_off }))) {
          const k = `${it.topic_id}|${it.date}`;
          if (seen.has(k)) continue;
          seen.add(k);
          newItems.push(it);
        }
      };
      if (existing.length === 0) build(studyable);
      else {
        const planned = new Set(existing.map((i) => i.topic_id));
        const newTopics = studyable.filter((t) => !planned.has(t.id));
        if (newTopics.length) build(newTopics);
      }
    }
    if (newItems.length) await base44.entities.ScheduledItem.bulkCreate(newItems);
    if (missedIds.length) await base44.entities.ScheduledItem.updateMany({ id: { $in: missedIds } }, { $set: { status: "missed" } });

    // Existing schedules from the old cramming algorithm concentrate sessions on
    // a few days and leave the rest of the period empty. When that is detected
    // (few distinct study days relative to the available study period), re-spread
    // the pending sessions by capacity — the same placement the rebalance engine
    // uses. Manual and done items keep their dates; only auto-planned pending
    // items move. Runs once: after spreading, the cramming condition is false.
    let rebalanced = 0;
    const pending = items.filter((it) => it.status !== "done");
    if (pending.length) {
      let availTotal = 0;
      for (const id of data.examIds) {
        const exam = examById.get(id);
        if (exam) availTotal += availableDays(exam, settings, today).length;
      }
      const distinctDates = new Set(pending.map((it) => String(it.date).slice(0, 10))).size;
      const crammed = availTotal > 0 && pending.length > availTotal * 0.2 && distinctDates < availTotal * 0.6;
      if (crammed) {
        const topicsById = new Map(topics.map((t) => [t.id, t]));
        const rebItems = pending.map((it) => ({ ...it, topic: topicsById.get(it.topic_id) }));
        const { placement } = computeRebalance(rebItems, exams, settings, today);
        const updates = [];
        for (const it of pending) {
          const date = placement.get(it.id);
          if (date && String(it.date).slice(0, 10) !== date) updates.push({ id: it.id, date });
        }
        if (updates.length) {
          await base44.entities.ScheduledItem.bulkUpdate(updates);
          rebalanced = updates.length;
        }
      }
    }

    return { generated: newItems.length, marked: missedIds.length, rebalanced };
  });

export const rebalancePreview = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ examIds: z.array(z.string().min(1)).min(1).max(20), trigger: z.string().max(40).optional() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const today = todayISO();
    let stage = "loading plan settings";
    try {
      const settings = await getSettingsRecord(base44);
      stage = "loading exams, topics, and scheduled items";
      const { exams, items } = await fetchRebalanceData(base44.entities, data.examIds);
      stage = "calculating placements";
      const { placement, unplaced, dayLoad } = computeRebalance(items, exams, settings, today);
      const before = items
        .filter((it) => it.status !== "done")
        .map((it) => ({ item_id: it.id, date: it.date, kind: it.kind, title: it.topic?.title || "" }));
      const after = before.map((b) => ({ ...b, date: placement.get(b.item_id) || b.date }));
      const moved = after.filter((a, i) => a.date !== before[i].date);
      const movedFar = moved
        .map((m) => {
          const b = before.find((x) => x.item_id === m.item_id);
          return b ? { title: m.title, from: b.date, to: m.date, delta: Math.abs(daysUntil(b.date, m.date)) } : null;
        })
        .filter((x) => x && x.delta > 3);
      const days14 = Array.from({ length: 14 }, (_, i) => addDays(today, i));
      const load = (list) => {
        const m = new Map();
        list.forEach((x) => m.set(x.date, (m.get(x.date) || 0) + MINUTES[x.kind]));
        return days14.map((d) => ({ date: d, minutes: m.get(d) || 0 }));
      };
      const historyItems = buildRebalanceHistoryItems(before, after);
      const record = {
        trigger: data.trigger || "manual",
        exam_ids: data.examIds,
        items_moved: moved.length,
        history_version: 2,
        status: "applied",
      };
      stage = "saving the preview";
      const change = await base44.entities.PlanChange.create(record);
      stage = "saving compact item snapshots";
      const snapshotDocuments = buildRebalanceSnapshotDocuments(change.id, historyItems);
      for (const document of snapshotDocuments) {
        await base44.entities.PlanChangeSnapshot.create(document);
      }
      stage = "building the preview response";
      const unplacedExamIds = [...new Set(unplaced.map((item) => item.exam_id))];
      const eligibleDatesByExam = Object.fromEntries(
        unplacedExamIds.map((examId) => {
          const exam = exams.find((entry) => entry.id === examId);
          return [examId, { examDate: exam?.exam_date || "", dates: exam ? availableDays(exam, settings, today) : [] }];
        }),
      );
      return {
        changeId: change.id,
        today,
        items_moved: moved.length,
        movedFar,
        beforeLoad: load(before),
        afterLoad: load(after),
        unplaced: unplaced.length,
        unplaced_items: unplaced.map((item) => ({
          id: item.id,
          exam_id: item.exam_id,
          exam_name: item.exam?.name || "Unnamed exam",
          exam_date: item.exam?.exam_date || "",
          title: item.topic?.title || "Untitled study session",
          kind: item.kind,
        })),
        eligible_dates_by_exam: eligibleDatesByExam,
        baseline_loads: Object.fromEntries(dayLoad),
        overload: computeOverload(exams, items, settings, today),
      };
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(`Rebalance preview failed while ${stage}${detail ? `: ${detail}` : ""}`);
    }
  });

export const applyRebalance = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({
    changeId: z.string().min(1),
    manualAssignments: z.array(z.object({
      itemId: z.string().min(1),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    })).max(1000).optional(),
  }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    let stage = "loading the rebalance change";
    try {
      const change = await base44.entities.PlanChange.get(data.changeId);
      const assignments = data.manualAssignments || [];
      if (change.history_version === 2) {
        stage = "loading saved item snapshots";
        const historyItems = await fetchRebalanceSnapshotItems(base44.entities.PlanChangeSnapshot, change.id);
        let updates;
        let manualCount = 0;
        if (!assignments.length) {
          updates = buildRebalanceApplyUpdates(historyItems);
        } else {
          stage = "validating manual assignments";
          const [settings, { exams, items }] = await Promise.all([
            getSettingsRecord(base44),
            fetchRebalanceData(base44.entities, change.exam_ids || []),
          ]);
          const today = todayISO();
          const { unplaced } = computeRebalance(items, exams, settings, today);
          const eligibleDatesByExam = Object.fromEntries(
            exams.map((exam) => [exam.id, { dates: availableDays(exam, settings, today) }]),
          );
          const prepared = prepareManualRebalance({
            change,
            items,
            assignments,
            eligibleDatesByExam,
            unplacedIds: new Set(unplaced.map((item) => item.id)),
            existingHistory: historyItems,
          });
          stage = "saving manual assignment snapshots";
          const snapshotDocuments = buildRebalanceSnapshotDocuments(change.id, prepared.newHistory);
          for (const document of snapshotDocuments) {
            await base44.entities.PlanChangeSnapshot.create(document);
          }
          await base44.entities.PlanChange.update(change.id, { items_moved: prepared.itemsMoved });
          updates = prepared.updates;
          manualCount = prepared.manualCount;
        }
        stage = "updating scheduled items";
        await bulkUpdateInBatches(base44.entities.ScheduledItem, updates);
        return { applied: updates.length, manually_assigned: manualCount };
      }

      if (!assignments.length) {
        stage = "applying legacy rebalance records";
        const after = Array.isArray(change.after) ? change.after : [];
        const updates = after.map((item) => ({ id: item.item_id, date: item.date }));
        await bulkUpdateInBatches(base44.entities.ScheduledItem, updates);
        return { applied: updates.length, manually_assigned: 0 };
      }
      throw new Error("This older rebalance preview cannot accept manual assignments. Cancel it and build a new preview.");
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(`Rebalance apply failed while ${stage}${detail ? `: ${detail}` : ""}`);
    }
  });

export const undoRebalance = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ changeId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const change = await base44.entities.PlanChange.get(data.changeId);
    if (change.history_version === 2) {
      const historyItems = await fetchRebalanceSnapshotItems(base44.entities.PlanChangeSnapshot, change.id);
      const updates = buildRebalanceUndoUpdates(historyItems);
      await bulkUpdateInBatches(base44.entities.ScheduledItem, updates);
      await base44.entities.PlanChange.update(data.changeId, { status: "undone" });
      return { undone: updates.length };
    }
    const before = Array.isArray(change.before) ? change.before : [];
    const updates = before.map((b) => ({
      id: b.item_id,
      date: b.date,
      ...(typeof b.manual === "boolean" ? { manual: b.manual } : {}),
    }));
    await bulkUpdateInBatches(base44.entities.ScheduledItem, updates);
    await base44.entities.PlanChange.update(data.changeId, { status: "undone" });
    return { undone: before.length };
  });

export const cancelRebalance = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ changeId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const snapshots = await fetchRebalanceSnapshotDocuments(base44.entities.PlanChangeSnapshot, data.changeId);
    for (const snapshot of snapshots) {
      await base44.entities.PlanChangeSnapshot.delete(snapshot.id);
    }
    await base44.entities.PlanChange.delete(data.changeId).catch(() => {});
    return { ok: true };
  });

export const getPlanSettings = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    return await getSettingsRecord(context.getBase44());
  });

export const savePlanSettings = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      capacity_minutes: z.number().min(15).max(720),
      days_off: z.array(z.number().min(0).max(6)).optional(),
      blackout_dates: z.array(z.string().max(10)).max(60).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const existing = await getSettingsRecord(base44);
    if (existing.id) {
      await base44.entities.PlanSettings.update(existing.id, data);
      return existing.id;
    }
    return (await base44.entities.PlanSettings.create(data)).id;
  });

export const getOverloadState = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ examIds: z.array(z.string().min(1)).min(1).max(20) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const today = todayISO();
    const settings = await getSettingsRecord(base44);
    const exams = asList(await base44.entities.Exam.filter({ id: { $in: data.examIds } }));
    const topics = asList(await base44.entities.Topic.filter({ exam_id: { $in: data.examIds } }));
    const items = asList(await base44.entities.ScheduledItem.filter({ exam_id: { $in: data.examIds } }));
    const topicById = new Map(topics.map((t) => [t.id, t]));
    const itemsWithTopic = items.map((it) => ({ ...it, topic: topicById.get(it.topic_id) }));
    return computeOverload(exams, itemsWithTopic, settings, today);
  });

// --- Google Drive import (per-user connector, read-only) -------------------
// Each signed-in user connects their own Drive through a Workspace app-user connector.
// The connector ID is public configuration; OAuth tokens remain server-side.
const DRIVE_MAX_BYTES = 100 * 1024 * 1024;
const driveConnectorId = () => {
  const config = readGoogleDriveConnectorConfig();
  if (!config.configured) {
    throw new Error("Google Drive is not configured. Set VITE_BASE44_GOOGLE_DRIVE_CONNECTOR_ID in Base44 Application Secrets.");
  }
  return config.connectorId;
};

async function getDriveAccessToken(base44) {
  try {
    const { accessToken } = await base44.asServiceRole.connectors.getCurrentAppUserConnection(driveConnectorId());
    if (!accessToken) throw new Error("The connected Google Drive account did not provide an access token.");
    return accessToken;
  } catch (error) {
    if (error?.status === 404) throw new Error("Connect your Google Drive account before browsing or importing files.");
    throw error;
  }
}

export const getGoogleDriveConnectorConfig = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({}))
  .handler(() => readGoogleDriveConnectorConfig());

export const getDriveConnectionStatus = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({}))
  .handler(async ({ context }) => {
    const config = readGoogleDriveConnectorConfig();
    if (!config.configured) return { configured: false, connected: false };
    try {
      await context.getBase44().asServiceRole.connectors.getCurrentAppUserConnection(config.connectorId);
      return { configured: true, connected: true };
    } catch (error) {
      if (error?.status === 404) return { configured: true, connected: false };
      throw error;
    }
  });

export const listDriveFiles = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ query: z.string().max(200).optional(), parentId: z.string().max(200).optional(), pageToken: z.string().max(2000).optional() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const accessToken = await getDriveAccessToken(base44);
    // Include shared-drive items as well as My Drive so accessible shared
    // folders can be searched and navigated.
    const params = buildGoogleDriveListParams(data);
    const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      let body = null;
      try {
        body = await res.json();
      } catch {
        // Keep the HTTP status useful when Google returns a non-JSON error body.
      }
      throw new Error(formatGoogleDriveError(res.status, body));
    }
    const json = await res.json();
    return {
      files: (json.files || []).map((f) => ({
        id: f.id,
        name: f.name,
        mimeType: f.mimeType || "",
        size: Number(f.size) || 0,
        modifiedTime: f.modifiedTime || "",
        isFolder: f.mimeType === "application/vnd.google-apps.folder",
      })),
      nextPageToken: json.nextPageToken || null,
    };
  });

export const importDriveFiles = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      examId: z.string().min(1),
      kind: z.enum(["notes", "past_paper"]),
      isSource: z.boolean().optional(),
      tier: z.enum(["baseline", "additional"]).optional(),
      items: z
        .array(
          z.object({
            fileId: z.string().min(1),
            name: z.string().max(300),
            size: z.number().optional(),
            mimeType: z.string().max(200).optional(),
          })
        )
        .min(1)
        .max(20),
    })
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    // Stage-by-stage trace. console.log lands in app Logs (dashboard → Logs) so a
    // future import failure can be diagnosed without guessing. No tokens or file
    // contents are ever logged.
    const log = [];
    const pushLog = (entry) => {
      const line = { t: new Date().toISOString(), ...entry };
      log.push(line);
      console.log(`[importDriveFiles] ${JSON.stringify(line)}`);
    };
    pushLog({ stage: "start", examId: data.examId, itemCount: data.items.length, kind: data.kind, isSource: !!data.isSource });

    const reasonFromStatus = (status) => {
      if (status === 401) return "Google Drive authentication expired";
      if (status === 403) return "Insufficient permission to access file";
      if (status === 404) return "File no longer available in Drive";
      if (status === 410) return "File link expired";
      return `Drive request failed (${status})`;
    };

    // Auth stage — resolve the current signed-in user's Drive connection.
    const accessToken = await getDriveAccessToken(base44);
    pushLog({ stage: "auth", ok: true });
    const auth = { Authorization: `Bearer ${accessToken}` };

    const imported = [];
    const failed = []; // recoverable per-file failures (retryable)
    const duplicate = [];
    const skipped = []; // not retried: over limit / unsupported

    for (const item of data.items) {
      pushLog({ stage: "item", fileId: item.fileId, name: item.name, mimeType: item.mimeType, size: item.size });

      // Size guard — buffered download/upload must fit Workers memory, so keep the cap.
      if (item.size && item.size > DRIVE_MAX_BYTES) {
        const reason = `File too large (over ${Math.round(DRIVE_MAX_BYTES / 1048576)}MB)`;
        skipped.push({ name: item.name, fileId: item.fileId, reason });
        pushLog({ stage: "size-check", ok: false, reason });
        continue;
      }

      let buf;
      let storedName = item.name;
      let storedType = item.mimeType || "application/octet-stream";
      try {
        let dlUrl;
        if (item.mimeType && item.mimeType.startsWith("application/vnd.google-apps.")) {
          // Native Google Docs/Sheets/Slides can't be fetched with alt=media — export to PDF.
          const metaRes = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(item.fileId)}?fields=exportLinks`, { headers: auth });
          pushLog({ stage: "export-meta", fileId: item.fileId, ok: metaRes.ok, status: metaRes.status });
          if (!metaRes.ok) {
            failed.push({ name: item.name, fileId: item.fileId, reason: `Document conversion failed — ${reasonFromStatus(metaRes.status)}` });
            continue;
          }
          const links = (await metaRes.json()).exportLinks || {};
          dlUrl = links["application/pdf"] || Object.values(links)[0];
          if (!dlUrl) {
            failed.push({ name: item.name, fileId: item.fileId, reason: "Unsupported Google document format" });
            continue;
          }
          storedType = "application/pdf";
          storedName = item.name.toLowerCase().endsWith(".pdf") ? item.name : `${item.name}.pdf`;
        } else {
          dlUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(item.fileId)}?alt=media`;
        }
        const res = await fetch(dlUrl, { headers: auth });
        pushLog({ stage: "download", fileId: item.fileId, ok: res.ok, status: res.status });
        if (!res.ok) {
          failed.push({ name: item.name, fileId: item.fileId, reason: `File download failed — ${reasonFromStatus(res.status)}` });
          continue;
        }
        buf = await res.arrayBuffer();
        pushLog({ stage: "downloaded", fileId: item.fileId, bytes: buf.byteLength });
      } catch (e) {
        pushLog({ stage: "download", fileId: item.fileId, ok: false, reason: String(e?.message || e).slice(0, 120) });
        failed.push({ name: item.name, fileId: item.fileId, reason: "File download failed" });
        continue;
      }

      let hash;
      try {
        const digest = await crypto.subtle.digest("SHA-256", buf);
        hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
      } catch (e) {
        pushLog({ stage: "hash", fileId: item.fileId, ok: false, reason: String(e?.message || e).slice(0, 120) });
        failed.push({ name: item.name, fileId: item.fileId, reason: "Could not compute content hash" });
        continue;
      }

      // Duplicate detection — same pathway as browser uploads (content_hash on Material).
      const dup = asList(await base44.entities.Material.filter({ exam_id: data.examId, content_hash: hash }));
      if (dup.length) {
        duplicate.push({ name: item.name, fileId: item.fileId });
        pushLog({ stage: "duplicate", fileId: item.fileId, ok: true });
        continue;
      }

      let file_uri;
      try {
        const file = new File([buf], storedName, { type: storedType });
        const up = await base44.asServiceRole.integrations.Core.UploadPrivateFile({ file });
        file_uri = up.file_uri;
        pushLog({ stage: "store", fileId: item.fileId, ok: true });
      } catch (e) {
        pushLog({ stage: "store", fileId: item.fileId, ok: false, reason: String(e?.message || e).slice(0, 120) });
        failed.push({ name: item.name, fileId: item.fileId, reason: "Could not store file" });
        continue;
      }

      // Same Material record pathway as a normal upload — user-scoped create, origin "drive".
      try {
        const material = await base44.entities.Material.create({
          exam_id: data.examId,
          kind: data.kind,
          file_uri,
          file_name: storedName,
          file_type: storedType,
          size: buf.byteLength,
          content_hash: hash,
          parse_status: "pending",
          origin: "drive",
          drive_file_id: item.fileId,
          ...(data.isSource ? { is_source: true, source_tier: data.tier || "additional" } : {}),
        });
        imported.push({ materialId: material.id, file_name: item.name, fileId: item.fileId });
        pushLog({ stage: "material", fileId: item.fileId, ok: true, materialId: material.id });
      } catch (e) {
        pushLog({ stage: "material", fileId: item.fileId, ok: false, reason: String(e?.message || e).slice(0, 120) });
        failed.push({ name: item.name, fileId: item.fileId, reason: "Could not create material record" });
      }
    }

    pushLog({ stage: "done", imported: imported.length, failed: failed.length, duplicate: duplicate.length, skipped: skipped.length });
    return { imported, failed, duplicate, skipped, limitMB: Math.round(DRIVE_MAX_BYTES / 1048576), log };
  });
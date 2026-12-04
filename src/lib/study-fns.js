import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { asList } from "@/lib/list";
import { applyRecheck, dropLevel } from "@/lib/scheduler";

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

// Recompute every non-manual subtopic's frequency as the sum of its per-paper
// counts across the past papers currently in the Materials panel.
async function recalcFrequencies(base44, examId) {
  const topics = asList(await base44.entities.Topic.filter({ exam_id: examId }));
  const subtopics = topics.filter((t) => !t.is_heading && !t.frequency_manual);
  if (!subtopics.length) return;
  const counts = asList(await base44.entities.TopicPaperCount.filter({ exam_id: examId }));
  const sumByTopic = {};
  counts.forEach((c) => {
    sumByTopic[c.topic_id] = (sumByTopic[c.topic_id] || 0) + (Number(c.count) || 0);
  });
  const updates = [];
  for (const t of subtopics) {
    const newF = sumByTopic[t.id] || 0;
    if ((Number(t.frequency) || 0) !== newF) updates.push({ id: t.id, frequency: newF });
  }
  if (updates.length) await base44.entities.Topic.bulkUpdate(updates);
}

export const analyseMaterials = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      examId: z.string().min(1),
      fileUri: z.string().min(1).max(2000),
      kind: z.enum(["notes", "past_paper"]),
      materialId: z.string().min(1).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const exam = await base44.entities.Exam.get(data.examId);

    const prompt =
      data.kind === "notes"
        ? `You help a university student turn lecture notes into an exam study plan.\nCourse: ${examLabel(exam)}.\nRead the attached notes and organise every distinct examinable point into two levels.\nRules:\n- First choose 4-12 grand headings (a body system, module or paper area, e.g. "Cardiovascular system").\n- Under each heading list 2-8 subtopics, each a short title a student would recognise (max 9 words).\n- Every subtopic must sit under a heading — never output a subtopic without a parent heading.\n- Merge overlapping material into a single subtopic.\n- "summary": 2-3 sentences naming the specific facts, terms and mechanisms worth testing.\n- "key_terms": up to 5 precise terms from the notes.\n- "appearances": 0 for every subtopic (notes are not a past paper).\n- Only include content actually present in the notes.`
        : `You analyse past exam papers for a university student building a study plan.\nCourse: ${examLabel(exam)}.\nRead the attached past paper and organise every topic or question theme it tests into two levels.\nRules:\n- First choose 4-12 grand headings (a body system, module or paper area, e.g. "Cardiovascular system").\n- Under each heading list 2-8 subtopics, each a short title a student would recognise (max 9 words).\n- Every subtopic must sit under a heading — never output a subtopic without a parent heading.\n- Merge near-duplicate question themes into a single subtopic.\n- "summary": 1-2 sentences on what the paper asked about that subtopic.\n- "key_terms": up to 5 precise terms the paper used.\n- "appearances": the number of separate questions or sub-questions testing that subtopic (1 if it appears once).\n- Cover the whole paper.`;

    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt,
      file_urls: [data.fileUri],
      response_json_schema: GROUP_SCHEMA,
    });

    const groups = Array.isArray(result?.groups) ? result.groups : [];
    const existing = asList(await base44.entities.Topic.filter({ exam_id: data.examId }));
    const headingByTitle = new Map(
      existing.filter((t) => t.is_heading).map((h) => [String(h.title).trim().toLowerCase(), h])
    );
    const subByTitle = new Map(
      existing.filter((t) => !t.is_heading).map((s) => [String(s.title).trim().toLowerCase(), s])
    );

    let added = 0;
    let updated = 0;
    const freshSubs = [];
    const paperCounts = []; // { topic_id, count }
    const pendingNew = [];  // { title, count }

    for (const group of groups) {
      const headingTitle = String(group?.heading || "").trim().slice(0, 180);
      if (!headingTitle) continue;
      let heading = headingByTitle.get(headingTitle.toLowerCase());
      if (!heading) {
        heading = await base44.entities.Topic.create({
          exam_id: data.examId,
          title: headingTitle,
          is_heading: true,
          familiarity: "never",
          verification_method: "none",
          frequency: 0,
          source: "manual",
        });
        headingByTitle.set(headingTitle.toLowerCase(), heading);
        added += 1;
      }

      for (const item of group?.subtopics || []) {
        const title = String(item?.title || "").trim();
        if (!title) continue;
        const appearances = Math.max(0, Math.round(Number(item.appearances) || 0));
        const key = title.toLowerCase();
        const match = subByTitle.get(key);

        if (match) {
          const patch = {};
          if (!match.summary && item.summary) patch.summary = String(item.summary).slice(0, 1200);
          if (!match.parent_id) patch.parent_id = heading.id;
          if (Object.keys(patch).length) await base44.entities.Topic.update(match.id, patch);
          updated += 1;
          if (data.kind === "past_paper" && data.materialId) paperCounts.push({ topic_id: match.id, count: appearances });
          continue;
        }

        freshSubs.push({
          exam_id: data.examId,
          title: title.slice(0, 180),
          summary: String(item.summary || "").slice(0, 1200),
          key_terms: Array.isArray(item.key_terms) ? item.key_terms.slice(0, 6).map(String) : [],
          frequency: 0,
          source: data.kind,
          familiarity: "never",
          verification_method: "none",
          parent_id: heading.id,
        });
        if (data.kind === "past_paper" && data.materialId) pendingNew.push({ title: key, count: appearances });
        added += 1;
      }
    }

    const createdSubs = freshSubs.length ? asList(await base44.entities.Topic.bulkCreate(freshSubs)) : [];
    if (pendingNew.length) {
      const byFresh = new Map(createdSubs.map((s) => [String(s.title).trim().toLowerCase(), s]));
      for (const p of pendingNew) {
        const c = byFresh.get(p.title);
        if (c) paperCounts.push({ topic_id: c.id, count: p.count });
      }
    }

    if (data.kind === "past_paper" && data.materialId && paperCounts.length) {
      await base44.entities.TopicPaperCount.deleteMany({ material_id: data.materialId });
      await base44.entities.TopicPaperCount.bulkCreate(
        paperCounts.map((p) => ({
          exam_id: data.examId,
          topic_id: p.topic_id,
          material_id: data.materialId,
          count: p.count,
        }))
      );
    }
    if (data.kind === "past_paper") await recalcFrequencies(base44, data.examId);

    await base44.entities.Exam.update(
      data.examId,
      data.kind === "notes" ? { notes_uri: data.fileUri } : { past_paper_uri: data.fileUri }
    );

    return { added, updated };
  });

export const generateRecallQuiz = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ topicId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const topic = await base44.entities.Topic.get(data.topicId);
    const exam = await base44.entities.Exam.get(topic.exam_id);

    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: `${topicContext(topic, exam)}\n\nWrite exactly 40 short-answer recall questions for this topic, in the style of a university written paper: precise, term-heavy, no multiple choice.\nRules:\n- Mix definitions, mechanisms, applied clinical/experimental reasoning and comparisons.\n- Each question tests one fact or concept and is answerable in under 25 words.\n- Number them 1 to 40 in "id".\n- "answer": the model answer, max 20 words.\n- Spread difficulty; no duplicate questions.`,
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
              },
              required: ["id", "question", "answer"],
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
      }));

    return { questions, topicTitle: topic.title };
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

    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: `${topicContext(topic, exam)}\n\nGrade the student's short answers. Mark an answer correct only if it contains the required fact or an unambiguous equivalent; ignore spelling slips and extra detail. An empty answer is incorrect.\n\n${JSON.stringify(pairs)}`,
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

    await base44.entities.QuizAttempt.create({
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

    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: `You are a first-year university student who has NOT studied this topic. The student is teaching it to you so you can check their understanding.\n\n${topicContext(topic, exam)}\n\nRules:\n- Stay in character as a curious, slightly confused learner.\n- Reply in 1-2 short sentences and end with exactly one specific question about the content just explained.\n- Never lecture, never correct them with facts they have not mentioned, never give the answer away.\n- If they have not explained anything yet, ask them to explain the topic from the start.\n\nConversation so far:\n${transcript || "(nothing yet)"}\n\nYour reply:`,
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

    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: `Judge whether a university student can teach this topic well enough to be considered "familiar enough to teach".\n\n${topicContext(topic, exam)}\n\nTranscript of the student explaining it to a learner:\n${transcript}\n\nPass only if the explanation is accurate, covers the core mechanisms and terminology, and would let a peer answer an exam question on it. Be strict but fair.\n"score" is 0-100. "strengths" and "gaps" are 1-3 short bullets each. "verdict" is 1-2 sentences addressed to the student.`,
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

    await base44.entities.TeachSession.create({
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

    return {
      passed,
      score,
      verdict: String(result?.verdict || ""),
      strengths: Array.isArray(result?.strengths) ? result.strengths.slice(0, 3) : [],
      gaps: Array.isArray(result?.gaps) ? result.gaps.slice(0, 3) : [],
    };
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
      familiarity: "never",
      verification_method: "none",
      parent_id: parentId,
    }));

    await base44.entities.Topic.bulkCreate(children);
    if (!isHeading) await base44.entities.Topic.delete(topic.id);
    return { added: children.length };
  });

export const deletePastPaper = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ materialId: z.string().min(1), examId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    await base44.entities.Material.delete(data.materialId);
    await base44.entities.TopicPaperCount.deleteMany({ material_id: data.materialId });
    await recalcFrequencies(base44, data.examId);
    return { ok: true };
  });
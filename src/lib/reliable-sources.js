// Reliable sources + AI-proposed source suggestions. Reliable sources are the
// highest-priority ground truth for quiz/teach answers; past papers are NEVER
// used as answer truth (only question text). Helpers are plain functions called
// from study-fns server handlers; sourceSuggestionTurn is the chatbox reply.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { asList } from "@/lib/list";

export async function getReliableSources(base44, examId) {
  const all = asList(await base44.entities.ReliableSource.filter({ exam_id: examId }));
  return all.filter((s) => s.active && (s.file_uri || s.url));
}

// Read past papers and return ONLY question wording for this topic. Never
// returns answers/mark schemes — output is question text only. This lets quiz
// generation use real past-paper questions WITHOUT giving the answer model any
// access to mark schemes printed in the file.
export async function extractPastPaperQuestions(base44, examId, topic) {
  const materials = asList(await base44.entities.Material.filter({ exam_id: examId }));
  const papers = materials.filter((m) => m.kind === "past_paper" && m.file_uri).slice(0, 4);
  if (!papers.length) return [];
  const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
    prompt: `Read these past exam papers. List ONLY the question wording of every question that tests the topic "${topic.title}" (by meaning). Do NOT include any answer, mark scheme, model solution, or marking guidance — only the question text. Return a JSON array of short question strings (max 60). If none, return an empty array. Topic context: ${topic.summary || ""}`,
    file_urls: papers.map((m) => m.file_uri),
    response_json_schema: { type: "object", properties: { questions: { type: "array", items: { type: "string" } } }, required: ["questions"] },
  });
  return (Array.isArray(result?.questions) ? result.questions : []).map((q) => String(q).slice(0, 500)).slice(0, 60);
}

// Create a pending SourceSuggestion for a topic if one isn't already pending and
// the same candidate hasn't already been rejected. Nothing is added to the
// reliable source list — the user must accept it in the chatbox first.
export async function maybeCreateSourceSuggestion(base44, examId, topic, gap) {
  if (!gap || !gap.suggested_source_title) return null;
  const title = String(gap.suggested_source_title).slice(0, 180);
  const pending = asList(await base44.entities.SourceSuggestion.filter({ exam_id: examId, topic_id: topic.id, status: "pending" }));
  if (pending.length) return null;
  const rejected = asList(await base44.entities.SourceSuggestion.filter({ exam_id: examId, topic_id: topic.id, status: "rejected" }));
  if (rejected.some((s) => String(s.candidate_title).toLowerCase() === title.toLowerCase())) return null;
  return await base44.entities.SourceSuggestion.create({
    exam_id: examId,
    topic_id: topic.id,
    candidate_title: title,
    candidate_type: ["guideline", "professor", "textbook", "notes", "other"].includes(gap.suggested_source_type) ? gap.suggested_source_type : "guideline",
    candidate_url: String(gap.suggested_source_url || "").slice(0, 500) || null,
    rationale: String(gap.rationale || "").slice(0, 800),
    messages: [{ role: "assistant", content: String(gap.rationale || "").slice(0, 800) }],
    status: "pending",
  });
}

export const sourceSuggestionTurn = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ suggestionId: z.string().min(1), message: z.string().max(2000) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const sug = await base44.entities.SourceSuggestion.get(data.suggestionId);
    const messages = Array.isArray(sug.messages) ? sug.messages : [];
    const next = [...messages, { role: "user", content: data.message }];
    const transcript = next.map((m) => `${m.role === "user" ? "Student" : "AI"}: ${m.content}`).join("\n");
    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: `You proposed a reliable source for a student's study topic. They are asking about it in a small chat.\nProposed source: ${sug.candidate_title} (${sug.candidate_type})\nYour rationale: ${sug.rationale}\n\nConversation:\n${transcript}\n\nReply briefly (1-3 sentences) to their latest message. If they ask "why this one", justify the source for THIS topic's locality/professor-specific guidance. If they propose an alternative, acknowledge it and say whether it would work. Stay concrete. Do not add the source for them — they accept or reject themselves.`,
    });
    const reply = String(result || "").trim().slice(0, 1000);
    const finalMessages = [...next, { role: "assistant", content: reply }];
    await base44.entities.SourceSuggestion.update(data.suggestionId, { messages: finalMessages });
    return { reply };
  });
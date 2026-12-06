import { questionKey } from "./past-paper-matches.js";

export function groupTopicsByHeading(topics = []) {
  const headings = topics.filter((topic) => topic.is_heading);
  const headingIds = new Set(headings.map((heading) => heading.id));
  const childrenByHeading = new Map(headings.map((heading) => [heading.id, []]));
  const ungrouped = [];

  for (const topic of topics) {
    if (topic.is_heading) continue;
    if (headingIds.has(topic.parent_id)) childrenByHeading.get(topic.parent_id).push(topic);
    else ungrouped.push(topic);
  }

  return {
    headings: headings.map((heading) => ({
      ...heading,
      children: childrenByHeading.get(heading.id) || [],
    })),
    ungrouped,
  };
}

export function createManualTopicMatch(question, topic) {
  if (!question?.id || !question?.material_id || !question?.exam_id || !question?.question_text) {
    throw new Error("The unmatched question is incomplete.");
  }
  if (!topic?.id || topic.is_heading || topic.exam_id !== question.exam_id) {
    throw new Error("Choose a study topic in the same exam.");
  }

  const questionRef = String(question.question_ref || "").trim();
  const pageNumber = Number(question.page_number);
  const text = String(question.question_text).trim();
  return {
    exam_id: question.exam_id,
    material_id: question.material_id,
    question_key: question.question_key || questionKey(questionRef, text, pageNumber),
    question_ref: questionRef,
    page_number: Number.isInteger(pageNumber) && pageNumber > 0 ? pageNumber : null,
    question_text: text.slice(0, 1000),
    topic_id: topic.id,
    evidence: "Manually assigned to this topic by the user.",
    confidence: 1,
    match_source: "manual",
    review_status: "accepted",
  };
}

export function buildHeadingMergePlan(topics, sourceId, targetId) {
  if (!sourceId || !targetId || sourceId === targetId) {
    throw new Error("Choose a different destination heading.");
  }
  const source = topics.find((topic) => topic.id === sourceId);
  const target = topics.find((topic) => topic.id === targetId);
  if (!source?.is_heading || !target?.is_heading) {
    throw new Error("Both source and destination must be headings.");
  }
  if (source.parent_id || target.parent_id) {
    throw new Error("Only top-level headings can be merged.");
  }
  if (source.exam_id !== target.exam_id) {
    throw new Error("Headings must belong to the same exam.");
  }
  if (topics.some((topic) => topic.is_heading && topic.parent_id === source.id)) {
    throw new Error("A heading containing another heading cannot be merged.");
  }
  const children = topics.filter((topic) => !topic.is_heading && topic.parent_id === source.id);
  return {
    source,
    target,
    children,
    updates: children.map((topic) => ({ id: topic.id, parent_id: target.id })),
  };
}

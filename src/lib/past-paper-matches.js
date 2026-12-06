export const PAST_PAPER_MATCH_THRESHOLD = 0.85;

const normalize = (value) => String(value || "").trim().replace(/\s+/g, " ").toLowerCase();

export function questionKey(questionRef, questionText, pageNumber, index = 0) {
  const ref = normalize(questionRef)
    .replace(/\bquestion\b/g, "")
    .replace(/\bq\s*(?=\d)/g, "")
    .replace(/\s+/g, "");
  if (ref) return ref;
  const text = normalize(questionText);
  if (text) return `p${Number(pageNumber) || 0}:${text}`;
  return `record:${index + 1}`;
}

export function prepareQuestionTopicMatches(candidates, {
  examId,
  materialId,
  validTopicIds,
  existingMatches = [],
} = {}) {
  const topicIds = validTopicIds instanceof Set ? validTopicIds : new Set(validTopicIds || []);
  const previousDecisions = new Map(
    existingMatches
      .filter((match) => ["accepted", "rejected"].includes(match.review_status))
      .map((match) => [`${match.question_key}\u0000${match.topic_id}`, match])
  );
  const deduped = new Map();

  (Array.isArray(candidates) ? candidates : []).forEach((candidate, index) => {
    const topicId = String(candidate?.topic_id || "");
    const questionText = String(candidate?.question_text || candidate?.question || "").trim().slice(0, 1000);
    if (!topicIds.has(topicId) || !questionText) return;

    const questionRef = String(candidate?.question_ref || "").trim().slice(0, 120);
    const page = Number(candidate?.page_number);
    const pageNumber = Number.isInteger(page) && page > 0 ? page : null;
    const key = questionKey(questionRef, questionText, pageNumber, index);
    const pair = `${key}\u0000${topicId}`;
    const confidenceValue = Number(candidate?.confidence);
    const confidence = Number.isFinite(confidenceValue) ? Math.min(1, Math.max(0, confidenceValue)) : 0;
    const evidence = String(candidate?.evidence || "").trim().slice(0, 1000);
    const previous = deduped.get(pair);
    if (previous && previous.confidence >= confidence) return;

    const decision = previousDecisions.get(pair);
    deduped.set(pair, {
      exam_id: examId,
      material_id: materialId,
      question_key: key,
      question_ref: decision?.question_ref || questionRef,
      page_number: decision?.page_number || pageNumber,
      question_text: decision?.question_text || questionText,
      topic_id: topicId,
      evidence: decision?.evidence || evidence,
      confidence: decision?.confidence ?? confidence,
      ...(decision?.match_source ? { match_source: decision.match_source } : { match_source: "model" }),
      review_status:
        decision?.review_status || (evidence && questionRef && pageNumber && confidence >= PAST_PAPER_MATCH_THRESHOLD ? "auto_accepted" : "pending"),
    });
  });

  for (const match of existingMatches) {
    if (!["accepted", "rejected"].includes(match.review_status) || !topicIds.has(match.topic_id)) continue;
    const pair = `${match.question_key}\u0000${match.topic_id}`;
    if (!deduped.has(pair)) deduped.set(pair, { ...match, exam_id: examId, material_id: materialId });
  }

  return [...deduped.values()];
}

export function prepareUnmatchedQuestions(candidates, {
  examId,
  materialId,
  existingQuestions = [],
  matchedQuestionKeys = [],
} = {}) {
  const matchedKeys = new Set(matchedQuestionKeys);
  const previousCreated = new Map();
  for (const question of existingQuestions) {
    if (question.status !== "created") continue;
    const key = question.question_key || questionKey(question.question_ref, question.question_text, question.page_number);
    previousCreated.set(key, question);
    if (question.question_text) previousCreated.set(`text:${normalize(question.question_text)}`, question);
  }
  const deduped = new Map();

  (Array.isArray(candidates) ? candidates : []).forEach((candidate, index) => {
    const questionText = String(candidate?.question_text || candidate?.question || "").trim().slice(0, 1000);
    if (!questionText) return;

    const questionRef = String(candidate?.question_ref || "").trim().slice(0, 120);
    const page = Number(candidate?.page_number);
    const pageNumber = Number.isInteger(page) && page > 0 ? page : null;
    const key = questionKey(questionRef, questionText, pageNumber, index);
    if (matchedKeys.has(key)) return;
    if (deduped.has(key)) return;
    const previous = previousCreated.get(key) || previousCreated.get(`text:${normalize(questionText)}`);
    deduped.set(key, {
      exam_id: examId,
      material_id: materialId,
      question_key: key,
      question_ref: questionRef,
      page_number: pageNumber,
      question_text: questionText,
      evidence: String(candidate?.evidence || "").trim().slice(0, 1000),
      status: previous ? "created" : "pending",
      ...(previous?.created_topic_id ? { created_topic_id: previous.created_topic_id } : {}),
    });
  });

  return [...deduped.values()];
}

export function aggregateAcceptedQuestionMatches(records) {
  const counted = new Set();
  const counts = {};
  for (const record of Array.isArray(records) ? records : []) {
    if (!["accepted", "auto_accepted"].includes(record?.review_status)) continue;
    if (!record?.question_key || !record?.topic_id) continue;
    const pair = `${record.question_key}\u0000${record.topic_id}`;
    if (counted.has(pair)) continue;
    counted.add(pair);
    counts[record.topic_id] = (counts[record.topic_id] || 0) + 1;
  }
  return counts;
}

export function buildPaperCountRows(records, { examId, materialId } = {}) {
  const counts = aggregateAcceptedQuestionMatches(records);
  return Object.entries(counts).map(([topic_id, count]) => ({
    exam_id: examId,
    topic_id,
    material_id: materialId,
    count,
  }));
}

export function deriveTopicFrequencyUpdates(topics, paperCounts) {
  const sumByTopic = {};
  for (const count of Array.isArray(paperCounts) ? paperCounts : []) {
    sumByTopic[count.topic_id] = (sumByTopic[count.topic_id] || 0) + (Number(count.count) || 0);
  }
  return (Array.isArray(topics) ? topics : [])
    .filter((topic) => !topic.is_heading && !topic.frequency_manual)
    .flatMap((topic) => {
      const frequency = sumByTopic[topic.id] || 0;
      return (Number(topic.frequency) || 0) === frequency ? [] : [{ id: topic.id, frequency }];
    });
}

import test from "node:test";
import assert from "node:assert/strict";
import {
  PAST_PAPER_MATCH_THRESHOLD,
  aggregateAcceptedQuestionMatches,
  buildPaperCountRows,
  deriveTopicFrequencyUpdates,
  prepareQuestionTopicMatches,
  prepareUnmatchedQuestions,
  questionKey,
} from "./past-paper-matches.js";
import {
  buildHeadingMergePlan,
  createManualTopicMatch,
  groupTopicsByHeading,
} from "./topic-categorization.js";

test("uses a stable question reference and an explicit fallback key", () => {
  assert.equal(questionKey(" Question 2 (b) ", "A question", 4), "2(b)");
  assert.equal(questionKey("Q2(b)", "A question", 4), "2(b)");
  assert.equal(questionKey("", "  Explain   the finding ", 4), "p4:explain the finding");
});

test("auto-accepts confident matches and queues uncertain matches", () => {
  const matches = prepareQuestionTopicMatches(
    [
      { question_ref: "Q1(a)", page_number: 2, question_text: "Explain the pathway", topic_id: "topic-1", confidence: 0.85, evidence: "asks for pathway" },
      { question_ref: "Q2", question_text: "Describe the finding", topic_id: "topic-1", confidence: 0.84 },
      { question_ref: "Q3", question_text: "Identify the finding", topic_id: "topic-1", confidence: 0.99 },
      { question_ref: "Q4", question_text: "Compare the findings", topic_id: "topic-1", page_number: 4, confidence: 0.99, evidence: "directly asks for comparison" },
    ],
    { examId: "exam-1", materialId: "paper-1", validTopicIds: ["topic-1"] }
  );

  assert.equal(PAST_PAPER_MATCH_THRESHOLD, 0.85);
  assert.deepEqual(matches.map((match) => match.review_status), ["auto_accepted", "pending", "pending", "auto_accepted"]);
});

test("deduplicates matches by question and topic while allowing multiple leaf topics", () => {
  const matches = prepareQuestionTopicMatches(
    [
      { question_ref: "Q1(a)", page_number: 3, question_text: "Explain the pathway", topic_id: "topic-1", confidence: 0.9, evidence: "directly asks for pathway" },
      { question_ref: "Q1(a)", page_number: 3, question_text: "Explain the pathway", topic_id: "topic-1", confidence: 0.8, evidence: "directly asks for pathway" },
      { question_ref: "Q1(a)", page_number: 3, question_text: "Explain the pathway", topic_id: "topic-2", confidence: 0.9, evidence: "directly asks for pathway" },
      { question_ref: "Q2", question_text: "Not a valid topic", topic_id: "unknown", confidence: 1 },
    ],
    { examId: "exam-1", materialId: "paper-1", validTopicIds: ["topic-1", "topic-2"] }
  );
  const counts = aggregateAcceptedQuestionMatches([...matches, matches[0]]);

  assert.equal(matches.length, 2);
  assert.deepEqual(counts, { "topic-1": 1, "topic-2": 1 });
});

test("reprocessing preserves user decisions and unmatched topic creation state", () => {
  const existingMatches = [
    { question_key: "1", topic_id: "topic-1", review_status: "rejected" },
    { question_key: "2", topic_id: "topic-1", review_status: "accepted" },
  ];
  const matches = prepareQuestionTopicMatches(
    [
      { question_ref: "Q1", question_text: "Question one", topic_id: "topic-1", confidence: 0.99 },
      { question_ref: "Q2", question_text: "Question two", topic_id: "topic-1", confidence: 0.2 },
    ],
    { examId: "exam-1", materialId: "paper-1", validTopicIds: ["topic-1"], existingMatches }
  );
  const unmatched = prepareUnmatchedQuestions(
    [{ question_ref: "Q3", question_text: "Unmatched", page_number: 3 }],
    {
      examId: "exam-1",
      materialId: "paper-1",
      existingQuestions: [{ question_text: "Unmatched", status: "created", created_topic_id: "topic-2" }],
    }
  );

  assert.deepEqual(matches.map((match) => match.review_status), ["rejected", "accepted"]);
  assert.equal(unmatched[0].status, "created");
  assert.equal(unmatched[0].created_topic_id, "topic-2");
});

test("reprocessing keeps manual assignments and their evidence when model output changes or omits them", () => {
  const existing = {
    exam_id: "exam-1",
    material_id: "paper-1",
    question_key: "1(a)",
    question_ref: "Q1(a)",
    page_number: 2,
    question_text: "Paraphrased question",
    topic_id: "topic-1",
    evidence: "Manually assigned to this topic by the user.",
    confidence: 1,
    match_source: "manual",
    review_status: "accepted",
  };
  const matches = prepareQuestionTopicMatches(
    [{ question_ref: "Q1(a)", page_number: 2, question_text: "Changed model wording", topic_id: "topic-1", confidence: 0.4, evidence: "Model evidence" }],
    {
      examId: "exam-1",
      materialId: "paper-1",
      validTopicIds: ["topic-1"],
      existingMatches: [existing],
    }
  );

  assert.equal(matches.length, 1);
  assert.equal(matches[0].review_status, "accepted");
  assert.equal(matches[0].match_source, "manual");
  assert.equal(matches[0].confidence, 1);
  assert.equal(matches[0].evidence, existing.evidence);
  assert.equal(matches[0].question_text, existing.question_text);

  const withoutModelMatch = prepareQuestionTopicMatches([], {
    examId: "exam-1",
    materialId: "paper-1",
    validTopicIds: ["topic-1"],
    existingMatches: [existing],
  });
  assert.equal(withoutModelMatch.length, 1);
  assert.equal(withoutModelMatch[0].match_source, "manual");
  assert.equal(withoutModelMatch[0].review_status, "accepted");
});

test("paper count rows count unique accepted question/topic pairs only", () => {
  const rows = buildPaperCountRows(
    [
      { question_key: "q1", topic_id: "topic-1", review_status: "auto_accepted" },
      { question_key: "q1", topic_id: "topic-1", review_status: "accepted" },
      { question_key: "q2", topic_id: "topic-1", review_status: "pending" },
      { question_key: "q1", topic_id: "topic-2", review_status: "accepted" },
    ],
    { examId: "exam-1", materialId: "paper-1" }
  );

  assert.deepEqual(rows, [
    { exam_id: "exam-1", topic_id: "topic-1", material_id: "paper-1", count: 1 },
    { exam_id: "exam-1", topic_id: "topic-2", material_id: "paper-1", count: 1 },
  ]);
});

test("does not keep contradictory unmatched entries for questions with a topic match", () => {
  const matches = prepareQuestionTopicMatches(
    [{ question_ref: "Q1(a)", page_number: 3, question_text: "Explain the pathway", topic_id: "topic-1", confidence: 0.9, evidence: "directly asks for pathway" }],
    { examId: "exam-1", materialId: "paper-1", validTopicIds: ["topic-1"] }
  );
  const unmatched = prepareUnmatchedQuestions(
    [{ question_ref: "Q1(a)", question_text: "Explain the pathway" }, { question_ref: "Q2", question_text: "No match" }],
    { examId: "exam-1", materialId: "paper-1", matchedQuestionKeys: matches.map((match) => match.question_key) }
  );

  assert.deepEqual(unmatched.map((question) => question.question_ref), ["Q2"]);
});

test("recalculates automatic frequencies without changing manual overrides", () => {
  const updates = deriveTopicFrequencyUpdates(
    [
      { id: "automatic", frequency: 1 },
      { id: "manual", frequency: 12, frequency_manual: true },
      { id: "heading", frequency: 5, is_heading: true },
    ],
    [
      { topic_id: "automatic", count: 2 },
      { topic_id: "manual", count: 7 },
    ]
  );

  assert.deepEqual(updates, [{ id: "automatic", frequency: 2 }]);
});

test("manual assignment creates an accepted question-to-leaf-topic match", () => {
  const match = createManualTopicMatch(
    {
      id: "unmatched-1",
      exam_id: "exam-1",
      material_id: "paper-1",
      question_ref: "Q2(b)",
      page_number: 4,
      question_text: "Paraphrased question text",
    },
    { id: "topic-1", exam_id: "exam-1", is_heading: false }
  );
  assert.equal(match.question_key, "2(b)");
  assert.equal(match.review_status, "accepted");
  assert.equal(match.topic_id, "topic-1");
  assert.equal(match.page_number, 4);
});

test("manual assignment rejects headings and topics from another exam", () => {
  const question = { id: "u", exam_id: "exam-1", material_id: "paper-1", question_text: "Question" };
  assert.throws(() => createManualTopicMatch(question, { id: "heading", exam_id: "exam-1", is_heading: true }));
  assert.throws(() => createManualTopicMatch(question, { id: "topic", exam_id: "exam-2", is_heading: false }));
});

test("topic assignment groups leaf topics under collapsed-ready headings", () => {
  const grouped = groupTopicsByHeading([
    { id: "heading-1", exam_id: "exam-1", title: "Respiratory", is_heading: true },
    { id: "topic-1", exam_id: "exam-1", title: "Asthma", parent_id: "heading-1", is_heading: false },
    { id: "orphan", exam_id: "exam-1", title: "General", is_heading: false },
  ]);
  assert.deepEqual(grouped.headings[0].children.map((topic) => topic.id), ["topic-1"]);
  assert.deepEqual(grouped.ungrouped.map((topic) => topic.id), ["orphan"]);
});

test("heading merge moves leaf topics and allows empty source headings", () => {
  const topics = [
    { id: "source", exam_id: "exam-1", is_heading: true },
    { id: "target", exam_id: "exam-1", is_heading: true },
    { id: "child", exam_id: "exam-1", parent_id: "source", is_heading: false },
  ];
  assert.deepEqual(buildHeadingMergePlan(topics, "source", "target").updates, [{ id: "child", parent_id: "target" }]);
  assert.deepEqual(buildHeadingMergePlan(topics.filter((topic) => topic.id !== "child"), "source", "target").updates, []);
  assert.throws(() => buildHeadingMergePlan(topics, "source", "source"));
  assert.throws(() => buildHeadingMergePlan(topics, "source", "child"));
  assert.throws(() => buildHeadingMergePlan([
    ...topics,
    { id: "nested-heading", exam_id: "exam-1", parent_id: "source", is_heading: true },
  ], "source", "target"));
  assert.throws(() => buildHeadingMergePlan([
    ...topics,
    { id: "nested-source", exam_id: "exam-1", parent_id: "target", is_heading: true },
  ], "nested-source", "target"));
  assert.throws(() => buildHeadingMergePlan([
    ...topics,
    { id: "other-exam", exam_id: "exam-2", is_heading: true },
  ], "source", "other-exam"));
});

test("illustrates the M18 paper extraction and question-frequency semantics", () => {
  const sourceMaterialId = "m18-medicine-saq-mcq";
  const topicIds = ["illustrative-electrolytes", "illustrative-respiratory", "illustrative-endocrine"];
  // The source paper contains these question/subpart references. Wording,
  // topic labels, matches, evidence, and confidence values below are illustrative,
  // not results from an app extraction.
  const sourceCandidates = [
    {
      question_ref: "Q.1(a)",
      page_number: 36,
      question_text: "Illustrative paraphrase: explain the cause of the laboratory abnormality.",
      topic_id: "illustrative-electrolytes",
      confidence: 0.94,
      evidence: "Illustrative: the subpart explicitly asks for a biochemical explanation.",
    },
    {
      question_ref: "Q.1(a)",
      page_number: 36,
      question_text: "Illustrative paraphrase: explain the cause of the laboratory abnormality.",
      topic_id: "illustrative-respiratory",
      confidence: 0.91,
      evidence: "Illustrative: a second topic is linked to the same clinical scenario.",
    },
    {
      question_ref: "Q.2(c)",
      page_number: 36,
      question_text: "Illustrative paraphrase: propose changes to ongoing therapy.",
      topic_id: "illustrative-respiratory",
      confidence: 0.9,
      evidence: "Illustrative: the subpart requests treatment adjustments.",
    },
    {
      question_ref: "Q.11(d)",
      page_number: 38,
      question_text: "Illustrative paraphrase: choose the first investigation and justify it.",
      topic_id: "illustrative-endocrine",
      confidence: 0.7,
      evidence: "Illustrative: the question asks for an initial investigation.",
    },
  ];
  const sourceMatches = prepareQuestionTopicMatches(sourceCandidates, {
    examId: "exam-1",
    materialId: sourceMaterialId,
    validTopicIds: topicIds,
  });

  assert.deepEqual(sourceMatches.map((match) => match.review_status), [
    "auto_accepted",
    "auto_accepted",
    "auto_accepted",
    "pending",
  ]);
  assert.deepEqual(aggregateAcceptedQuestionMatches(sourceMatches), {
    "illustrative-electrolytes": 1,
    "illustrative-respiratory": 2,
  });

  // A second synthetic paper demonstrates that frequency is question/topic
  // appearances, while distinct paper coverage is a separate measurement.
  const otherPaperMatches = prepareQuestionTopicMatches(
    [{
      question_ref: "Q1(b)",
      page_number: 1,
      question_text: "Synthetic second-paper example, not from the source PDF.",
      topic_id: "illustrative-electrolytes",
      confidence: 0.9,
      evidence: "Synthetic example evidence.",
    }],
    { examId: "exam-1", materialId: "illustrative-second-paper", validTopicIds: topicIds }
  );
  const allMatches = [...sourceMatches, ...otherPaperMatches];
  const paperCountRows = [
    ...buildPaperCountRows(sourceMatches, { examId: "exam-1", materialId: sourceMaterialId }),
    ...buildPaperCountRows(otherPaperMatches, { examId: "exam-1", materialId: "illustrative-second-paper" }),
  ];
  const totalByTopic = Object.fromEntries(
    topicIds.map((topicId) => [
      topicId,
      paperCountRows
        .filter((row) => row.topic_id === topicId)
        .reduce((sum, row) => sum + row.count, 0),
    ])
  );
  const papersByTopic = Object.fromEntries(
    topicIds.map((topicId) => [
      topicId,
      new Set(allMatches
        .filter((match) =>
          match.topic_id === topicId &&
          ["accepted", "auto_accepted"].includes(match.review_status)
        )
        .map((match) => match.material_id)).size,
    ])
  );

  assert.deepEqual(totalByTopic, {
    "illustrative-electrolytes": 2,
    "illustrative-respiratory": 2,
    "illustrative-endocrine": 0,
  });
  assert.deepEqual(papersByTopic, {
    "illustrative-electrolytes": 2,
    "illustrative-respiratory": 1,
    "illustrative-endocrine": 0,
  });
  assert.equal(new Set(allMatches.map((match) => match.material_id)).size, 2);

  const acceptedLowConfidence = prepareQuestionTopicMatches([sourceCandidates[3]], {
    examId: "exam-1",
    materialId: sourceMaterialId,
    validTopicIds: topicIds,
    existingMatches: [{ ...sourceMatches[3], review_status: "accepted" }],
  });
  assert.deepEqual(aggregateAcceptedQuestionMatches(acceptedLowConfidence), { "illustrative-endocrine": 1 });

  const rerun = prepareQuestionTopicMatches(sourceCandidates, {
    examId: "exam-1",
    materialId: sourceMaterialId,
    validTopicIds: topicIds,
    existingMatches: sourceMatches,
  });
  assert.deepEqual(rerun, sourceMatches);
});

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

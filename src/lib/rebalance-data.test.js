import test from "node:test";
import assert from "node:assert/strict";
import { fetchRebalanceData } from "./rebalance-data.js";

function createEntities(records) {
  const calls = [];
  const entities = Object.fromEntries(
    Object.entries(records).map(([entity, values]) => [
      entity,
      {
        async filter(query) {
          calls.push({ entity, query });
          const [field, condition] = Object.entries(query)[0];
          const ids = condition.$in;
          return values.filter((record) => ids.includes(record[field]));
        },
      },
    ]),
  );
  return { entities, calls };
}

test("fetches and groups rebalance inputs in a fixed three entity calls", async () => {
  const examIds = Array.from({ length: 9 }, (_, index) => `exam-${index + 1}`);
  const exams = examIds.map((id) => ({ id }));
  const topics = examIds.flatMap((exam_id, index) => [
    { id: `topic-${index + 1}`, exam_id },
  ]);
  const scheduledItems = examIds.flatMap((exam_id, index) => [
    { id: `item-${index + 1}`, exam_id, topic_id: `topic-${index + 1}` },
  ]);
  const { entities, calls } = createEntities({ Exam: exams, Topic: topics, ScheduledItem: scheduledItems });

  const result = await fetchRebalanceData(entities, examIds);

  assert.equal(calls.length, 3);
  assert.deepEqual(calls.map(({ entity }) => entity).sort(), ["Exam", "ScheduledItem", "Topic"]);
  assert.deepEqual(calls[0].query, { id: { $in: examIds } });
  assert.deepEqual(calls[1].query, { exam_id: { $in: examIds } });
  assert.deepEqual(calls[2].query, { exam_id: { $in: examIds } });
  assert.equal(result.exams.length, 9);
  assert.equal(result.items.length, 9);
  assert.equal(result.items[0].topic.id, "topic-1");
  assert.equal(result.items[8].topic.id, "topic-9");
});

test("retains requested exam ordering and skips exams with no accessible record", async () => {
  const { entities } = createEntities({
    Exam: [{ id: "second" }, { id: "first" }],
    Topic: [{ id: "topic", exam_id: "first" }],
    ScheduledItem: [{ id: "item", exam_id: "first", topic_id: "topic" }],
  });

  const result = await fetchRebalanceData(entities, ["first", "missing", "second"]);

  assert.deepEqual(result.exams.map(({ id }) => id), ["first", "second"]);
  assert.deepEqual(result.items.map(({ id }) => id), ["item"]);
  assert.equal(result.items[0].topic.id, "topic");
});

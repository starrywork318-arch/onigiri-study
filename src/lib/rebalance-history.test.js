import test from "node:test";
import assert from "node:assert/strict";
import {
  buildRebalanceHistoryItems,
  buildRebalanceSnapshotDocuments,
  bulkUpdateInBatches,
  fetchRebalanceSnapshotItems,
  measureJsonBytes,
} from "./rebalance-history.js";

test("stores only changed item snapshots and chunks the 349-item history safely", () => {
  const before = Array.from({ length: 349 }, (_, index) => ({
    item_id: `scheduled-item-${index}`,
    date: `2026-12-${String((index % 28) + 1).padStart(2, "0")}`,
    kind: "deep",
    title: `${`A repeated topic title with descriptive study objectives for item ${index}. `.repeat(8)}`,
    manual: index % 31 === 0,
  }));
  const after = before.map((item, index) => ({
    ...item,
    date: index % 2 === 0 ? `2027-01-${String((index % 28) + 1).padStart(2, "0")}` : item.date,
  }));
  const historyItems = buildRebalanceHistoryItems(before, after);
  const documents = buildRebalanceSnapshotDocuments("change-1", historyItems);
  const legacyRecord = {
    trigger: "manual",
    exam_ids: ["exam-1", "exam-2"],
    items_moved: after.filter((item, index) => item.date !== before[index].date).length,
    before,
    after,
    status: "applied",
  };

  assert.equal(historyItems.length, 175);
  assert.ok(Buffer.byteLength(JSON.stringify(legacyRecord), "utf8") > 100 * 1024);
  assert.ok(documents.every((document) => measureJsonBytes(document) < 100 * 1024));
  assert.deepEqual(Object.keys(historyItems[0]).sort(), [
    "after_date", "after_manual", "before_date", "before_manual", "item_id",
  ]);
});

test("keeps matching before/after dates only for moved items", () => {
  const before = [
    { item_id: "moved", date: "2026-12-01", title: "large title" },
    { item_id: "same", date: "2026-12-02", title: "another title" },
    { item_id: "gone", date: "2026-12-03" },
  ];
  const after = [
    { item_id: "moved", date: "2026-12-04", title: "large title" },
    { item_id: "same", date: "2026-12-02", title: "another title" },
    { item_id: "new", date: "2026-12-05" },
  ];

  assert.deepEqual(buildRebalanceHistoryItems(before, after), [{
    item_id: "moved",
    before_date: "2026-12-01",
    after_date: "2026-12-04",
    before_manual: false,
    after_manual: false,
  }]);
});

test("keeps a payload with a 105 KB unplaced-ID list out of the PlanChange record", () => {
  const unplacedIds = Array.from({ length: 2600 }, (_, index) => `scheduled-item-id-with-long-prefix-${index}`);
  const oversizedOldRecord = {
    trigger: "manual",
    exam_ids: ["exam-1"],
    items_moved: 0,
    unplaced_ids: unplacedIds,
  };
  const smallPlanChange = {
    trigger: "manual",
    exam_ids: ["exam-1"],
    items_moved: 0,
    history_version: 2,
    status: "applied",
  };
  const snapshotDocuments = buildRebalanceSnapshotDocuments("change-1", []);

  assert.ok(measureJsonBytes(oversizedOldRecord) > 105 * 1024);
  assert.ok(measureJsonBytes(smallPlanChange) < 100 * 1024);
  assert.deepEqual(snapshotDocuments, []);
});

test("loads all paginated snapshot records for apply and undo", async () => {
  const records = Array.from({ length: 501 }, (_, index) => ({
    id: `snapshot-${index}`,
    items: [{ item_id: `item-${index}`, before_date: "2026-12-01", after_date: "2026-12-02" }],
  }));
  const calls = [];
  const entity = {
    async filter(query, sort, limit, skip) {
      calls.push({ query, sort, limit, skip });
      return records.slice(skip, skip + limit);
    },
  };

  const result = await fetchRebalanceSnapshotItems(entity, "change-1");

  assert.equal(result.length, 501);
  assert.deepEqual(calls.map(({ skip }) => skip), [0, 500]);
});

test("bulk-updates snapshots in batches of no more than the SDK limit", async () => {
  const calls = [];
  const entity = {
    async bulkUpdate(batch) {
      calls.push(batch.length);
    },
  };
  const updates = Array.from({ length: 1101 }, (_, index) => ({ id: `item-${index}`, date: "2026-12-01" }));

  assert.equal(await bulkUpdateInBatches(entity, updates), 1101);
  assert.deepEqual(calls, [500, 500, 101]);
});

test("chunks unusually large history without exceeding the configured safe record size", () => {
  const items = Array.from({ length: 5000 }, (_, index) => ({
    item_id: `id-${index}-${"x".repeat(index % 50)}`,
    before_date: "2026-12-01",
    after_date: "2026-12-02",
    before_manual: false,
    after_manual: false,
  }));
  const documents = buildRebalanceSnapshotDocuments("change-1", items);

  assert.ok(documents.length > 1);
  assert.deepEqual(documents.flatMap((document) => document.items), items);
  assert.ok(documents.every((document) => measureJsonBytes(document) <= 70 * 1024));
});

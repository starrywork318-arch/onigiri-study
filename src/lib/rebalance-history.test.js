import test from "node:test";
import assert from "node:assert/strict";
import { buildRebalanceHistory } from "./rebalance-history.js";

test("stores only changed item IDs and dates for a 349-item rebalance", () => {
  const before = Array.from({ length: 349 }, (_, index) => ({
    item_id: `scheduled-item-${index}`,
    date: `2026-12-${String((index % 28) + 1).padStart(2, "0")}`,
    kind: "deep",
    title: `${`A repeated topic title with descriptive study objectives for item ${index}. `.repeat(8)}`,
  }));
  const after = before.map((item, index) => ({
    ...item,
    date: index % 2 === 0 ? `2027-01-${String((index % 28) + 1).padStart(2, "0")}` : item.date,
  }));
  const history = buildRebalanceHistory(before, after);
  const record = {
    trigger: "manual",
    exam_ids: ["exam-1", "exam-2"],
    items_moved: history.after.length,
    ...history,
    status: "applied",
  };
  const legacyRecord = {
    trigger: "manual",
    exam_ids: ["exam-1", "exam-2"],
    items_moved: after.filter((item, index) => item.date !== before[index].date).length,
    before,
    after,
    status: "applied",
  };

  assert.equal(record.items_moved, 175);
  assert.ok(Buffer.byteLength(JSON.stringify(legacyRecord), "utf8") > 100 * 1024);
  assert.ok(Buffer.byteLength(JSON.stringify(record), "utf8") < 100 * 1024);
  assert.deepEqual(Object.keys(record.before[0]).sort(), ["date", "item_id"]);
  assert.deepEqual(Object.keys(record.after[0]).sort(), ["date", "item_id"]);
  const applyUpdates = record.after.map(({ item_id, date }) => ({ id: item_id, date }));
  const undoUpdates = record.before.map(({ item_id, date }) => ({ id: item_id, date }));
  assert.equal(applyUpdates.length, record.items_moved);
  assert.equal(undoUpdates.length, record.items_moved);
  assert.deepEqual(applyUpdates[0], { id: "scheduled-item-0", date: "2027-01-01" });
  assert.deepEqual(undoUpdates[0], { id: "scheduled-item-0", date: "2026-12-01" });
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

  assert.deepEqual(buildRebalanceHistory(before, after), {
    before: [{ item_id: "moved", date: "2026-12-01" }],
    after: [{ item_id: "moved", date: "2026-12-04" }],
  });
});

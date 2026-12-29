import test from "node:test";
import assert from "node:assert/strict";
import {
  buildManualAssignmentImpacts,
  buildRebalanceApplyUpdates,
  buildRebalanceUndoUpdates,
  prepareManualRebalance,
} from "./manual-rebalance.js";
import { measureJsonBytes } from "./rebalance-history.js";

const exam = { id: "exam-1", exam_date: "2027-01-05" };
const eligibleDatesByExam = {
  [exam.id]: {
    dates: ["2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04"]
      .map((date) => ({ date, cap: 100 })),
  },
};
const item = { id: "item-1", exam_id: "exam-1", kind: "must", date: "2026-12-29", status: "pending" };

test("manual assignments are stored compactly and apply/undo snapshots retain manual state", () => {
  const change = { id: "change-1", exam_ids: [exam.id], items_moved: 0 };
  const result = prepareManualRebalance({
    change,
    items: [item],
    assignments: [{ itemId: item.id, date: "2026-12-30" }],
    eligibleDatesByExam,
    unplacedIds: new Set([item.id]),
    existingHistory: [],
  });

  assert.deepEqual(result.updates, [{ id: item.id, date: "2026-12-30", manual: true }]);
  assert.deepEqual(result.newHistory, [{
    item_id: item.id,
    before_date: item.date,
    after_date: "2026-12-30",
    before_manual: false,
    after_manual: true,
  }]);
  assert.deepEqual(buildRebalanceUndoUpdates(result.newHistory), [{ id: item.id, date: item.date, manual: false }]);
  assert.deepEqual(buildRebalanceApplyUpdates(result.newHistory), [{ id: item.id, date: "2026-12-30", manual: true }]);
});

test("rejects invalid, duplicate, completed, and non-preview assignments", () => {
  const change = { exam_ids: [exam.id] };
  const prepare = (assignments, items = [item], unplacedIds = new Set([item.id])) => prepareManualRebalance({
    change, items, assignments, eligibleDatesByExam, unplacedIds, existingHistory: [],
  });

  assert.throws(() => prepare([{ itemId: item.id, date: "2027-01-05" }]), /available study date/);
  assert.throws(() => prepare([
    { itemId: item.id, date: "2026-12-30" },
    { itemId: item.id, date: "2026-12-31" },
  ]), /one date/);
  assert.throws(() => prepare([{ itemId: "other", date: "2026-12-30" }]), /not part/);
  assert.throws(() => prepare([{ itemId: item.id, date: "2026-12-30" }], [{ ...item, status: "done" }]), /completed/);
});

test("warns when a selected date exceeds capacity but leaves the choice available", () => {
  const impacts = buildManualAssignmentImpacts({
    assignments: [{ itemId: item.id, date: "2026-12-30" }],
    items: [item],
    eligibleDatesByExam,
    baselineLoads: { "2026-12-30": 90 },
    minutesByKind: { must: 25 },
  });
  assert.deepEqual(impacts.get(item.id), { loadAfter: 115, capacity: 100, overCapacity: true });
});

test("keeps 349 manual assignments in snapshot documents below the record limit", () => {
  const items = Array.from({ length: 349 }, (_, index) => ({
    id: `scheduled-item-${index}`,
    exam_id: exam.id,
    kind: "must",
    date: "2026-12-29",
    status: "pending",
  }));
  const eligibleDates = ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04"];
  const assignments = items.map((scheduledItem, index) => ({
    itemId: scheduledItem.id,
    date: eligibleDates[index % eligibleDates.length],
  }));
  const change = {
    id: "change-349",
    exam_ids: [exam.id],
    items_moved: 0,
  };
  const result = prepareManualRebalance({
    change,
    items,
    assignments,
    eligibleDatesByExam,
    unplacedIds: new Set(items.map(({ id }) => id)),
    existingHistory: [],
  });

  assert.equal(result.manualCount, 349);
  assert.ok(measureJsonBytes({ ...change, history_version: 2 }) < 100 * 1024);
  assert.ok(result.newHistory.reduce((size, entry) => size + measureJsonBytes(entry), 0) > 0);
  assert.equal(result.updates.length, 349);
});

test("manual assignment retries are idempotent when the compact snapshot already exists", () => {
  const snapshot = {
    item_id: item.id,
    before_date: item.date,
    after_date: "2026-12-30",
    before_manual: false,
    after_manual: true,
  };
  const result = prepareManualRebalance({
    change: { exam_ids: [exam.id] },
    items: [{ ...item, date: "2026-12-30", manual: true }],
    assignments: [{ itemId: item.id, date: "2026-12-30" }],
    eligibleDatesByExam,
    unplacedIds: new Set([item.id]),
    existingHistory: [snapshot],
  });
  assert.deepEqual(result.newHistory, []);
  assert.deepEqual(result.updates, [{ id: item.id, date: "2026-12-30", manual: true }]);
});

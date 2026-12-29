import test from "node:test";
import assert from "node:assert/strict";
import {
  buildManualAssignmentImpacts,
  buildRebalanceUndoUpdates,
  measurePlanChangeBytes,
  prepareManualRebalance,
} from "./manual-rebalance.js";

const exam = { id: "exam-1", exam_date: "2027-01-05" };
const eligibleDatesByExam = {
  [exam.id]: {
    dates: ["2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04"]
      .map((date) => ({ date, cap: 100 })),
  },
};
const item = { id: "item-1", exam_id: "exam-1", kind: "must", date: "2026-12-29", status: "pending" };

test("manual assignments are stored compactly and apply/undo snapshots retain manual state", () => {
  const change = { id: "change-1", exam_ids: [exam.id], before: [], after: [], unplaced_ids: [item.id], items_moved: 0 };
  const result = prepareManualRebalance({
    change,
    items: [item],
    assignments: [{ itemId: item.id, date: "2026-12-30" }],
    eligibleDatesByExam,
  });

  assert.deepEqual(result.updates, [{ id: item.id, date: "2026-12-30", manual: true }]);
  assert.deepEqual(result.record.before, [{ item_id: item.id, date: item.date, manual: false }]);
  assert.deepEqual(result.record.after, [{ item_id: item.id, date: "2026-12-30", manual: true }]);
  assert.deepEqual(
    buildRebalanceUndoUpdates(result.record.before),
    [{ id: item.id, date: item.date, manual: false }],
  );
  assert.deepEqual(result.updates[0], {
    id: result.record.after[0].item_id,
    date: result.record.after[0].date,
    manual: result.record.after[0].manual,
  });
});

test("rejects invalid, duplicate, completed, and non-preview assignments", () => {
  const change = { exam_ids: [exam.id], before: [], after: [], unplaced_ids: [item.id] };
  const prepare = (assignments, items = [item]) => prepareManualRebalance({
    change, items, assignments, eligibleDatesByExam,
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

test("measures compact PlanChange bytes", () => {
  const payload = { trigger: "manual", before: [], after: [], unplaced_ids: [item.id] };
  assert.equal(measurePlanChangeBytes(payload), Buffer.byteLength(JSON.stringify(payload)));
});

test("keeps a 349-session manually assigned history below the stored record limit", () => {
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
    before: [],
    after: [],
    unplaced_ids: items.map(({ id }) => id),
    items_moved: 0,
  };
  const result = prepareManualRebalance({
    change,
    items,
    assignments,
    eligibleDatesByExam,
  });

  assert.equal(result.manualCount, 349);
  assert.ok(measurePlanChangeBytes(result.record) < 100 * 1024);
  assert.equal(result.updates.length, 349);
});

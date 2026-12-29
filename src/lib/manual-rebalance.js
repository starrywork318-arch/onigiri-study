const MAX_PLAN_CHANGE_BYTES = 90 * 1024;

export function measurePlanChangeBytes(change) {
  return new TextEncoder().encode(JSON.stringify(change)).length;
}

export function assertPlanChangeFits(change) {
  if (measurePlanChangeBytes(change) > MAX_PLAN_CHANGE_BYTES) {
    throw new Error("This rebalance exceeds the PlanChange record size limit. Apply fewer sessions at a time.");
  }
}

export function buildRebalanceUndoUpdates(before) {
  return (before || []).map((item) => ({
    id: item.item_id,
    date: item.date,
    ...(typeof item.manual === "boolean" ? { manual: item.manual } : {}),
  }));
}

export function buildManualAssignmentImpacts({ assignments, items, eligibleDatesByExam, baselineLoads, minutesByKind }) {
  const itemById = new Map(items.map((item) => [item.id, item]));
  const assignedLoads = new Map();
  for (const assignment of assignments) {
    const item = itemById.get(assignment.itemId);
    const eligible = eligibleDatesByExam[item?.exam_id]?.dates?.some((entry) => entry.date === assignment.date);
    if (item && eligible) {
      assignedLoads.set(assignment.date, (assignedLoads.get(assignment.date) || 0) + (minutesByKind[item.kind] || 0));
    }
  }

  const impacts = new Map();
  for (const assignment of assignments) {
    const item = itemById.get(assignment.itemId);
    const day = eligibleDatesByExam[item?.exam_id]?.dates?.find((entry) => entry.date === assignment.date);
    if (!item || !day) continue;
    const loadAfter = (baselineLoads[assignment.date] || 0) + (assignedLoads.get(assignment.date) || 0);
    impacts.set(assignment.itemId, { loadAfter, capacity: day.cap, overCapacity: loadAfter > day.cap });
  }
  return impacts;
}

export function prepareManualRebalance({ change, items, assignments, eligibleDatesByExam }) {
  if (!Array.isArray(assignments) || !assignments.length) {
    return {
      record: change,
      updates: (change.after || []).map(({ item_id, date }) => ({ id: item_id, date })),
      manualCount: 0,
    };
  }

  const unplacedIds = new Set(Array.isArray(change.unplaced_ids) ? change.unplaced_ids : []);
  const itemById = new Map(items.map((item) => [item.id, item]));
  const seen = new Set();
  const before = [...(change.before || [])];
  const after = [...(change.after || [])];
  const beforeIds = new Set(before.map((item) => item.item_id));
  const afterIds = new Set(after.map((item) => item.item_id));
  const afterById = new Map(after.map((item) => [item.item_id, item]));
  const manualUpdates = [];
  let manuallyMoved = 0;

  for (const assignment of assignments) {
    const { itemId, date } = assignment;
    if (seen.has(itemId)) throw new Error("A session can only be assigned one date.");
    seen.add(itemId);
    if (!unplacedIds.has(itemId)) throw new Error("A selected session is not part of this rebalance preview.");
    const item = itemById.get(itemId);
    if (!item) throw new Error("A selected session is unavailable. Refresh the preview and try again.");
    if (!change.exam_ids?.includes(item.exam_id)) throw new Error("A selected session is outside this rebalance.");
    if (item.status === "done") throw new Error("A completed session cannot be rescheduled.");
    if (!eligibleDatesByExam[item.exam_id]?.dates?.some((day) => day.date === date)) {
      throw new Error("Choose an available study date before the exam.");
    }
    if (beforeIds.has(itemId) || afterIds.has(itemId)) {
      const existing = afterById.get(itemId);
      if (existing?.date === date && existing.manual === true) continue;
      throw new Error("A selected session is already included in the rebalance history.");
    }

    before.push({ item_id: itemId, date: item.date, manual: Boolean(item.manual) });
    after.push({ item_id: itemId, date, manual: true });
    beforeIds.add(itemId);
    afterIds.add(itemId);
    afterById.set(itemId, { item_id: itemId, date, manual: true });
    manualUpdates.push({ id: itemId, date, manual: true });
    if (String(item.date).slice(0, 10) !== date) manuallyMoved += 1;
  }

  const record = {
    ...change,
    before,
    after,
    items_moved: (Number(change.items_moved) || 0) + manuallyMoved,
  };
  assertPlanChangeFits(record);

  const updates = new Map(
    (change.after || []).map(({ item_id, date }) => [item_id, { id: item_id, date }]),
  );
  for (const update of manualUpdates) updates.set(update.id, update);
  return { record, updates: [...updates.values()], manualCount: assignments.length };
}

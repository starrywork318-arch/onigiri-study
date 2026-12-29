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

export function prepareManualRebalance({ change, items, assignments, eligibleDatesByExam, unplacedIds, existingHistory }) {
  const itemById = new Map(items.map((item) => [item.id, item]));
  const historyByItemId = new Map(existingHistory.map((entry) => [entry.item_id, entry]));
  const seen = new Set();
  const newHistory = [];
  const updatesById = new Map(
    existingHistory.map((entry) => [
      entry.item_id,
      {
        id: entry.item_id,
        date: entry.after_date,
        manual: Boolean(entry.after_manual),
      },
    ]),
  );

  for (const assignment of assignments) {
    const { itemId, date } = assignment;
    if (seen.has(itemId)) throw new Error("A session can only be assigned one date.");
    seen.add(itemId);
    if (!unplacedIds.has(itemId)) throw new Error("A selected session is not part of the current unplaced set.");
    const item = itemById.get(itemId);
    if (!item) throw new Error("A selected session is unavailable. Refresh the preview and try again.");
    if (!change.exam_ids?.includes(item.exam_id)) throw new Error("A selected session is outside this rebalance.");
    if (item.status === "done") throw new Error("A completed session cannot be rescheduled.");
    if (!eligibleDatesByExam[item.exam_id]?.dates?.some((day) => day.date === date)) {
      throw new Error("Choose an available study date before the exam.");
    }

    const existing = historyByItemId.get(itemId);
    if (existing) {
      if (existing.after_date !== date || existing.after_manual !== true) {
        throw new Error("A selected session is already included in the rebalance history.");
      }
    } else {
      const snapshot = {
        item_id: itemId,
        before_date: item.date,
        after_date: date,
        before_manual: Boolean(item.manual),
        after_manual: true,
      };
      newHistory.push(snapshot);
      historyByItemId.set(itemId, snapshot);
    }
    updatesById.set(itemId, { id: itemId, date, manual: true });
  }

  const itemsMoved = existingHistory.filter((entry) => entry.before_date !== entry.after_date).length +
    newHistory.filter((entry) => entry.before_date !== entry.after_date).length;
  return {
    newHistory,
    updates: [...updatesById.values()],
    manualCount: assignments.length,
    itemsMoved,
  };
}

export function buildRebalanceApplyUpdates(historyItems) {
  return (historyItems || []).map((item) => ({
    id: item.item_id,
    date: item.after_date,
    manual: Boolean(item.after_manual),
  }));
}

export function buildRebalanceUndoUpdates(historyItems) {
  return (historyItems || []).map((item) => ({
    id: item.item_id,
    date: item.before_date,
    manual: Boolean(item.before_manual),
  }));
}

export function buildRebalanceHistory(before, after) {
  const beforeById = new Map(before.map((item) => [item.item_id, item]));
  const beforeChanges = [];
  const afterChanges = [];

  for (const item of after) {
    const previous = beforeById.get(item.item_id);
    if (!previous || previous.date === item.date) continue;
    beforeChanges.push({ item_id: previous.item_id, date: previous.date });
    afterChanges.push({ item_id: item.item_id, date: item.date });
  }

  return { before: beforeChanges, after: afterChanges };
}

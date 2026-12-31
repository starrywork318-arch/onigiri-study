const MAX_SNAPSHOT_BYTES = 70 * 1024;
export const MAX_BULK_UPDATE_BATCH_SIZE = 500;

export async function bulkUpdateInBatches(entity, updates, batchSize = MAX_BULK_UPDATE_BATCH_SIZE) {
  for (let index = 0; index < updates.length; index += batchSize) {
    await entity.bulkUpdate(updates.slice(index, index + batchSize));
  }
  return updates.length;
}

export function measureJsonBytes(value) {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

export function buildRebalanceHistoryItems(before, after) {
  const beforeById = new Map(before.map((item) => [item.item_id, item]));
  const history = [];

  for (const item of after) {
    const previous = beforeById.get(item.item_id);
    if (!previous || previous.date === item.date) continue;
    history.push({
      item_id: previous.item_id,
      before_date: previous.date,
      after_date: item.date,
      before_manual: Boolean(previous.manual),
      after_manual: Boolean(item.manual),
    });
  }

  return history;
}

export function buildRebalanceSnapshotDocuments(changeId, items, maxBytes = MAX_SNAPSHOT_BYTES) {
  const documents = [];
  let chunk = [];
  const makeDocument = (entries) => ({ change_id: changeId, items: entries });

  for (const item of items) {
    const next = [...chunk, item];
    if (chunk.length && measureJsonBytes(makeDocument(next)) > maxBytes) {
      documents.push(makeDocument(chunk));
      chunk = [item];
    } else {
      chunk = next;
    }
    if (measureJsonBytes(makeDocument(chunk)) > maxBytes) {
      throw new Error("A rebalance history item exceeds the snapshot record size limit.");
    }
  }
  if (chunk.length) documents.push(makeDocument(chunk));
  return documents;
}

export async function fetchRebalanceSnapshotItems(entity, changeId, pageSize = 500) {
  const documents = await fetchRebalanceSnapshotDocuments(entity, changeId, pageSize);
  return documents.flatMap((row) => Array.isArray(row.items) ? row.items : []);
}

export async function fetchRebalanceSnapshotDocuments(entity, changeId, pageSize = 500) {
  const items = [];
  let skip = 0;
  while (true) {
    const page = await entity.filter({ change_id: changeId }, "-created_date", pageSize, skip);
    const rows = Array.isArray(page) ? page : page?.items || [];
    items.push(...rows);
    if (rows.length < pageSize) break;
    skip += rows.length;
  }
  return items;
}

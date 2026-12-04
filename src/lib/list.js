export function asList(result) {
  if (!result) return [];
  if (Array.isArray(result)) return result;
  return result.items ?? [];
}
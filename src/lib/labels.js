// Catalog of every renamable label. Each label has a stable internal key and a
// default display name. All logic, saved data and AI prompts use the key; only
// the display name is ever overridden. Groups exist only to detect duplicate
// names within a set that must stay distinguishable (e.g. the four familiarity
// levels).

export const LABEL_GROUPS = [
  {
    id: "nav",
    label: "Navigation",
    items: [
      { key: "nav.today", default: "Today" },
      { key: "nav.season", default: "Season" },
      { key: "nav.exams", default: "Exams" },
      { key: "nav.progress", default: "Progress" },
      { key: "nav.gadget", default: "Gadget" },
    ],
  },
  {
    id: "panel",
    label: "Workspace panels",
    items: [
      { key: "panel.materials", default: "Materials" },
      { key: "panel.extraction_sources", default: "Topic extraction sources" },
      { key: "panel.plan_changes", default: "Plan changes" },
      { key: "panel.notes", default: "Notes (reference only)" },
      { key: "panel.past_papers", default: "Past papers" },
      { key: "panel.unmatched", default: "Unmatched questions" },
      { key: "panel.instructions", default: "How sources work" },
    ],
  },
  {
    id: "section",
    label: "Section headings",
    items: [
      { key: "section.recheck", default: "Re-verify today" },
      { key: "section.must", default: "Must study" },
      { key: "section.optional", default: "Optional" },
      { key: "section.completed", default: "Completed" },
      { key: "section.missed", default: "Missed" },
    ],
  },
  {
    id: "fam",
    label: "Familiarity levels",
    items: [
      { key: "fam.unknown", default: "Unknown" },
      { key: "fam.teach", default: "Can teach it" },
      { key: "fam.recall", default: "Can recall it" },
      { key: "fam.skimmed", default: "Skimmed only" },
      { key: "fam.never", default: "Never heard of it" },
    ],
  },
  {
    id: "method",
    label: "Verification methods",
    items: [
      { key: "method.teach", default: "Teach it" },
      { key: "method.recall", default: "40 questions" },
      { key: "method.skim", default: "Last revised" },
    ],
  },
  {
    id: "gadget",
    label: "Gadget",
    items: [
      { key: "gadget.title", default: "Keep today’s block in sight" },
      { key: "gadget.eyebrow", default: "Daily gadget" },
    ],
  },
];

const FLAT = new Map();
const BY_GROUP = new Map();
for (const g of LABEL_GROUPS) {
  BY_GROUP.set(g.id, []);
  for (const it of g.items) {
    FLAT.set(it.key, { default: it.default, group: g.id });
    BY_GROUP.get(g.id).push(it.key);
  }
}

export function getDefault(key) {
  return FLAT.get(key)?.default ?? String(key);
}

export function groupOf(key) {
  return FLAT.get(key)?.group ?? null;
}

export function keysInGroup(group) {
  return BY_GROUP.get(group) || [];
}

export function allKeys() {
  return [...FLAT.keys()];
}

export function resolveName(key, overrides) {
  const v = overrides?.[key];
  return v && String(v).trim() ? v : getDefault(key);
}

// Validate a proposed display name for a key against the current overrides.
// Returns { ok, reset?, value?, error? }. A blank name resets to default.
export function validateName(key, name, overrides) {
  const trimmed = String(name ?? "").trim();
  if (!trimmed) return { ok: true, reset: true };
  const chars = [...trimmed];
  if (chars.length > 30) return { ok: false, error: "Use 30 characters or fewer." };
  const group = groupOf(key);
  if (group) {
    const others = keysInGroup(group).filter((k) => k !== key);
    const lower = trimmed.toLowerCase();
    for (const k of others) {
      if (resolveName(k, overrides).trim().toLowerCase() === lower) {
        return { ok: false, error: `That name is already used by another label in this group.` };
      }
    }
  }
  return { ok: true, value: trimmed };
}
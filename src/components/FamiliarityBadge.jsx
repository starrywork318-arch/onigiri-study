const STYLES = {
  teach: "border-emerald-200 bg-emerald-50 text-emerald-800",
  recall: "border-sky-200 bg-sky-50 text-sky-800",
  skimmed: "border-amber-200 bg-amber-50 text-amber-800",
  never: "border-rose-200 bg-rose-50 text-rose-800",
};

const LABELS = {
  teach: "Can teach it",
  recall: "Can recall it",
  skimmed: "Skimmed only",
  never: "Never heard of it",
};

export default function FamiliarityBadge({ level, className = "" }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-medium tracking-wide ${
        STYLES[level] || STYLES.never
      } ${className}`}
    >
      {LABELS[level] || LABELS.never}
    </span>
  );
}

export { LABELS as FAMILIARITY_LABELS };
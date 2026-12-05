import { useLabels } from "@/lib/LabelsContext";

const STYLES = {
  unknown: "border-slate-200 bg-slate-50 text-slate-600",
  teach: "border-emerald-200 bg-emerald-50 text-emerald-800",
  recall: "border-sky-200 bg-sky-50 text-sky-800",
  skimmed: "border-amber-200 bg-amber-50 text-amber-800",
  never: "border-rose-200 bg-rose-50 text-rose-800",
};

// Default names kept for any consumer that imports the map directly; the badge
// itself renders the user's display name via useLabels.
const LABELS = {
  unknown: "Unknown",
  teach: "Can teach it",
  recall: "Can recall it",
  skimmed: "Skimmed only",
  never: "Never heard of it",
};

export default function FamiliarityBadge({ level, className = "" }) {
  const { t } = useLabels();
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-medium tracking-wide ${
        STYLES[level] || STYLES.unknown
      } ${className}`}
      title={LABELS[level] && t(`fam.${level}`) !== LABELS[level] ? `Default: ${LABELS[level]}` : undefined}
    >
      {t(`fam.${level || "unknown"}`)}
    </span>
  );
}

export { LABELS as FAMILIARITY_LABELS };
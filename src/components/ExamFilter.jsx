import EditableText from "@/components/EditableText";
// Colour-coded exam filter chips used on Today and the gadget, mirroring the
// Season tab's per-exam filter. `filter` is a Set of exam ids, or null for all.
export default function ExamFilter({ exams, colors, filter, onToggleExam, onAll }) {
  if (!exams || exams.length === 0) return null;
  const chip = (active, onClick, children) => (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11.5px] font-medium transition-colors ${
        active
          ? "border-[#2E4739] bg-[#2E4739] text-[#FBF7F0]"
          : "border-[#E2D8C7] bg-white text-[#2E4739] hover:bg-[#F7F1E6]"
      }`}
    >
      {children}
    </button>
  );
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {chip(!filter, onAll, "All exams")}
      {exams.map((e) => {
        const on = filter?.has(e.id);
        const color = colors?.get(e.id) || "#2E4739";
        return chip(on, () => onToggleExam(e.id), (
          <>
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
            <span className="max-w-[140px] truncate"><EditableText id={`exam.name.${e.id}`}>{e.name}</EditableText></span>
          </>
        ));
      })}
    </div>
  );
}
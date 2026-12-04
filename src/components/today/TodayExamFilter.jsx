import { ChevronDown, Filter } from "lucide-react";
import EditableText from "@/components/EditableText";

// Consolidated exam filter for the Today page: a single "All exams" chip plus
// a compact dropdown that holds every exam. Replaces the row of 25-30 pills.
// Filtering behaviour (filter Set / toggleExam / clearFilter) is unchanged.
export default function TodayExamFilter({ exams, colors, filter, onToggleExam, onAll }) {
  if (!exams || exams.length === 0) return null;
  const active = filter ? filter.size : 0;
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={onAll}
        className={`rounded-full px-3 py-1.5 text-[12px] font-medium transition-colors ${
          !filter ? "bg-[#2E4739] text-[#FBF7F0]" : "border border-[#E2D8C7] bg-white text-[#5B5A54] hover:bg-[#F1EADF]"
        }`}
      >
        All exams
      </button>
      <details className="group relative">
        <summary className="inline-flex list-none items-center gap-1.5 rounded-full border border-[#E2D8C7] bg-white px-3 py-1.5 text-[12px] font-medium text-[#2E4739] transition-colors hover:bg-[#F1EADF] [&::-webkit-details-marker]:hidden">
          <Filter className="h-3.5 w-3.5" strokeWidth={1.9} />
          {active ? `${active} selected` : "Filter exams"}
          <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" strokeWidth={1.9} />
        </summary>
        <div className="absolute left-0 z-20 mt-1 w-64 rounded-2xl border border-[#E2D8C7] bg-white p-2 shadow-lg">
          <div className="max-h-72 overflow-y-auto">
            {exams.map((e) => (
              <label
                key={e.id}
                className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[12px] text-[#1E2A24] hover:bg-[#F7F1E6]"
              >
                <input type="checkbox" checked={Boolean(filter?.has(e.id))} onChange={() => onToggleExam(e.id)} />
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colors?.get(e.id) || "#2E4739" }} />
                <EditableText id={`exam.name.${e.id}`} className="min-w-0 flex-1 truncate">
                  {e.name}
                </EditableText>
              </label>
            ))}
          </div>
        </div>
      </details>
    </div>
  );
}
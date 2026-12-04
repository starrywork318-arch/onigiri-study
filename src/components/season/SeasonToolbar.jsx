import { ChevronLeft, ChevronRight, Filter } from "lucide-react";
import EditableText from "@/components/EditableText";

const VIEWS = ["day", "week", "month"];

export default function SeasonToolbar({
  view,
  onView,
  label,
  onPrev,
  onNext,
  onToday,
  exams = [],
  colors,
  filter,
  onToggleExam,
  onAllExams,
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex gap-1 rounded-full border border-[#E2D8C7] bg-white p-1">
        {VIEWS.map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => onView(v)}
            className={`rounded-full px-3 py-1.5 text-[12px] font-medium capitalize transition-colors ${
              view === v ? "bg-[#2E4739] text-[#FBF7F0]" : "text-[#6B6A60] hover:bg-[#F7F1E6]"
            }`}
          >
            {v}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label="Previous"
          onClick={onPrev}
          className="grid h-8 w-8 place-items-center rounded-full border border-[#E2D8C7] bg-white text-[#6B6A60] hover:bg-[#F7F1E6]"
        >
          <ChevronLeft className="h-4 w-4" strokeWidth={2} />
        </button>
        <button
          type="button"
          aria-label="Next"
          onClick={onNext}
          className="grid h-8 w-8 place-items-center rounded-full border border-[#E2D8C7] bg-white text-[#6B6A60] hover:bg-[#F7F1E6]"
        >
          <ChevronRight className="h-4 w-4" strokeWidth={2} />
        </button>
        <button
          type="button"
          onClick={onToday}
          className="rounded-full border border-[#E2D8C7] bg-white px-3 py-1.5 text-[12px] font-medium text-[#2E4739] hover:bg-[#F7F1E6]"
        >
          Today
        </button>
      </div>

      <p className="min-w-0 flex-1 truncate font-heading text-[15px] font-semibold text-[#1E2A24]">{label}</p>

      <ExamFilter
        exams={exams}
        colors={colors}
        filter={filter}
        onToggleExam={onToggleExam}
        onAllExams={onAllExams}
      />
    </div>
  );
}

function ExamFilter({ exams, colors, filter, onToggleExam, onAllExams }) {
  return (
    <div className="relative">
      <details className="group">
        <summary className="inline-flex list-none items-center gap-1.5 rounded-full border border-[#E2D8C7] bg-white px-3 py-1.5 text-[12px] font-medium text-[#2E4739] hover:bg-[#F7F1E6] [&::-webkit-details-marker]:hidden">
          <Filter className="h-3.5 w-3.5" strokeWidth={1.9} />
          {filter ? `${filter.size} exam${filter.size === 1 ? "" : "s"}` : "All exams"}
        </summary>
        <div className="absolute right-0 z-20 mt-1 w-56 rounded-2xl border border-[#E2D8C7] bg-white p-2 shadow-lg">
          <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[12px] text-[#1E2A24] hover:bg-[#F7F1E6]">
            <input type="checkbox" checked={!filter} onChange={onAllExams} />
            All exams
          </label>
          <div className="my-1 border-t border-[#F3EBDE]" />
          <div className="max-h-56 overflow-y-auto">
            {exams.map((e) => (
              <label
                key={e.id}
                className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[12px] text-[#1E2A24] hover:bg-[#F7F1E6]"
              >
                <input
                  type="checkbox"
                  checked={Boolean(filter?.has(e.id))}
                  onChange={() => onToggleExam(e.id)}
                />
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colors?.get(e.id) || "#2E4739" }} />
                <span className="truncate"><EditableText id={`exam.name.${e.id}`}>{e.name}</EditableText></span>
              </label>
            ))}
            {exams.length === 0 && <p className="px-2 py-1.5 text-[11px] text-[#A9A296]">No exams yet.</p>}
          </div>
        </div>
      </details>
    </div>
  );
}
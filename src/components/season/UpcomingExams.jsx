import { Link } from "@tanstack/react-router";
import { daysUntil, formatLongDate } from "@/lib/scheduler";
import EditableText from "@/components/EditableText";

// Section A — compact upcoming-exam cards: name, date/time, countdown.
export default function UpcomingExams({ exams = [], colors }) {
  if (!exams.length) return null;
  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {exams.map((exam) => {
        const left = daysUntil(exam.exam_date);
        const color = colors?.get(exam.id) || "#2E4739";
        return (
          <Link
            key={exam.id}
            to="/exams/$examId"
            params={{ examId: exam.id }}
            className="flex items-center gap-3 rounded-2xl border border-[#E2D8C7] bg-white px-3.5 py-2.5 transition-shadow hover:shadow-sm"
          >
            <span className="h-9 w-1.5 shrink-0 rounded-full" style={{ background: color }} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12.5px] font-semibold text-[#1E2A24]">
                <EditableText id={`exam.name.${exam.id}`}>{exam.name}</EditableText>
              </p>
              <p className="font-mono text-[10px] text-[#8A867C]">
                {formatLongDate(exam.exam_date)}
                {exam.exam_time ? ` · ${exam.exam_time}` : ""}
              </p>
            </div>
            <span className="shrink-0 text-right">
              <span className={`font-heading text-[18px] font-semibold leading-none ${left < 7 ? "text-rose-600" : "text-[#1E2A24]"}`}>
                {left >= 0 ? left : 0}
              </span>
              <span className="ml-0.5 font-mono text-[9px] uppercase text-[#A9A296]">d left</span>
            </span>
          </Link>
        );
      })}
    </div>
  );
}
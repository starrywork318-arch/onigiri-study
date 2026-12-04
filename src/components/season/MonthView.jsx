import { daysUntil } from "@/lib/scheduler";
import EditableText from "@/components/EditableText";

const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function MonthView({ gridDates, days, colors, today, anchor, onPickDate }) {
  const anchorMonth = anchor.slice(5, 7);
  const colorFor = (exam) => (exam ? colors?.get(exam.id) || "#2E4739" : "#2E4739");

  return (
    <div className="rounded-[22px] border border-[#E2D8C7] bg-white p-2 md:p-3">
      <div className="mb-1 grid grid-cols-7 gap-1">
        {DOW.map((d) => (
          <p key={d} className="text-center font-mono text-[9.5px] uppercase tracking-[0.1em] text-[#A9A296]">
            {d}
          </p>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {gridDates.map((date) => {
          const day = days.get(date);
          const inMonth = date.slice(5, 7) === anchorMonth;
          const isToday = date === today;
          const isPast = daysUntil(date, today) < 0;
          const total = day ? day.must.length + day.optional.length + day.recheck.length : 0;
          return (
            <button
              key={date}
              type="button"
              onClick={() => onPickDate(date)}
              className={`flex min-h-[58px] flex-col rounded-lg border p-1 text-left transition-colors md:min-h-[84px] ${
                isToday
                  ? "border-[#2E4739] bg-[#F7F1E6]"
                  : inMonth
                  ? "border-[#F3EBDE] bg-white hover:bg-[#FBF7F0]"
                  : "border-transparent bg-[#FCFAF5] text-[#C7BFAE]"
              }`}
            >
              <span
                className={`text-[10px] font-semibold ${isToday ? "text-[#2E4739]" : inMonth ? "text-[#1E2A24]" : "text-[#C7BFAE]"}`}
              >
                {Number(date.slice(8, 10))}
              </span>
              {day?.papers?.length > 0 && (
                <div className="mt-0.5 space-y-0.5">
                  {day.papers.map((p) => (
                    <span
                      key={p.id}
                      className="block truncate rounded px-1 text-[8.5px] font-medium leading-tight md:text-[9.5px]"
                      style={{ background: `${colorFor(p)}22`, color: colorFor(p) }}
                      title={`${p.name}${p.exam_time ? ` · ${p.exam_time}` : ""}`}
                    >
                      <EditableText id={`exam.name.${p.id}`}>{p.name}</EditableText>
                      {p.exam_time ? ` ${p.exam_time}` : ""}
                    </span>
                  ))}
                </div>
              )}
              {day && !isPast && total > 0 && (
                <span className="mt-auto hidden font-mono text-[9px] text-[#6B6A60] md:block">
                  {day.must.length} must / {day.optional.length} opt
                </span>
              )}
              {day && isPast && (day.completed.length || day.missed.length) ? (
                <span className="mt-auto font-mono text-[9px] text-[#6B6A60]">
                  {day.completed.length} done{day.missed.length ? ` / ${day.missed.length} miss` : ""}
                </span>
              ) : null}
              {day && !isPast && total > 0 && (
                <span className="mt-auto font-mono text-[8.5px] text-[#6B6A60] md:hidden">{total}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
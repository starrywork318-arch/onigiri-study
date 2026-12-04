import SeasonItem from "@/components/season/SeasonItem";
import { dayMinutes, MINUTES } from "@/lib/season-calendar";
import EditableText from "@/components/EditableText";

const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function WeekView({ weekDates, days, colors, today }) {
  return (
    <div className="overflow-x-auto rounded-[22px] border border-[#E2D8C7] bg-white p-3">
      <div className="flex min-w-[640px] gap-2">
        {weekDates.map((date, i) => {
          const day = days.get(date);
          const mins = dayMinutes(day);
          const items = day ? [...day.must, ...day.optional, ...day.recheck] : [];
          const isToday = date === today;
          const colorFor = (exam) => (exam ? colors?.get(exam.id) || "#2E4739" : "#2E4739");
          return (
            <div key={date} className="flex w-[88px] shrink-0 flex-col md:w-[150px]">
              <div className={`rounded-lg px-2 py-1.5 ${isToday ? "bg-[#2E4739] text-[#FBF7F0]" : "bg-[#F7F1E6] text-[#6B6A60]"}`}>
                <p className="text-[10px] font-semibold uppercase tracking-wide">{DOW[i]}</p>
                <p className="font-mono text-[11px]">
                  {Number(date.slice(8, 10))}
                  {day?.papers?.length ? ` · ${day.papers.length} exam` : ""}
                </p>
              </div>
              <div className="mt-1.5">
                <span
                  className={`inline-block rounded-full px-1.5 py-0.5 text-[9px] font-medium ${
                    mins > 90 ? "bg-rose-50 text-rose-700" : mins > 0 ? "bg-[#F1EADF] text-[#6B6A60]" : "text-[#C7BFAE]"
                  }`}
                >
                  {mins > 0 ? `${mins}m` : "rest"}
                </span>
              </div>
              <div className="mt-1.5 space-y-1.5">
                {day?.papers?.map((p) => (
                  <div
                    key={p.id}
                    className="truncate rounded-md px-1.5 py-1 text-[9.5px] font-medium"
                    style={{ background: `${colorFor(p)}18`, color: colorFor(p) }}
                    title={`${p.name}${p.exam_time ? ` · ${p.exam_time}` : ""}`}
                  >
                    <EditableText id={`exam.name.${p.id}`}>{p.name}</EditableText>
                    {p.exam_time ? ` ${p.exam_time}` : ""}
                  </div>
                ))}
                {items.map((item, idx) => (
                  <SeasonItem key={`${item.topic.id}-${idx}`} item={item} color={colorFor(item.exam)} compact />
                ))}
                {items.length === 0 && !day?.papers?.length && (
                  <p className="px-1 py-2 text-[9.5px] text-[#C7BFAE]">—</p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
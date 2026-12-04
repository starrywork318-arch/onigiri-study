import { formatDayLabel } from "@/lib/scheduler";

export default function ScheduleStrip({ days = [] }) {
  if (days.length === 0) return null;

  return (
    <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
      {days.map((day, index) => (
        <div
          key={day.date}
          className={`min-w-[150px] flex-1 rounded-2xl border p-3 ${
            index === 0 ? "border-[#2E4739] bg-[#2E4739] text-[#FBF7F0]" : "border-[#E2D8C7] bg-[#FFFDF9]"
          }`}
        >
          <p
            className={`font-mono text-[9.5px] uppercase tracking-[0.14em] ${
              index === 0 ? "text-[#AFC4B2]" : "text-[#8A867C]"
            }`}
          >
            {index === 0 ? "Today" : formatDayLabel(day.date)}
          </p>
          <p className={`mt-1 font-heading text-[15px] font-semibold ${index === 0 ? "text-white" : "text-[#1E2A24]"}`}>
            {day.total} topic{day.total === 1 ? "" : "s"}
          </p>
          <div className="mt-2 space-y-1">
            {day.must.slice(0, 2).map((item) => (
              <p
                key={`${day.date}-${item.topic.id}`}
                className={`line-clamp-1 text-[10.5px] ${index === 0 ? "text-[#DDE7DE]" : "text-[#6B6A60]"}`}
              >
                • {item.topic.title}
              </p>
            ))}
            {day.must.length === 0 && (
              <p className={`text-[10.5px] ${index === 0 ? "text-[#AFC4B2]" : "text-[#A9A296]"}`}>Rest day</p>
            )}
            {day.must.length > 2 && (
              <p className={`text-[10px] ${index === 0 ? "text-[#AFC4B2]" : "text-[#A9A296]"}`}>
                +{day.must.length - 2} more
              </p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
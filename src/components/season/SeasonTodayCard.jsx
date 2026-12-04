import TimelineSession from "@/components/season/TimelineSession";
import { dayMinutes } from "@/lib/season-calendar";
import { formatLongDate } from "@/lib/scheduler";
import EditableText from "@/components/EditableText";

// Section C — today's plan, always prominent: sessions, estimated duration
// and a mark-done control on each row.
export default function SeasonTodayCard({ date, day, colors, today, onDone, onMove, onRemove }) {
  const items = day ? [...day.recheck, ...day.must, ...day.optional] : [];
  const completed = day?.completed || [];
  const missed = day?.missed || [];
  const mins = dayMinutes(day);
  const colorFor = (exam) => (exam ? colors?.get(exam.id) || "#2E4739" : "#2E4739");
  const total = items.length + completed.length + missed.length;

  return (
    <div className="rounded-2xl border border-[#2E4739] bg-white p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8A867C]">
            <EditableText id="season.today.eyebrow">Today's plan</EditableText>
          </p>
          <p className="text-[13.5px] font-semibold text-[#1E2A24]">{formatLongDate(date)}</p>
        </div>
        {total > 0 && (
          <span className="font-mono text-[11px] text-[#6B6A60]">
            {items.length} to do · {mins}m
          </span>
        )}
      </div>
      <div className="mt-3 divide-y divide-[#F3EBDE]">
        {total === 0 ? (
          <p className="py-5 text-center text-[12px] text-[#A9A296]">Nothing planned for today — enjoy the breather.</p>
        ) : (
          <>
            {items.map((it, i) => (
              <TimelineSession key={`t-${it.item_id || i}`} item={it} color={colorFor(it.exam)} today={today} onDone={onDone} onMove={onMove} onRemove={onRemove} />
            ))}
            {missed.map((it, i) => (
              <TimelineSession key={`tm-${it.item_id || i}`} item={{ ...it, kind: "missed" }} color={colorFor(it.exam)} today={today} onMove={onMove} />
            ))}
            {completed.map((it, i) => (
              <TimelineSession key={`tc-${it.item_id || i}`} item={{ ...it, kind: "completed" }} color={colorFor(it.exam)} />
            ))}
          </>
        )}
      </div>
    </div>
  );
}
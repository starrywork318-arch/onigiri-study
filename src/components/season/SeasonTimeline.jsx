import { useState } from "react";
import { ChevronDown } from "lucide-react";
import TimelineSession from "@/components/season/TimelineSession";
import { dayMinutes } from "@/lib/season-calendar";
import { formatDayLabel } from "@/lib/scheduler";
import EditableText from "@/components/EditableText";

const DOW = (iso) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });

// Sections B + D — continuous weekly calendar starting today. Week 0 (the rest
// of the current week) is expanded by default; future weeks are collapsed and
// expand on click. Inside an expanded week each date is itself expandable, with
// today's date open by default.
export default function SeasonTimeline({ weeks, days, colors, today, onDone, onMove, onRemove }) {
  const [openWeeks, setOpenWeeks] = useState(() => new Set([0]));
  const [openDays, setOpenDays] = useState(() => new Set([today]));
  const colorFor = (exam) => (exam ? colors?.get(exam.id) || "#2E4739" : "#2E4739");
  const toggleWeek = (i) =>
    setOpenWeeks((s) => {
      const n = new Set(s);
      n.has(i) ? n.delete(i) : n.add(i);
      return n;
    });
  const toggleDay = (d) =>
    setOpenDays((s) => {
      const n = new Set(s);
      n.has(d) ? n.delete(d) : n.add(d);
      return n;
    });

  if (!weeks.length) return null;

  return (
    <div className="space-y-3">
      {weeks.map((week, wi) => {
        const open = openWeeks.has(wi);
        const weekItems = week.flatMap((d) => {
          const day = days.get(d);
          return day ? [...day.must, ...day.optional, ...day.recheck, ...day.completed, ...day.missed] : [];
        });
        const weekMins = week.reduce((sum, d) => sum + dayMinutes(days.get(d)), 0);
        const label = wi === 0 ? "This week" : `${formatDayLabel(week[0])} – ${formatDayLabel(week[week.length - 1])}`;
        return (
          <div key={wi} className="overflow-hidden rounded-2xl border border-[#E2D8C7] bg-white">
            <button
              type="button"
              onClick={() => toggleWeek(wi)}
              className="flex w-full items-center gap-3 px-4 py-3 text-left"
            >
              <ChevronDown className={`h-4 w-4 shrink-0 text-[#8A867C] transition-transform ${open ? "" : "-rotate-90"}`} />
              <span className="font-heading text-[14px] font-semibold text-[#1E2A24]">{label}</span>
              <span className="ml-auto font-mono text-[11px] text-[#8A867C]">
                {weekItems.length} session{weekItems.length === 1 ? "" : "s"} · {weekMins}m
              </span>
            </button>
            {open && (
              <div className="divide-y divide-[#F3EBDE] border-t border-[#F3EBDE]">
                {week.map((d) => {
                  const day = days.get(d);
                  const items = day ? [...day.recheck, ...day.must, ...day.optional] : [];
                  const completed = day?.completed || [];
                  const missed = day?.missed || [];
                  const papers = day?.papers || [];
                  const mins = dayMinutes(day);
                  const isToday = d === today;
                  const dOpen = openDays.has(d);
                  const total = items.length + completed.length + missed.length + papers.length;
                  return (
                    <div key={d} className={`px-4 ${isToday ? "bg-[#FBF7F0]" : ""}`}>
                      <button
                        type="button"
                        onClick={() => toggleDay(d)}
                        className="flex w-full items-center gap-2 py-2.5 text-left"
                      >
                        <span
                          className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[11px] font-semibold ${
                            isToday ? "bg-[#2E4739] text-[#FBF7F0]" : "bg-[#F1EADF] text-[#6B6A60]"
                          }`}
                        >
                          {Number(d.slice(8, 10))}
                        </span>
                        <span className="text-[12px] font-medium text-[#1E2A24]">{DOW(d)}</span>
                        {isToday && (
                          <span className="rounded-full bg-[#2E4739] px-1.5 py-0.5 text-[9px] font-semibold text-[#FBF7F0]">
                            Today
                          </span>
                        )}
                        {papers.map((p) => (
                          <span
                            key={p.id}
                            className="truncate rounded-full px-1.5 py-0.5 text-[9px] font-medium"
                            style={{ background: `${colorFor(p)}18`, color: colorFor(p) }}
                          >
                            <EditableText id={`exam.name.${p.id}`}>{p.name}</EditableText>
                            {p.exam_time ? ` ${p.exam_time}` : ""}
                          </span>
                        ))}
                        <span className="ml-auto font-mono text-[10px] text-[#8A867C]">
                          {total ? `${mins}m` : "rest"}
                        </span>
                        <ChevronDown className={`h-3.5 w-3.5 text-[#A9A296] transition-transform ${dOpen ? "" : "-rotate-90"}`} />
                      </button>
                      {dOpen && (
                        <div className="pb-2.5">
                          {total === 0 ? (
                            <p className="py-2 text-[11px] text-[#A9A296]">Nothing planned.</p>
                          ) : (
                            <>
                              {items.map((it, i) => (
                                <TimelineSession
                                  key={`m-${it.item_id || i}`}
                                  item={it}
                                  color={colorFor(it.exam)}
                                  today={today}
                                  onDone={onDone}
                                  onMove={onMove}
                                  onRemove={onRemove}
                                />
                              ))}
                              {missed.map((it, i) => (
                                <TimelineSession
                                  key={`x-${it.item_id || i}`}
                                  item={{ ...it, kind: "missed" }}
                                  color={colorFor(it.exam)}
                                  today={today}
                                  onMove={onMove}
                                />
                              ))}
                              {completed.map((it, i) => (
                                <TimelineSession
                                  key={`c-${it.item_id || i}`}
                                  item={{ ...it, kind: "completed" }}
                                  color={colorFor(it.exam)}
                                />
                              ))}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
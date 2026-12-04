import SeasonItem from "@/components/season/SeasonItem";
import { formatLongDate } from "@/lib/scheduler";
import { Label } from "@/lib/LabelsContext";
import EditableText from "@/components/EditableText";

export default function DayView({ date, day, colors, onMarkDone }) {
  const items = day || { must: [], optional: [], recheck: [], completed: [], missed: [], papers: [] };
  const colorFor = (exam) => (exam ? colors?.get(exam.id) || "#2E4739" : "#2E4739");

  // Re-verify first, then must-study, then optional — matching the priority the
  // user asked for. Completed and missed follow.
  const sections = [
    { key: "recheck", items: items.recheck },
    { key: "must", items: items.must },
    { key: "optional", items: items.optional },
    { key: "completed", items: items.completed },
    { key: "missed", items: items.missed },
  ].filter((s) => s.items.length > 0);

  return (
    <div className="rounded-[22px] border border-[#E2D8C7] bg-white p-4 md:p-5">
      <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8A867C]">{formatLongDate(date)}</p>

      {items.papers.length > 0 && (
        <div className="mt-3 space-y-1.5">
          {items.papers.map((exam) => (
            <div
              key={exam.id}
              className="flex items-center gap-2 rounded-xl border px-3 py-2"
              style={{ borderColor: colorFor(exam), background: `${colorFor(exam)}10` }}
            >
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: colorFor(exam) }} />
              <span className="text-[12.5px] font-semibold text-[#1E2A24]"><EditableText id={`exam.name.${exam.id}`}>{exam.name}</EditableText></span>
              {exam.exam_time && <span className="font-mono text-[11px] text-[#6B6A60]">· {exam.exam_time}</span>}
              <span className="ml-auto text-[10.5px] font-medium text-[#9a4a36]">exam day</span>
            </div>
          ))}
        </div>
      )}

      {sections.length === 0 ? (
        <p className="mt-4 text-[13px] text-[#A9A296]">Nothing planned for this day.</p>
      ) : (
        <div className="mt-3 space-y-4">
          {sections.map((s) => (
            <div key={s.key}>
              <p className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#8A867C]">
                <Label k={`section.${s.key}`} /> · {s.items.length}
              </p>
              <div className="space-y-2">
                {s.items.map((item, i) => (
                  <SeasonItem
                    key={`${item.topic?.id || item.item_id}-${i}`}
                    item={item}
                    color={colorFor(item.exam)}
                    onDone={onMarkDone}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
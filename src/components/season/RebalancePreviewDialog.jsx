import { useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { hhmm, MINUTES } from "@/lib/rebalance";
import { formatDayLabel } from "@/lib/scheduler";
import EditableText from "@/components/EditableText";
import { buildManualAssignmentImpacts } from "@/lib/manual-rebalance";

export default function RebalancePreviewDialog({ open, onOpenChange, preview, onApply, applying }) {
  const p = preview;
  const [selectedDates, setSelectedDates] = useState({});
  const [examFilter, setExamFilter] = useState("all");
  const [search, setSearch] = useState("");
  useEffect(() => {
    setSelectedDates({});
    setExamFilter("all");
    setSearch("");
  }, [p?.changeId]);

  const candidates = p?.unplaced_items || [];
  const eligibleDatesByExam = p?.eligible_dates_by_exam || {};
  const assignments = candidates.flatMap((item) => (
    selectedDates[item.id] ? [{ itemId: item.id, date: selectedDates[item.id] }] : []
  ));
  const impacts = useMemo(
    () => buildManualAssignmentImpacts({
      assignments,
      items: candidates,
      eligibleDatesByExam,
      baselineLoads: p?.baseline_loads || {},
      minutesByKind: MINUTES,
    }),
    [assignments, candidates, eligibleDatesByExam, p?.baseline_loads],
  );
  const exams = [...new Map(candidates.map((item) => [item.exam_id, { id: item.exam_id, name: item.exam_name }])).values()];
  const normalizedSearch = search.trim().toLowerCase();
  const visibleCandidates = candidates.filter((item) => (
    (examFilter === "all" || item.exam_id === examFilter) &&
    (!normalizedSearch || `${item.title} ${item.exam_name} ${item.kind}`.toLowerCase().includes(normalizedSearch))
  ));
  const invalidAssignment = assignments.some((assignment) => (
    !eligibleDatesByExam[candidates.find((item) => item.id === assignment.itemId)?.exam_id]?.dates
      ?.some((day) => day.date === assignment.date)
  ));
  const unassignedCount = candidates.filter((item) => (
    eligibleDatesByExam[item.exam_id]?.dates?.length && !selectedDates[item.id]
  )).length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[80vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Rebalance preview</DialogTitle>
        </DialogHeader>
        {!p ? (
          <p className="text-[12.5px] text-[#8A867C]">Working out a new plan…</p>
        ) : (
          <div className="space-y-3 text-[12.5px]">
            <p className="text-[#1E2A24]">
              <span className="font-semibold">{p.items_moved}</span> item{p.items_moved === 1 ? "" : "s"} move to a new day.
              {p.unplaced > 0 && <span className="ml-1 text-rose-600">· {p.unplaced} couldn't fit.</span>}
              {assignments.length > 0 && <span className="ml-1">· {assignments.length} assigned manually.</span>}
            </p>
            <p className="text-[11px] text-[#8A867C]">
              Sessions you moved yourself stay put — only auto-planned sessions are reshuffled.
            </p>

            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#8A867C]">Next 14 days — load before → after</p>
              <ul className="mt-1.5 max-h-44 space-y-0.5 overflow-y-auto">
                {p.afterLoad.map((a, i) => (
                  <li key={a.date} className="flex items-center justify-between font-mono text-[11px] text-[#6B6A60]">
                    <span>{formatDayLabel(a.date)}</span>
                    <span>
                      {hhmm(p.beforeLoad[i].minutes)} → {hhmm(a.minutes)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {p.unplaced > 0 && (
              <section className="rounded-xl border border-[#E7DECD] bg-[#FBF7F0] p-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[#1E2A24]">Unplaced sessions</h3>
                    <p className="mt-1 text-[11px] leading-4 text-[#6B6A60]">
                      Assign a date before the exam. Sessions without a date stay unscheduled; over-capacity choices are allowed with a warning.
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-white px-2 py-1 text-[10px] text-[#6B6A60]">
                    {assignments.length}/{candidates.length}
                  </span>
                </div>

                {!candidates.length ? (
                  <p className="mt-3 rounded-lg bg-white px-3 py-2 text-[11px] text-amber-800">
                    This server response did not include the unplaced session list. Refresh the page after the latest app version is published.
                  </p>
                ) : (
                  <>
                    <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr]">
                      <label className="text-[10px] font-medium text-[#6B6A60]">
                        Exam
                        <select
                          value={examFilter}
                          onChange={(event) => setExamFilter(event.target.value)}
                          className="mt-1 w-full rounded-lg border border-[#E2D8C7] bg-white px-2 py-1.5 text-[11px] text-[#1E2A24]"
                        >
                          <option value="all">All exams ({candidates.length})</option>
                          {exams.map((exam) => (
                            <option key={exam.id} value={exam.id}>
                              {exam.name} ({candidates.filter((item) => item.exam_id === exam.id).length})
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-[10px] font-medium text-[#6B6A60]">
                        Find a session
                        <input
                          type="search"
                          value={search}
                          onChange={(event) => setSearch(event.target.value)}
                          placeholder="Search title or exam"
                          className="mt-1 w-full rounded-lg border border-[#E2D8C7] bg-white px-2 py-1.5 text-[11px] text-[#1E2A24]"
                        />
                      </label>
                    </div>

                    <ul className="mt-2 max-h-64 space-y-2 overflow-y-auto pr-1">
                      {visibleCandidates.map((item) => {
                        const eligible = eligibleDatesByExam[item.exam_id]?.dates || [];
                        const impact = impacts.get(item.id);
                        const examDate = String(item.exam_date || "").slice(0, 10);
                        const noDateMessage = examDate && examDate < p.today
                          ? "This exam has passed. No future dates are offered; the session will remain unscheduled."
                          : "No available study dates before this exam; the session will remain unscheduled.";
                        const isEligible = eligible.some((day) => day.date === selectedDates[item.id]);
                        return (
                          <li key={item.id} className="rounded-lg border border-[#E7DECD] bg-white p-2.5">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="truncate text-[11px] font-medium text-[#1E2A24]">{item.title}</p>
                                <p className="mt-0.5 text-[10px] text-[#8A867C]">{item.exam_name} · {item.kind}</p>
                              </div>
                              {eligible.length > 0 && (
                                <label className="shrink-0 text-[10px] font-medium text-[#6B6A60]">
                                  Date
                                  <input
                                    type="date"
                                    min={eligible[0].date}
                                    max={eligible[eligible.length - 1].date}
                                    value={selectedDates[item.id] || ""}
                                    onChange={(event) => setSelectedDates((current) => ({
                                      ...current,
                                      [item.id]: event.target.value,
                                    }))}
                                    className="mt-1 block rounded-md border border-[#E2D8C7] bg-white px-1.5 py-1 text-[10px] text-[#1E2A24]"
                                  />
                                </label>
                              )}
                            </div>
                            {!eligible.length ? (
                              <p className="mt-2 text-[10px] leading-4 text-amber-800">{noDateMessage}</p>
                            ) : selectedDates[item.id] && !isEligible ? (
                              <p className="mt-2 text-[10px] leading-4 text-rose-700">
                                Choose an available study day (excluding rest days and blackout dates).
                              </p>
                            ) : impact ? (
                              <p className={`mt-2 text-[10px] leading-4 ${impact.overCapacity ? "text-amber-800" : "text-[#6B6A60]"}`}>
                                Daily load after assignment: {hhmm(impact.loadAfter)} / {hhmm(impact.capacity)} capacity.
                                {impact.overCapacity && <span className="font-semibold"> Warning: this exceeds daily capacity, but you may continue.</span>}
                              </p>
                            ) : (
                              <p className="mt-2 text-[10px] text-[#8A867C]">
                                Available days: {formatDayLabel(eligible[0].date)} – {formatDayLabel(eligible[eligible.length - 1].date)}
                              </p>
                            )}
                          </li>
                        );
                      })}
                      {!visibleCandidates.length && (
                        <li className="rounded-lg bg-white px-3 py-4 text-center text-[11px] text-[#8A867C]">
                          No unplaced sessions match this filter.
                        </li>
                      )}
                    </ul>
                    {unassignedCount > 0 && (
                      <p className="mt-2 text-[10px] text-[#8A867C]">
                        {unassignedCount} eligible session{unassignedCount === 1 ? " remains" : "s remain"} unscheduled until you assign a date.
                      </p>
                    )}
                  </>
                )}
              </section>
            )}

            {p.movedFar?.length > 0 && (
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#8A867C]">Moved more than 3 days</p>
                <ul className="mt-1.5 space-y-0.5">
                  {p.movedFar.map((m, i) => (
                    <li key={i} className="text-[#6B6A60]">
                      <span className="text-[#1E2A24]">{m.title}</span>: {formatDayLabel(m.from)} → {formatDayLabel(m.to)}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {p.overload?.length > 0 && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11.5px] text-rose-700">
                Not enough time before <EditableText id={`exam.name.${p.overload[0].exam.id}`}>{p.overload[0].exam.name}</EditableText>. See the overload warning for options.
              </p>
            )}
          </div>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={onOpenChange}>Cancel</Button>
          <Button className="bg-[#2E4739] text-[#FBF7F0] hover:bg-[#243a2e]" disabled={!p || applying || invalidAssignment} onClick={() => onApply(assignments)}>
            {applying ? "Applying…" : "Apply"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
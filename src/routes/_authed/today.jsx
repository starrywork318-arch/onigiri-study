import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { AlertCircle, ChevronDown, Info, Loader2, Play, Plus, Sparkles, X } from "lucide-react";
import { daysUntil, formatLongDate } from "@/lib/scheduler";
import { useTodayPlan } from "@/lib/useTodayPlan";
import DevTodayControl from "@/components/DevTodayControl";
import ExamDialog from "@/components/ExamDialog";
import RebalancePreviewDialog from "@/components/season/RebalancePreviewDialog";
import TodayRow from "@/components/today/TodayRow";
import TodayExamFilter from "@/components/today/TodayExamFilter";
import { Label, useLabels } from "@/lib/LabelsContext";
import EditableText from "@/components/EditableText";
import { toast } from "sonner";
import FocusTimer from "@/components/arcade/FocusTimer";
import SisyphusProgress from "@/components/today/SisyphusProgress";
import AlternatePickerDialog from "@/components/today/AlternatePickerDialog";
import { alternateCandidates } from "@/lib/today-alternates";

export const Route = createFileRoute("/_authed/today")({
  ssr: false,
  head: () => ({ meta: [{ title: "Today" }] }),
  component: TodayPage,
});

function TodayPage() {
  const plan = useTodayPlan();
  const { t } = useLabels();
  const { today, exam, day } = plan;
  const [focus, setFocus] = useState(false);
  const [optionalOpen, setOptionalOpen] = useState(false);
  const [completedOpen, setCompletedOpen] = useState(false);
  const [missedOpen, setMissedOpen] = useState(false);
  const [rankingOpen, setRankingOpen] = useState(false);

  const colorFor = (e) => (e ? plan.colors?.get(e.id) || "#2E4739" : "#2E4739");

  const recheck = day.recheck || [];
  const must = day.must || [];
  const completed = day.completed || [];
  const optional = day.optional || [];
  const missedToday = day.missed || [];
  const mustPending = [...recheck, ...must];
  const total = mustPending.length + completed.length;
  const done = completed.length;
  const progress = total ? done / total : 0;
  const optionalDone = day.optionalDone || [];
  // "All Must Study complete" = every must-study topic done (the `must` kind).
  // Re-verify items are a separate re-verification activity and don't gate this.
  const allMustComplete = must.length === 0 && completed.length > 0;

  // Alternate-topic picker for AI-recommended Must-Study slots. usedTopicIds
  // blocks duplicates and already-completed topics; candidates come from the
  // same exam at similar urgency (priorityFor). The choice persists via
  // plan.setAlternate and survives refresh.
  const [pickerItem, setPickerItem] = useState(null);
  const [adding, setAdding] = useState(false);
  const [addName, setAddName] = useState("");
  const [addBusy, setAddBusy] = useState(false);
  const usedTopicIds = useMemo(() => {
    const s = new Set();
    for (const it of [...mustPending, ...completed, ...optional]) {
      if (it.topic) s.add(it.topic.id);
      if (it.alternateOf) s.add(it.alternateOf.originalTopic.id);
    }
    return s;
  }, [mustPending, completed, optional]);
  const targetExam = useMemo(() => {
    if (plan.filter && plan.filter.size === 1) {
      const id = [...plan.filter][0];
      return plan.upcoming.find((e) => e.id === id) || plan.exam;
    }
    return plan.exam;
  }, [plan.filter, plan.upcoming, plan.exam]);
  const existingOptionalNames = useMemo(() => {
    const s = new Set();
    for (const it of [...optional, ...optionalDone]) {
      if (it.topic) s.add(String(it.topic.title).trim().toLowerCase());
    }
    return s;
  }, [optional, optionalDone]);
  const pickerOriginal = pickerItem?.alternateOf?.originalTopic || pickerItem?.topic;
  const pickerCandidates = pickerItem && pickerOriginal ? alternateCandidates(pickerOriginal, plan.topics, usedTopicIds) : [];
  const openSwap = (item) => setPickerItem(item);
  const closeSwap = () => setPickerItem(null);
  const onPickAlternate = async (topicId) => {
    if (!pickerItem || !pickerOriginal || !pickerItem.item_id) {
      closeSwap();
      return;
    }
    await plan.setAlternate({
      slotKey: pickerItem.item_id,
      date: today,
      examId: pickerItem.exam?.id || pickerOriginal.exam_id,
      originalTopicId: pickerOriginal.id,
      alternateTopicId: topicId,
    });
    closeSwap();
  };
  const onRestoreAlternate = (item) => {
    if (item.item_id) plan.restoreAlternate(item.item_id);
  };
  const submitAdd = async () => {
    const name = addName.trim();
    if (!name) {
      toast.error("Enter a topic name.");
      return;
    }
    if (existingOptionalNames.has(name.toLowerCase())) {
      toast.error("That topic is already in Optional.");
      return;
    }
    if (!targetExam) {
      toast.error("Add an exam first.");
      return;
    }
    setAddBusy(true);
    try {
      await plan.addOptional({ name, examId: targetExam.id });
      setAddName("");
      setAdding(false);
      setOptionalOpen(true);
      toast.success("Added to Optional.");
    } catch {
      toast.error("Could not add that topic.");
    } finally {
      setAddBusy(false);
    }
  };
  const onEditOptional = async (itemId, topicId, name) => {
    const n = String(name || "").trim();
    if (!n) {
      toast.error("Topic name can't be empty.");
      return;
    }
    const lower = n.toLowerCase();
    const cur = [...optional, ...optionalDone].find((it) => it.item_id === itemId);
    const own = cur?.topic?.title?.trim().toLowerCase();
    if (lower !== own && existingOptionalNames.has(lower)) {
      toast.error("That topic is already in Optional.");
      return;
    }
    try {
      await plan.editOptional({ itemId, topicId, name: n });
    } catch {
      toast.error("Could not rename that topic.");
    }
  };
  const onRemoveOptional = async (item) => {
    try {
      await plan.removeOptional({ itemId: item.item_id, topicId: item.topic.id });
      toast("Removed optional topic.");
    } catch {
      toast.error("Could not remove that topic.");
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-8 md:px-8 md:py-12">
      {/* TOP — date, heading, daily progress, focus toggle */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-[#8A867C]">{formatLongDate(today)}</p>
          <h1 className="mt-1.5 font-heading text-[40px] font-semibold leading-none tracking-tight text-[#1E2A24] md:text-[52px]">
            <EditableText id="today.title">Today</EditableText>
          </h1>
        </div>
        <div className="flex flex-col items-end gap-2.5">
          {total > 0 && (
            <div className="text-right">
              <p className="font-mono text-[11px] text-[#6B6A60]">
                <span className="font-semibold text-[#1E2A24]">{done}</span>/{total}
              </p>
              <div className="mt-1 h-1 w-28 overflow-hidden rounded-full bg-[#F1EADF]">
                <div className="h-full rounded-full bg-[#2E4739]" style={{ width: `${progress * 100}%` }} />
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => setFocus((f) => !f)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-medium transition-colors ${
              focus ? "bg-[#2E4739] text-[#FBF7F0]" : "border border-[#E2D8C7] text-[#5B5A54] hover:bg-[#F1EADF]"
            }`}
          >
            <Play className="h-3 w-3" strokeWidth={2} />
            {focus ? "End focus" : "Start focus"}
          </button>
        </div>
      </div>

      <div className="mt-3">
        <DevTodayControl />
      </div>

      <div className="mt-5">
        <FocusTimer variant="today" />
      </div>

      {total > 0 && (
        <div className="mt-5">
          <SisyphusProgress
            done={done}
            total={total}
            progress={progress}
            optionalDone={plan.optionalStats.done}
            optionalTotal={plan.optionalStats.total}
          />
        </div>
      )}

      {plan.loadError ? (
        <div className="mt-8 rounded-2xl border border-rose-200 bg-rose-50 px-6 py-12 text-center">
          <AlertCircle className="mx-auto h-6 w-6 text-rose-500" strokeWidth={1.8} />
          <h2 className="mt-3 font-heading text-[20px] font-semibold text-[#1E2A24]">Couldn't load</h2>
          <p className="mx-auto mt-1.5 max-w-md text-[12.5px] leading-relaxed text-[#6B6A60]">
            {plan.error || "A list call failed. Your data is still safe."}
          </p>
          <button
            type="button"
            onClick={() => plan.refetch()}
            className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#2E4739] px-4 py-2 text-[12px] font-semibold text-[#FBF7F0]"
          >
            Try again
          </button>
        </div>
      ) : plan.retrying ? (
        <div className="mt-8 flex items-center gap-2 text-[13px] text-[#8A867C]">
          <Loader2 className="h-4 w-4 animate-spin" /> Couldn't load, retrying…
        </div>
      ) : plan.loading ? (
        <div className="mt-8 h-64 animate-pulse rounded-2xl border border-[#E2D8C7] bg-white/70" />
      ) : plan.upcoming.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-dashed border-[#DCCFBB] bg-[#FFFDF9] px-6 py-14 text-center">
          <h2 className="font-heading text-[24px] font-semibold text-[#1E2A24]">No exam scheduled yet</h2>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-[#6B6A60]">
            Add your exam date, then upload your notes and a past paper. Topics are ranked by how often they are
            examined and how well you know them, then spread across the days you have left.
          </p>
          <div className="mt-5 flex justify-center">
            <ExamDialog />
          </div>
        </div>
      ) : (
        <>
          {plan.missedCount > 0 && !focus && (
            <div className="mt-5 flex flex-wrap items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5">
              <Sparkles className="h-4 w-4 text-amber-700" strokeWidth={1.9} />
              <p className="text-[12px] text-amber-800">
                You missed <span className="font-semibold">{plan.missedCount}</span> item
                {plan.missedCount === 1 ? "" : "s"} over {plan.missedDays.size} day
                {plan.missedDays.size === 1 ? "" : "s"}. Rebalance?
              </p>
              <button
                type="button"
                onClick={() => plan.startRebalance("auto-banner")}
                disabled={plan.busy}
                className="ml-auto rounded-full bg-[#2E4739] px-3 py-1.5 text-[11.5px] font-semibold text-[#FBF7F0] disabled:opacity-50"
              >
                Rebalance
              </button>
            </div>
          )}

          {!focus && (
            <div className="mt-5">
              <TodayExamFilter
                exams={plan.upcoming}
                colors={plan.colors}
                filter={plan.filter}
                onToggleExam={plan.toggleExam}
                onAll={plan.clearFilter}
              />
            </div>
          )}

          {/* MAIN — Must Study (re-verify first, then must) */}
          <section className="mt-6">
            <div className="flex items-baseline justify-between">
              <h2 className="font-heading text-[18px] font-semibold text-[#1E2A24]">
                <Label k="section.must" />
              </h2>
              {total > 0 && (
                <span className="font-mono text-[11px] text-[#8A867C]">
                  {done}/{total}
                </span>
              )}
            </div>
            <div className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-[#F1EADF]">
              <div className="h-full rounded-full bg-[#2E4739]" style={{ width: `${progress * 100}%` }} />
            </div>
            <ul className="mt-2 divide-y divide-[#F0E9DC]">
              {mustPending.length === 0 && completed.length === 0 ? (
                <li className="py-8 text-center text-[13px] text-[#A9A296]">Nothing due today. Nice work.</li>
              ) : (
                <>
                  {mustPending.map((item, i) => (
                    <TodayRow
                      key={`m-${item.item_id || i}`}
                      item={item}
                      color={colorFor(item.exam)}
                      onToggle={plan.setDone}
                      onSwap={item.kind === "must" && !item.manual ? openSwap : undefined}
                      onRestore={item.kind === "must" && !item.manual ? onRestoreAlternate : undefined}
                    />
                  ))}
                  {completed.length > 0 && (
                    <li>
                      <button
                        type="button"
                        onClick={() => setCompletedOpen((o) => !o)}
                        className="flex w-full items-center justify-between py-2.5 text-[12px] text-[#8A867C]"
                      >
                        <span>
                          <Label k="section.completed" /> · {completed.length}
                        </span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform ${completedOpen ? "rotate-180" : ""}`}
                          strokeWidth={1.9}
                        />
                      </button>
                      {completedOpen && (
                        <ul>
                          {completed.map((item, i) => (
                            <TodayRow
                              key={`c-${item.item_id || i}`}
                              item={item}
                              color={colorFor(item.exam)}
                              onToggle={plan.setDone}
                            />
                          ))}
                        </ul>
                      )}
                    </li>
                  )}
                </>
              )}
            </ul>
          </section>

          {/* SECONDARY — Optional. AI-suggested optionals toggle like must rows;
              user-added ones (Topic source "manual") also get rename/remove.
              Done optionals stay here as struck-through. Optional completion is
              split out upstream so it never feeds the Must Study count. */}
          {!focus && (optional.length > 0 || optionalDone.length > 0) && (
            <section className="mt-6">
              <button
                type="button"
                onClick={() => setOptionalOpen((o) => !o)}
                className="flex w-full items-center justify-between"
              >
                <h2 className="font-heading text-[16px] font-semibold text-[#1E2A24]">
                  <Label k="section.optional" /> · {optional.length + optionalDone.length}
                </h2>
                <ChevronDown
                  className={`h-4 w-4 text-[#8A867C] transition-transform ${optionalOpen ? "rotate-180" : ""}`}
                  strokeWidth={1.9}
                />
              </button>
              {optionalOpen && (
                <ul className="mt-1 divide-y divide-[#F0E9DC]">
                  {optional.map((item, i) => (
                    <TodayRow
                      key={`o-${item.item_id || i}`}
                      item={item}
                      color={colorFor(item.exam)}
                      onToggle={plan.setDone}
                      onEdit={item.topic?.source === "manual" ? onEditOptional : undefined}
                      onRemove={item.topic?.source === "manual" ? onRemoveOptional : undefined}
                    />
                  ))}
                  {optionalDone.map((item, i) => (
                    <TodayRow
                      key={`od-${item.item_id || i}`}
                      item={item}
                      color={colorFor(item.exam)}
                      onToggle={plan.setDone}
                      onEdit={item.topic?.source === "manual" ? onEditOptional : undefined}
                      onRemove={item.topic?.source === "manual" ? onRemoveOptional : undefined}
                    />
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* Add-optional action — only once every active Must Study topic is
              complete. Hidden again if Must becomes incomplete; existing user
              optionals above are kept either way. */}
          {!focus && allMustComplete && (
            <section className="mt-6">
              {optional.length === 0 && optionalDone.length === 0 && (
                <h2 className="mb-2 font-heading text-[16px] font-semibold text-[#1E2A24]">
                  <Label k="section.optional" />
                </h2>
              )}
              {adding ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitAdd();
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    name="optionalTopicName"
                    data-testid="optional-name-input"
                    value={addName}
                    autoFocus
                    onChange={(e) => setAddName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        setAdding(false);
                        setAddName("");
                      }
                    }}
                    placeholder="Optional topic name"
                    maxLength={180}
                    className="flex-1 rounded-full border border-[#C9BFA8] bg-white px-3 py-1.5 text-[13px] text-[#1E2A24] outline-none focus:border-[#2E4739]"
                  />
                  <button
                    type="submit"
                    disabled={addBusy}
                    className="inline-flex items-center gap-1 rounded-full bg-[#2E4739] px-3 py-1.5 text-[12px] font-semibold text-[#FBF7F0] disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" strokeWidth={2.4} /> Add
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAdding(false);
                      setAddName("");
                    }}
                    aria-label="Cancel"
                    className="grid h-7 w-7 place-items-center rounded-full text-[#8A867C] hover:bg-[#F1EADF] hover:text-[#2E4739]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  data-testid="add-optional-trigger"
                  onClick={() => setAdding(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-[#C9BFA8] px-3 py-1.5 text-[12.5px] font-medium text-[#5B5A54] transition-colors hover:border-[#2E4739] hover:bg-[#F1EADF] hover:text-[#2E4739]"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={2} /> Add optional topic
                </button>
              )}
            </section>
          )}

          {/* Missed today (if any) — collapsed */}
          {!focus && missedToday.length > 0 && (
            <section className="mt-6">
              <button
                type="button"
                onClick={() => setMissedOpen((o) => !o)}
                className="flex w-full items-center justify-between"
              >
                <h2 className="font-heading text-[16px] font-semibold text-[#9a4a36]">
                  <Label k="section.missed" /> · {missedToday.length}
                </h2>
                <ChevronDown
                  className={`h-4 w-4 text-[#8A867C] transition-transform ${missedOpen ? "rotate-180" : ""}`}
                  strokeWidth={1.9}
                />
              </button>
              {missedOpen && (
                <ul className="mt-1 divide-y divide-[#F0E9DC]">
                  {missedToday.map((item, i) => (
                    <TodayRow key={`x-${item.item_id || i}`} item={item} color={colorFor(item.exam)} onToggle={plan.setDone} />
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* De-emphasised footer — next exam countdown + ranking info */}
          {!focus && (
            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#F0E9DC] pt-4 text-[12px] text-[#8A867C]">
              <div className="flex items-center gap-2">
                {exam && (
                  <>
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: colorFor(exam) }} />
                    <EditableText id={`exam.name.${exam.id}`} className="font-medium text-[#1E2A24]">
                      {exam.name}
                    </EditableText>
                    <span className="font-mono">· {daysUntil(exam.exam_date, today)}d</span>
                  </>
                )}
              </div>
              <div className="flex items-center gap-4">
                {exam && (
                  <Link
                    to="/exams/$examId"
                    params={{ examId: exam.id }}
                    className="font-medium text-[#2E4739] hover:underline"
                  >
                    Open workspace
                  </Link>
                )}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setRankingOpen((o) => !o)}
                    aria-label="How it's ranked"
                    className="text-[#8A867C] transition-colors hover:text-[#2E4739]"
                  >
                    <Info className="h-4 w-4" strokeWidth={1.8} />
                  </button>
                  {rankingOpen && (
                    <div className="absolute right-0 z-20 mt-2 w-64 rounded-2xl border border-[#E2D8C7] bg-white p-3 text-[11.5px] leading-relaxed text-[#6B6A60] shadow-lg">
                      <p className="font-semibold text-[#1E2A24]">
                        <EditableText id="today.ranked">How it's ranked</EditableText>
                      </p>
                      <p className="mt-1">
                        frequency × familiarity gap = priority. High-frequency topics you barely know start tomorrow and
                        repeat at growing intervals.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      <AlternatePickerDialog
        open={!!pickerItem}
        onOpenChange={(o) => {
          if (!o) closeSwap();
        }}
        originalTopic={pickerOriginal}
        candidates={pickerCandidates}
        color={pickerItem ? colorFor(pickerItem.exam) : "#2E4739"}
        onPick={onPickAlternate}
        onRestore={pickerItem?.alternateOf ? () => {
          onRestoreAlternate(pickerItem);
          closeSwap();
        } : undefined}
        hasAlternate={!!pickerItem?.alternateOf}
      />

      <RebalancePreviewDialog
        open={plan.previewOpen}
        onOpenChange={(o) => {
          if (!o) plan.cancelPreview();
        }}
        preview={plan.preview}
        onApply={plan.applyPreview}
        applying={plan.busy}
      />
    </div>
  );
}
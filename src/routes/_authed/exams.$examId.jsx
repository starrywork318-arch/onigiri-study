import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { AlertCircle, ArrowLeft, Loader2, Plus } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { asList } from "@/lib/list";
import { buildSchedule, daysUntil, formatLongDate } from "@/lib/scheduler";
import { mergeTopicHeadings } from "@/lib/study-fns";
import { useStudyData } from "@/lib/study-cache";
import MaterialsPanel from "@/components/MaterialsPanel";
import ExamOverloadCard from "@/components/season/ExamOverloadCard";
import ScheduleStrip from "@/components/ScheduleStrip";
import TopicTable from "@/components/TopicTable";
import { toast } from "sonner";
import EditableText from "@/components/EditableText";
import ExamDialog from "@/components/ExamDialog";

export const Route = createFileRoute("/_authed/exams/$examId")({
  component: ExamPage,
});

function ExamPage() {
  const { examId } = Route.useParams();
  const { exams, topics, status, fetchedAt, refetch, refreshTopics, patchTopics } = useStudyData();
  const [newTopic, setNewTopic] = useState("");
  const [saving, setSaving] = useState(false);
  const [examEditOpen, setExamEditOpen] = useState(false);

  const exam = exams.find((e) => e.id === examId) || null;
  const examTopics = topics.filter((t) => t.exam_id === examId);
  const loading = !fetchedAt && (status === "loading" || status === "retrying");
  const retrying = status === "retrying" && !fetchedAt;
  const loadError = status === "error";

  const addTopic = async () => {
    const title = newTopic.trim();
    if (!title) return;
    setSaving(true);
    try {
      const created = await base44.entities.Topic.create({
        exam_id: examId,
        title,
        frequency: 0,
        source: "manual",
        familiarity: "unknown",
        verification_method: "none",
      });
      setNewTopic("");
      patchTopics((prev) => [...prev, created]);
    } catch {
      toast.error("Could not add that topic.");
    } finally {
      setSaving(false);
    }
  };

  const deleteTopic = async (topic) => {
    const snapshot = { ...topic };
    patchTopics((prev) => prev.filter((t) => t.id !== topic.id));
    try {
      await base44.entities.Topic.delete(topic.id);
    } catch {
      toast.error("Could not delete that topic.");
      await refreshTopics();
      return;
    }
    toast("Topic deleted.", {
      duration: 8000,
      action: { label: "Undo", onClick: () => undoDeleteTopic(snapshot) },
    });
  };

  const undoDeleteTopic = async (snapshot) => {
    const { id, created_date, updated_date, created_by_id, ...rest } = snapshot;
    try {
      const restored = await base44.entities.Topic.create(rest);
      patchTopics((prev) => [...prev, restored]);
      toast.success("Topic restored.");
    } catch {
      toast.error("Could not restore the topic.");
      await refreshTopics();
    }
  };

  const deleteHeading = async (heading, children) => {
    const kids = Array.isArray(children) ? children : examTopics.filter((t) => t.parent_id === heading.id);
    const snap = { heading: { ...heading }, children: kids.map((c) => ({ ...c })) };
    const ids = new Set([heading.id, ...kids.map((c) => c.id)]);
    patchTopics((prev) => prev.filter((t) => !ids.has(t.id)));
    try {
      if (kids.length) await base44.entities.Topic.deleteMany({ parent_id: heading.id });
      await base44.entities.Topic.delete(heading.id);
    } catch {
      toast.error("Could not delete that heading.");
      await refreshTopics();
      return;
    }
    toast("Group deleted.", {
      duration: 8000,
      action: { label: "Undo", onClick: () => undoDeleteHeading(snap) },
    });
  };

  const undoDeleteHeading = async (snap) => {
    const { id, created_date, updated_date, created_by_id, ...hRest } = snap.heading;
    try {
      const newHeading = await base44.entities.Topic.create(hRest);
      const kids = snap.children.length
        ? asList(
            await base44.entities.Topic.bulkCreate(
              snap.children.map((c) => {
                const { id, created_date, updated_date, created_by_id, ...rest } = c;
                return { ...rest, parent_id: newHeading.id };
              })
            )
          )
        : [];
      patchTopics((prev) => [...prev, newHeading, ...kids]);
      toast.success("Group restored.");
    } catch {
      toast.error("Could not restore the group.");
      await refreshTopics();
    }
  };

  // Drag-and-drop re-parenting: only parent_id changes. The optimistic patch
  // moves the row immediately; the server update confirms it. On failure the
  // row is restored to its original heading. No record is created or deleted.
  const moveTopicToHeading = async (topicId, newParentId) => {
    const topic = topics.find((t) => t.id === topicId);
    if (!topic) return;
    const oldParentId = topic.parent_id || "";
    const next = newParentId || "";
    if (oldParentId === next) return;
    patchTopics((prev) => prev.map((t) => (t.id === topicId ? { ...t, parent_id: next } : t)));
    try {
      await base44.entities.Topic.update(topicId, { parent_id: next });
      toast(`Moved “${topic.title}”.`, {
        duration: 8000,
        action: { label: "Undo", onClick: () => moveTopicToHeading(topicId, oldParentId) },
      });
    } catch {
      patchTopics((prev) => prev.map((t) => (t.id === topicId ? { ...t, parent_id: oldParentId } : t)));
      toast.error("Could not move that topic.");
    }
  };

  const renameTopic = async (topic, value) => {
    const title = String(value || "").trim().slice(0, 180);
    if (!title || title === topic.title) return;
    patchTopics((prev) => prev.map((item) => item.id === topic.id ? { ...item, title } : item));
    try {
      await base44.entities.Topic.update(topic.id, { title });
    } catch {
      patchTopics((prev) => prev.map((item) => item.id === topic.id ? { ...item, title: topic.title } : item));
      toast.error("Could not save that topic title.");
    }
  };

  const mergeHeading = async (source, targetId) => {
    const target = examTopics.find((item) => item.id === targetId && item.is_heading);
    if (!source.is_heading || source.parent_id || !target || target.parent_id || source.id === target.id || source.exam_id !== target.exam_id) {
      toast.error("Choose another heading in this exam.");
      return false;
    }
    try {
      const result = await mergeTopicHeadings({ data: { sourceId: source.id, targetId: target.id } });
      patchTopics((prev) => prev
        .filter((item) => item.id !== source.id)
        .map((item) => item.parent_id === source.id ? { ...item, parent_id: target.id } : item));
      toast.success(`Heading merged; ${result.moved} subtopic${result.moved === 1 ? "" : "s"} moved.`);
      return true;
    } catch {
      toast.error("Could not merge those headings.");
      return false;
    }
  };

  if (loadError) {
    return (
      <div className="mx-auto max-w-6xl px-5 py-16 text-center">
        <AlertCircle className="mx-auto h-6 w-6 text-rose-500" strokeWidth={1.8} />
        <p className="mt-3 text-[13px] text-[#6B6A60]"><EditableText id="exam.error.load">Couldn't load this exam. Your data is still safe.</EditableText></p>
        <button type="button" onClick={() => refetch()} className="mt-3 rounded-full bg-[#2E4739] px-4 py-2 text-[12px] font-semibold text-[#FBF7F0]"><EditableText id="exam.error.retry">Try again</EditableText></button>
      </div>
    );
  }

  if (retrying) {
    return (
      <div className="mx-auto flex max-w-6xl items-center gap-2 px-5 py-12 text-[13px] text-[#8A867C]">
        <Loader2 className="h-4 w-4 animate-spin" /> Couldn't load, retrying…
      </div>
    );
  }

  if (loading) {
    return <p className="mx-auto max-w-6xl px-5 py-12 text-[13px] text-[#8A867C]">
          <EditableText id="exam.loading">Loading exam…</EditableText>
        </p>;
  }

  if (!exam) {
    return (
      <div className="mx-auto max-w-6xl px-5 py-16 text-center">
        <p className="text-[13px] text-[#8A867C]">
          <EditableText id="exam.unavailable">That exam is no longer available.</EditableText>
        </p>
        <Link to="/exams" className="mt-3 inline-block text-[13px] font-semibold text-[#2E4739] underline">
          <EditableText id="exam.back.to.exams">Back to exams</EditableText>
        </Link>
      </div>
    );
  }

  const schedule = buildSchedule(examTopics, exam.exam_date);
  const left = daysUntil(exam.exam_date);
  const leaves = examTopics.filter((topic) => !topic.is_heading);
  const covered = leaves.filter((topic) => topic.familiarity !== "never").length;
  const teachable = leaves.filter((topic) => topic.familiarity === "teach").length;

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 md:px-8 md:py-12">
      <Link to="/exams" className="inline-flex items-center gap-1.5 text-[11.5px] text-[#8A867C] hover:text-[#2E4739]">
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
        <EditableText id="exam.back">All exams</EditableText>
      </Link>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-[#8A867C]">
            {[exam.course_code, exam.semester].filter(Boolean).join(" · ") || "Exam"}
          </p>
          <h1 className="mt-2 font-heading text-[32px] font-semibold leading-[1.05] tracking-tight text-[#1E2A24] md:text-[40px]">
            <EditableText id={`exam.name.${exam.id}`}>{exam.name}</EditableText>
          </h1>
          <p className="mt-2 text-[13px] text-[#6B6A60]">
            {formatLongDate(exam.exam_date)}
            {exam.exam_time ? ` · ${exam.exam_time}` : ""}
            {exam.exam_type && <span className="text-[#A9A296]"> · {exam.exam_type}</span>}
          </p>
          <button
            type="button"
            onClick={() => setExamEditOpen(true)}
            className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-[#E2D8C7] px-3 py-1 text-[11px] font-medium text-[#2E4739] hover:bg-[#F1EADF]"
          >
            Edit exam
          </button>
        </div>
        <div className="flex items-center gap-5 rounded-2xl border border-[#E2D8C7] bg-white px-5 py-3">
          <div>
            <p className="font-heading text-[24px] font-semibold leading-none text-[#E2705A]">
              {left >= 0 ? left : 0}
            </p>
            <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-[#A9A296]">
              <EditableText id="exam.metric.days">days left</EditableText>
            </p>
          </div>
          <div className="h-8 w-px bg-[#EFE7D9]" />
          <div>
            <p className="font-heading text-[24px] font-semibold leading-none text-[#1E2A24]">{covered}</p>
            <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-[#A9A296]">
              of {leaves.length} <EditableText id="exam.metric.started">started</EditableText>
            </p>
          </div>
          <div className="h-8 w-px bg-[#EFE7D9]" />
          <div>
            <p className="font-heading text-[24px] font-semibold leading-none text-[#1E2A24]">{teachable}</p>
            <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-[#A9A296]">
              <EditableText id="exam.metric.teachable">teachable</EditableText>
            </p>
          </div>
        </div>
      </div>

      <div className="mt-7">
        <MaterialsPanel examId={examId} onChanged={refreshTopics} subtopicCount={leaves.length} />
      </div>

      <div className="mt-5">
        <ExamOverloadCard examId={examId} />
      </div>

      <section className="mt-7">
        <div className="flex items-baseline justify-between">
          <h2 className="font-heading text-[20px] font-semibold text-[#1E2A24]">
            <EditableText id="exam.next.heading">Next 14 days</EditableText>
          </h2>
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#8A867C]">
            <EditableText id="exam.next.sub">spaced to exam day</EditableText>
          </span>
        </div>
        <div className="mt-3">
          <ScheduleStrip days={schedule.slice(0, 14)} />
        </div>
      </section>

      <section className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="font-heading text-[20px] font-semibold text-[#1E2A24]">
              <EditableText id="exam.topics.heading">Topics</EditableText> <span className="text-[#B9AE9B]">({leaves.length})</span>
            </h2>
            <Link
              to="/set-familiarity/$examId"
              params={{ examId }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#2E4739] px-3.5 py-1.5 text-[12px] font-semibold text-[#FBF7F0] hover:bg-[#243a2e]"
            >
              Set familiarity
            </Link>
          </div>
          <div className="flex w-full max-w-sm items-center gap-2">
            <input
              value={newTopic}
              onChange={(event) => setNewTopic(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") addTopic();
              }}
              placeholder="Add a topic yourself…"
              className="min-w-0 flex-1 rounded-full border border-[#E2D8C7] bg-white px-3.5 py-2 text-[12px] outline-none focus:border-[#2E4739]"
            />
            <button
              type="button"
              onClick={addTopic}
              disabled={saving || !newTopic.trim()}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#2E4739] text-[#FBF7F0] disabled:opacity-40"
            >
              <Plus className="h-4 w-4" strokeWidth={2.2} />
            </button>
          </div>
        </div>
        <div className="mt-3">
          <TopicTable
            topics={examTopics}
            schedule={schedule}
            onChange={refreshTopics}
            onRenameTopic={renameTopic}
            onDeleteTopic={deleteTopic}
            onDeleteHeading={deleteHeading}
            onMergeHeading={mergeHeading}
            onMoveTopic={moveTopicToHeading}
          />
        </div>
      </section>
      {examEditOpen && (
        <ExamDialog exam={exam} open={examEditOpen} onClose={() => setExamEditOpen(false)} onSaved={refetch} />
      )}
    </div>
  );
}
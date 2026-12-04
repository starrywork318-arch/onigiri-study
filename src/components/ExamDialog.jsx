import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { base44 } from "@/api/base44Client";
import { loadStudyData } from "@/lib/study-cache";
import { toast } from "sonner";

const EMPTY = { name: "", course_code: "", semester: "", exam_date: "", exam_time: "09:00", exam_type: "" };

// Used two ways:
//  - Create (default): renders its own "New exam" trigger and navigates to the
//    new exam's workspace on success.
//  - Edit: pass `exam` + `open` + `onClose` + `onSaved`. No trigger is rendered;
//    the parent controls visibility, and saving updates the existing record.
export default function ExamDialog({ exam, open: controlledOpen, onClose, onSaved }) {
  const navigate = useNavigate();
  const editMode = Boolean(exam);
  const [internalOpen, setInternalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (editMode && exam) {
      setForm({
        name: exam.name || "",
        course_code: exam.course_code || "",
        semester: exam.semester || "",
        exam_date: exam.exam_date || "",
        exam_time: exam.exam_time || "09:00",
        exam_type: exam.exam_type || "",
      });
    }
  }, [exam, editMode, controlledOpen]);

  const isOpen = editMode ? controlledOpen : internalOpen;
  const close = () => {
    if (editMode) onClose?.();
    else setInternalOpen(false);
  };

  const update = (field) => (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }));

  const submit = async (event) => {
    event?.preventDefault();
    if (!form.name.trim() || !form.exam_date) {
      toast.error("Add a course name and the exam date.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        course_code: form.course_code.trim(),
        semester: form.semester.trim(),
        exam_date: form.exam_date,
        exam_time: form.exam_time,
        exam_type: form.exam_type.trim(),
      };
      if (editMode) {
        await base44.entities.Exam.update(exam.id, payload);
        toast.success("Exam updated.");
        onSaved?.();
        onClose?.();
      } else {
        const created = await base44.entities.Exam.create(payload);
        setForm(EMPTY);
        setInternalOpen(false);
        // Refresh the shared study cache so the new exam shows on Exams, Today
        // and Season immediately (the cache is otherwise stale for 60s).
        await loadStudyData(true);
        navigate({ to: "/exams/$examId", params: { examId: created.id } });
      }
    } catch {
      toast.error(editMode ? "Could not update the exam. Try again." : "Could not create the exam. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(o) => {
        // Create mode: the trigger fires onOpenChange(true) — without setting
        // internalOpen the dialog never opens. Edit mode stays parent-controlled.
        if (o) {
          if (!editMode) setInternalOpen(true);
        } else {
          close();
        }
      }}
    >
      {!editMode && (
        <DialogTrigger asChild>
          <button
            type="button"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-[#2E4739] px-4 text-[12.5px] font-semibold text-[#FBF7F0] transition-transform hover:-translate-y-0.5"
          >
            <Plus className="h-4 w-4" strokeWidth={2.2} />
            New exam
          </button>
        </DialogTrigger>
      )}
      <DialogContent className="max-w-md rounded-3xl border-[#E2D8C7] bg-[#FFFDF9]">
        <DialogHeader>
          <DialogTitle className="font-heading text-2xl font-semibold text-[#1E2A24]">
            {editMode ? "Edit exam" : "Add an exam"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div>
            <Label className="text-[11px] uppercase tracking-[0.12em] text-[#8A867C]">Course name</Label>
            <Input
              value={form.name}
              onChange={update("name")}
              placeholder="Cardiorespiratory Medicine"
              className="mt-1 rounded-xl border-[#E2D8C7] bg-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-[11px] uppercase tracking-[0.12em] text-[#8A867C]">Course code</Label>
              <Input
                value={form.course_code}
                onChange={update("course_code")}
                placeholder="MED 301"
                className="mt-1 rounded-xl border-[#E2D8C7] bg-white"
              />
            </div>
            <div>
              <Label className="text-[11px] uppercase tracking-[0.12em] text-[#8A867C]">Term</Label>
              <Input
                value={form.semester}
                onChange={update("semester")}
                placeholder="Year 3 · Sem 1"
                className="mt-1 rounded-xl border-[#E2D8C7] bg-white"
              />
            </div>
          </div>
          <div>
            <Label className="text-[11px] uppercase tracking-[0.12em] text-[#8A867C]">Exam type</Label>
            <Input
              value={form.exam_type}
              onChange={update("exam_type")}
              placeholder="Written · OSCE · MCQ · Practical"
              className="mt-1 rounded-xl border-[#E2D8C7] bg-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-[11px] uppercase tracking-[0.12em] text-[#8A867C]">Exam date</Label>
              <Input
                type="date"
                value={form.exam_date}
                onChange={update("exam_date")}
                className="mt-1 rounded-xl border-[#E2D8C7] bg-white"
              />
            </div>
            <div>
              <Label className="text-[11px] uppercase tracking-[0.12em] text-[#8A867C]">Start time</Label>
              <Input
                type="time"
                value={form.exam_time}
                onChange={update("exam_time")}
                className="mt-1 rounded-xl border-[#E2D8C7] bg-white"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="mt-2 w-full rounded-full bg-[#2E4739] py-2.5 text-[13px] font-semibold text-[#FBF7F0] disabled:opacity-60"
          >
            {saving ? (editMode ? "Saving…" : "Creating…") : editMode ? "Save changes" : "Create exam"}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
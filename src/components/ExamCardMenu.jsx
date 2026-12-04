import { useState } from "react";
import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { base44 } from "@/api/base44Client";
import ExamDialog from "@/components/ExamDialog";
import { toast } from "sonner";

// Three-dot menu for an exam card: Edit opens the shared ExamDialog in edit
// mode; Delete confirms then removes the exam AND its schedule items, but
// keeps the study topics and materials (they can be reassigned later).
export default function ExamCardMenu({ exam, onChanged }) {
  const [editOpen, setEditOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const del = async () => {
    setDeleting(true);
    try {
      await base44.entities.ScheduledItem.deleteMany({ exam_id: exam.id });
      await base44.entities.Exam.delete(exam.id);
      toast(`${exam.name} deleted. Its topics and materials were kept.`);
      onChanged?.();
    } catch {
      toast.error("Could not delete that exam.");
    } finally {
      setDeleting(false);
      setConfirmOpen(false);
    }
  };

  return (
    <>
      <div onClick={(e) => e.stopPropagation()} className="relative z-10">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Exam options"
              className="grid h-7 w-7 place-items-center rounded-full text-[#6B6A60] transition-colors hover:bg-[#F1EADF]"
            >
              <MoreHorizontal className="h-4 w-4" strokeWidth={2} />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="rounded-2xl border-[#E2D8C7]">
            <DropdownMenuItem onSelect={() => setEditOpen(true)} className="gap-2 text-[12px]">
              <Pencil className="h-3.5 w-3.5" /> Edit exam
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setConfirmOpen(true)} className="gap-2 text-[12px] text-rose-600">
              <Trash2 className="h-3.5 w-3.5" /> Delete exam
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {editOpen && (
        <ExamDialog exam={exam} open={editOpen} onClose={() => setEditOpen(false)} onSaved={onChanged} />
      )}

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent className="rounded-3xl border-[#E2D8C7] bg-[#FFFDF9]">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-heading text-xl text-[#1E2A24]">Delete this exam?</AlertDialogTitle>
            <AlertDialogDescription className="text-[12.5px] text-[#6B6A60]">
              “{exam.name}” and its daily schedule will be removed. Your study topics, past papers and notes are
              kept and can be moved to another exam later. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-full">Keep exam</AlertDialogCancel>
            <AlertDialogAction
              onClick={del}
              disabled={deleting}
              className="rounded-full bg-rose-600 text-white hover:bg-rose-700"
            >
              {deleting ? "Deleting…" : "Delete exam"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
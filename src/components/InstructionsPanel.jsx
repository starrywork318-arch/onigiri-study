import { useState } from "react";
import { BookOpen, ChevronDown } from "lucide-react";
import { Label, useLabels } from "@/lib/LabelsContext";
import EditableText from "@/components/EditableText";

const STEPS = [
  "Upload your core notes here first. These define your topics.",
  "Add more sources later. The AI only suggests topics missing from your first upload.",
  "Review suggestions and decide to add or reject.",
];

export default function InstructionsPanel({ examId, statusLine }) {
  const [open, setOpen] = useState(() => {
    if (typeof window === "undefined") return true;
    const v = window.localStorage.getItem(`examplanner.instr.${examId}`);
    return v === null ? true : v === "open";
  });
  const { t, isRenamed, getDefault } = useLabels();

  const ppName = t("panel.past_papers");
  const ppDefault = getDefault("panel.past_papers");
  const ppRenamed = isRenamed("panel.past_papers");

  const toggle = () =>
    setOpen((o) => {
      const next = !o;
      if (typeof window !== "undefined") {
        window.localStorage.setItem(`examplanner.instr.${examId}`, next ? "open" : "closed");
      }
      return next;
    });

  return (
    <section className="rounded-2xl border border-[#EFE7D9] bg-white p-4">
      <button type="button" onClick={toggle} className="flex w-full items-center justify-between gap-2">
        <span className="flex items-center gap-1.5">
          <BookOpen className="h-3.5 w-3.5 text-[#8A867C]" strokeWidth={1.9} />
          <span className="font-heading text-[14px] font-semibold text-[#1E2A24]">
            <Label k="panel.instructions" />
          </span>
        </span>
        <ChevronDown className={`h-4 w-4 text-[#8A867C] transition-transform ${open ? "rotate-180" : ""}`} strokeWidth={1.9} />
      </button>
      {open && (
        <ol className="mt-3 space-y-1.5">
          {STEPS.map((text, i) => (
            <li key={i} className="flex gap-2 text-[11.5px] leading-relaxed text-[#6B6A60]">
              <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-[#2E4739] font-mono text-[9px] text-[#FBF7F0]">{i + 1}</span>
              <EditableText id={`instr.step.${i}`}>{text}</EditableText>
            </li>
          ))}
          <li className="flex gap-2 text-[11.5px] leading-relaxed text-[#6B6A60]">
            <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-[#2E4739] font-mono text-[9px] text-[#FBF7F0]">4</span>
            <span>
              {ppName} go in the {ppName} section{ppRenamed ? ` (your name for: ${ppDefault})` : ""}. <EditableText id="instr.step4.tail">They count how often topics appear, and they never add topics.</EditableText>
            </span>
          </li>
        </ol>
      )}
      <p className="mt-3 border-t border-[#F3EBDE] pt-2.5 font-mono text-[10.5px] uppercase tracking-[0.1em] text-[#6B6A60]">{statusLine}</p>
    </section>
  );
}
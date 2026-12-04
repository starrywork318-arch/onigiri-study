import { useRef, useState } from "react";
import { FileText, Loader2, ScrollText } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { analyseMaterials } from "@/lib/study-fns";
import { toast } from "sonner";

const ACCEPT = ".pdf,.docx,.txt,.md,.png,.jpg,.jpeg";

export default function UploadMaterials({ examId, onDone }) {
  const notesRef = useRef(null);
  const paperRef = useRef(null);
  const [busy, setBusy] = useState(null);

  const handleFile = async (kind, event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setBusy(kind);
    try {
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
      const result = await analyseMaterials({ data: { examId, fileUri: file_uri, kind } });
      toast.success(
        `${result.added + result.updated} topics picked up from your ${kind === "notes" ? "notes" : "past paper"}.`
      );
      onDone?.();
    } catch (error) {
      toast.error("Could not read that file. Try a PDF or a clear scan.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="rounded-[22px] border border-dashed border-[#DCCFBB] bg-[#FFFDF9] p-4">
      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8A867C]">Build the topic list</p>
      <p className="mt-1.5 text-[12px] leading-relaxed text-[#6B6A60]">
        Upload your notes to pull out what you have to learn, then past papers so each topic is weighted by how
        often it is examined. Files are stored privately.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <input ref={notesRef} type="file" accept={ACCEPT} className="hidden" onChange={(e) => handleFile("notes", e)} />
        <input ref={paperRef} type="file" accept={ACCEPT} className="hidden" onChange={(e) => handleFile("past_paper", e)} />
        <button
          type="button"
          onClick={() => notesRef.current?.click()}
          disabled={Boolean(busy)}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#E2D8C7] bg-white px-3.5 py-2 text-[12px] font-medium text-[#2E4739] transition-colors hover:bg-[#F7F1E6] disabled:opacity-60"
        >
          {busy === "notes" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
          {busy === "notes" ? "Reading notes…" : "Upload notes"}
        </button>
        <button
          type="button"
          onClick={() => paperRef.current?.click()}
          disabled={Boolean(busy)}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#E2D8C7] bg-white px-3.5 py-2 text-[12px] font-medium text-[#2E4739] transition-colors hover:bg-[#F7F1E6] disabled:opacity-60"
        >
          {busy === "past_paper" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ScrollText className="h-3.5 w-3.5" />
          )}
          {busy === "past_paper" ? "Reading paper…" : "Upload past paper"}
        </button>
      </div>
    </div>
  );
}
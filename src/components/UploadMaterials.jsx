import { useRef, useState } from "react";
import { FileText, Loader2, ScrollText } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { analyseMaterials } from "@/lib/study-fns";
import { compressImage } from "@/lib/compress";
import { toast } from "sonner";

const ACCEPT = ".pdf,.docx,.txt,.md,.png,.jpg,.jpeg";

export default function UploadMaterials({ examId, onDone }) {
  const notesRef = useRef(null);
  const paperRef = useRef(null);
  const [busy, setBusy] = useState(null); // { kind, done, total }

  const handleFiles = async (kind, fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setBusy({ kind, done: 0, total: files.length });

    let added = 0;
    let updated = 0;
    let failed = 0;

    try {
      for (let index = 0; index < files.length; index += 1) {
        const file = files[index];
        try {
          const prepared = await compressImage(file);
          const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file: prepared });
          const result = await analyseMaterials({ data: { examId, fileUri: file_uri, kind } });
          added += result.added || 0;
          updated += result.updated || 0;
        } catch {
          failed += 1;
        }
        setBusy({ kind, done: index + 1, total: files.length });
      }

      const label = kind === "notes" ? "notes" : "past paper";
      if (failed === 0) {
        toast.success(
          `${added + updated} topic${added + updated === 1 ? "" : "s"} from ${files.length} ${label} file${files.length === 1 ? "" : "s"}${added ? ` · ${added} new` : ""}.`
        );
      } else {
        toast.message("Imported what it could read", {
          description: `${failed} of ${files.length} file${failed === 1 ? "" : "s"} could not be read.`,
        });
      }
      onDone?.();
    } catch (error) {
      toast.error("Could not read those files. Try PDFs or clear scans.");
    } finally {
      setBusy(null);
    }
  };

  const labelFor = (kind) => {
    if (!busy || busy.kind !== kind) return null;
    return `Reading ${busy.done}/${busy.total}…`;
  };

  return (
    <div className="rounded-[22px] border border-dashed border-[#DCCFBB] bg-[#FFFDF9] p-4">
      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8A867C]">Build the topic list</p>
      <p className="mt-1.5 text-[12px] leading-relaxed text-[#6B6A60]">
        Upload as many files as you like at once — notes to pull out what you have to learn, past papers so each topic
        is weighted by how often it is examined. Large scans are compressed on the way up. Files are stored privately.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <input
          ref={notesRef}
          type="file"
          accept={ACCEPT}
          multiple
          className="hidden"
          onChange={(event) => {
            handleFiles("notes", event.target.files);
            event.target.value = "";
          }}
        />
        <input
          ref={paperRef}
          type="file"
          accept={ACCEPT}
          multiple
          className="hidden"
          onChange={(event) => {
            handleFiles("past_paper", event.target.files);
            event.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => notesRef.current?.click()}
          disabled={Boolean(busy)}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#E2D8C7] bg-white px-3.5 py-2 text-[12px] font-medium text-[#2E4739] transition-colors hover:bg-[#F7F1E6] disabled:opacity-60"
        >
          {busy?.kind === "notes" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
          {labelFor("notes") || "Upload notes"}
        </button>
        <button
          type="button"
          onClick={() => paperRef.current?.click()}
          disabled={Boolean(busy)}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#E2D8C7] bg-white px-3.5 py-2 text-[12px] font-medium text-[#2E4739] transition-colors hover:bg-[#F7F1E6] disabled:opacity-60"
        >
          {busy?.kind === "past_paper" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ScrollText className="h-3.5 w-3.5" />}
          {labelFor("past_paper") || "Upload past papers"}
        </button>
      </div>
    </div>
  );
}
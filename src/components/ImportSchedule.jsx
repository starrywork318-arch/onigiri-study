import { useRef, useState } from "react";
import { CalendarPlus, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { importSchedule } from "@/lib/study-fns";
import { toast } from "sonner";

const ACCEPT = ".ics,.ics,.docx,.doc,.pdf,.txt,.csv,.xlsx,.png,.jpg,.jpeg";

export default function ImportSchedule({ onDone }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);

  const handle = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
      const result = await importSchedule({ data: { fileUri: file_uri, fileName: file.name } });
      toast.success(`Imported ${result.added} exam${result.added === 1 ? "" : "s"} into your season.`);
      onDone?.();
    } catch (error) {
      toast.error("Could not read that schedule. Try an .ics export, a Word doc or a PDF.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <input ref={ref} type="file" accept={ACCEPT} className="hidden" onChange={handle} />
      <button
        type="button"
        onClick={() => ref.current?.click()}
        disabled={busy}
        className="inline-flex items-center gap-1.5 rounded-full border border-[#E2D8C7] bg-white px-4 py-2 text-[12.5px] font-medium text-[#2E4739] transition-colors hover:bg-[#F7F1E6] disabled:opacity-60"
      >
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CalendarPlus className="h-3.5 w-3.5" />}
        {busy ? "Reading schedule…" : "Import schedule"}
      </button>
    </>
  );
}
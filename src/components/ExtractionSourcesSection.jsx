import { useRef } from "react";
import { HardDrive, Loader2, Sparkles, Upload } from "lucide-react";
import MaterialRow from "@/components/MaterialRow";
import { Label } from "@/lib/LabelsContext";

const ACCEPT = ".pdf,.docx,.txt,.md,.png,.jpg,.jpeg";

export default function ExtractionSourcesSection({
  sourceFiles = [],
  baselineCount = 0,
  pendingSuggestions = [],
  uploading,
  busyId,
  dupHashes,
  onUpload,
  onPickDrive,
  driveDisabledReason = "",
  driveBusy = false,
  onView,
  onReparse,
  onRemove,
  onOpenReview,
}) {
  const ref = useRef(null);
  const hasBaseline = baselineCount > 0;
  const pendingFiles = [...new Set(pendingSuggestions.map((s) => (s.source_section || "").split(" · ")[0]).filter(Boolean))];

  return (
    <section className="rounded-2xl border border-[#E2D8C7] bg-[#FBF7F0] p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-[#2E4739]" strokeWidth={1.9} />
          <h3 className="min-w-0 font-heading text-[15px] font-semibold text-[#1E2A24]">
            <Label k="panel.extraction_sources" />
          </h3>
          <span className="font-mono text-[10px] text-[#B9AE9B]">{sourceFiles.length}</span>
        </div>
        <input
          ref={ref}
          type="file"
          accept={ACCEPT}
          multiple
          className="hidden"
          onChange={(event) => {
            onUpload(event.target.files);
            event.target.value = "";
          }}
        />
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => ref.current?.click()}
            disabled={uploading}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E2D8C7] bg-white px-3 py-1.5 text-[11.5px] font-medium text-[#2E4739] transition-colors hover:bg-[#F7F1E6] disabled:opacity-60"
          >
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" strokeWidth={1.9} />}
            {uploading ? "Working…" : "Add files"}
          </button>
          <button
            type="button"
            onClick={onPickDrive}
            disabled={uploading || Boolean(driveDisabledReason) || driveBusy}
            title={driveDisabledReason || (driveBusy ? "Connecting to Google Drive…" : "Connect or browse your Google Drive")}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E2D8C7] bg-white px-3 py-1.5 text-[11.5px] font-medium text-[#2E4739] transition-colors hover:bg-[#F7F1E6] disabled:opacity-60"
          >
            <HardDrive className="h-3.5 w-3.5" strokeWidth={1.9} />
            Drive
          </button>
        </div>
      </div>

      {!hasBaseline && (
        <p className="mt-3 rounded-xl border border-dashed border-[#DCCFBB] bg-[#FFFDF9] px-3 py-3 text-[11.5px] text-[#A9A296]">
          No baseline yet. Upload your core notes here first — they define your topics. Later files only suggest new topics.
        </p>
      )}

      <div className="mt-2 space-y-2">
        {sourceFiles.map((material) => (
          <MaterialRow
            key={material.id}
            material={material}
            busy={busyId === material.id}
            dupHashes={dupHashes}
            onView={onView}
            onReparse={onReparse}
            onRemove={onRemove}
          />
        ))}
      </div>

      {pendingSuggestions.length > 0 && (
        <button
          type="button"
          onClick={onOpenReview}
          className="mt-3 w-full rounded-xl border border-[#E2705A]/40 bg-[#FDF1ED] px-3 py-2.5 text-left transition-colors hover:bg-[#FBE7E0]"
        >
          <span className="text-[12px] font-medium text-[#9a4a36]">
            {pendingSuggestions.length} possible new topic{pendingSuggestions.length === 1 ? "" : "s"} found in {pendingFiles.join(", ") || "your files"}
          </span>
          <span className="mt-0.5 block text-[10.5px] text-[#b06a55]">Tap to review — add, reject, or edit each one.</span>
        </button>
      )}
    </section>
  );
}
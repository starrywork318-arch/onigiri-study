import { useRef } from "react";
import { HardDrive, Loader2 } from "lucide-react";
import MaterialRow from "@/components/MaterialRow";

const ACCEPT = ".pdf,.docx,.txt,.md,.png,.jpg,.jpeg";

export default function MaterialSection({
  kind,
  title,
  icon: Icon,
  files = [],
  uploading,
  busyId,
  showUpload = true,
  dupHashes,
  onUpload,
  onPickDrive,
  driveDisabledReason = "",
  driveBusy = false,
  onView,
  onReparse,
  onRemove,
  onSetType,
  headerAction,
  globalBusy = false,
}) {
  const ref = useRef(null);

  return (
    <section>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <Icon className="h-3.5 w-3.5 text-[#8A867C]" strokeWidth={1.9} />
          <h3 className="min-w-0 font-heading text-[15px] font-semibold text-[#1E2A24]">{title}</h3>
          <span className="font-mono text-[10px] text-[#B9AE9B]">{files.length}</span>
          {headerAction}
        </div>
        {showUpload && (
          <>
            <input
              ref={ref}
              type="file"
              accept={ACCEPT}
              multiple
              className="hidden"
              onChange={(event) => {
                onUpload(kind, event.target.files);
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
                {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Icon className="h-3.5 w-3.5" strokeWidth={1.9} />}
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
          </>
        )}
      </div>
      <div className="mt-2 space-y-2">
        {files.length === 0 ? (
          showUpload ? (
            <p className="rounded-xl border border-dashed border-[#E2D8C7] bg-[#FFFDF9] px-3 py-3 text-[11.5px] text-[#A9A296]">
              Nothing here yet.
            </p>
          ) : null
        ) : (
          files.map((material) => (
            <MaterialRow
              key={material.id}
              material={material}
              busy={busyId === material.id || globalBusy}
              dupHashes={dupHashes}
              onView={onView}
              onReparse={onReparse}
              onRemove={onRemove}
              onSetType={onSetType}
            />
          ))
        )}
      </div>
    </section>
  );
}
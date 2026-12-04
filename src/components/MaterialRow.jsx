import { Eye, RefreshCw, Trash2 } from "lucide-react";

function formatBytes(n) {
  const bytes = Number(n);
  if (!Number.isFinite(bytes)) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const STATUS = {
  pending: { label: "Parsing…", cls: "border-amber-200 bg-amber-50 text-amber-700" },
  parsed: { label: "Parsed", cls: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  failed: { label: "Failed", cls: "border-rose-200 bg-rose-50 text-rose-700" },
};

export default function MaterialRow({ material, busy, dupHashes, onView, onReparse, onRemove, onSetType }) {
  const status = STATUS[material.parse_status] || STATUS.pending;
  const uploaded = material.created_date
    ? new Date(material.created_date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
    : "—";
  const isDuplicate = Boolean(material.content_hash && dupHashes && dupHashes.has(material.content_hash));
  const isUnsorted = material.kind === "unsorted";

  return (
    <div className="flex items-start gap-3 rounded-xl border border-[#EFE7D9] bg-white px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <p className="truncate text-[12.5px] font-medium text-[#1E2A24]">{material.file_name}</p>
          {isDuplicate && (
            <span className="shrink-0 rounded-full border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[9px] font-medium text-amber-700">
              Possible duplicate
            </span>
          )}
          {material.is_source && (
            <span
              className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] font-medium ${
                material.source_tier === "baseline"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-sky-200 bg-sky-50 text-sky-700"
              }`}
            >
              {material.source_tier === "baseline" ? "Baseline" : "Additional"}
            </span>
          )}
          {material.origin === "drive" && (
            <span className="shrink-0 rounded-full border border-[#3A6A8C]/30 bg-[#EAF1F5] px-1.5 py-0.5 text-[9px] font-medium text-[#3A6A8C]">
              Drive
            </span>
          )}
        </div>
        <p className="mt-0.5 text-[10.5px] text-[#8A867C]">
          {material.file_type || "file"} · {formatBytes(material.size)} · {uploaded}
        </p>
        {material.parse_note && (
          <p className="mt-0.5 truncate text-[10.5px] text-[#A9A296]">{material.parse_note}</p>
        )}
        {isUnsorted && (
          <div className="mt-1.5 flex gap-1.5">
            <button
              type="button"
              onClick={() => onSetType(material, "notes")}
              className="rounded-full border border-[#E2D8C7] bg-white px-2.5 py-1 text-[10.5px] font-medium text-[#2E4739] transition-colors hover:bg-[#F7F1E6]"
            >
              → Notes
            </button>
            <button
              type="button"
              onClick={() => onSetType(material, "past_paper")}
              className="rounded-full border border-[#E2D8C7] bg-white px-2.5 py-1 text-[10.5px] font-medium text-[#2E4739] transition-colors hover:bg-[#F7F1E6]"
            >
              → Past paper
            </button>
          </div>
        )}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${status.cls}`}>{status.label}</span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            title="View"
            onClick={() => onView(material)}
            className="grid h-7 w-7 place-items-center rounded-lg text-[#6B6A60] transition-colors hover:bg-[#F1EADF]"
          >
            <Eye className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Re-parse"
            onClick={() => onReparse(material)}
            disabled={busy}
            className="grid h-7 w-7 place-items-center rounded-lg text-[#6B6A60] transition-colors hover:bg-[#F1EADF] disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Delete"
            onClick={() => onRemove(material)}
            disabled={busy}
            className="grid h-7 w-7 place-items-center rounded-lg text-[#6B6A60] transition-colors hover:bg-[#FBE6E6] disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
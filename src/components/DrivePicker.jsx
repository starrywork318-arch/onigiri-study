import { useCallback, useEffect, useState } from "react";
import { ChevronRight, FileText, Folder, HardDrive, Loader2, Search, X } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { listDriveFiles } from "@/lib/study-fns";

const ROOT = { id: "root", name: "My Drive" };

function formatBytes(n) {
  const bytes = Number(n);
  if (!Number.isFinite(bytes)) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

// Google-native document types the import pathway can export to PDF.
function isGoogleDoc(mime) {
  return typeof mime === "string" && mime.startsWith("application/vnd.google-apps.") && mime !== "application/vnd.google-apps.folder";
}

// Browse the signed-in user's Google Drive (read-only): navigate folders with
// breadcrumbs, multi-select documents across folders, then import via onImport.
// onImport receives [{fileId, name, size, mimeType}]. Folders are navigable but
// never imported — the backend exports Google Docs/Slides/Sheets to PDF.
export default function DrivePicker({ open, onClose, onImport }) {
  const [trail, setTrail] = useState([ROOT]); // breadcrumb path of {id,name}
  const [files, setFiles] = useState([]);
  const [next, setNext] = useState(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  // Selection persists across navigation: id -> full metadata so names render in
  // the summary even after the user opens another folder.
  const [selected, setSelected] = useState(new Map());

  const parentId = trail[trail.length - 1].id;

  const load = useCallback(async ({ q, folderId, pageToken, append }) => {
    setLoading(true);
    setError(null);
    try {
      const res = await listDriveFiles({
        data: {
          query: q || undefined,
          parentId: q ? undefined : folderId,
          pageToken: pageToken || undefined,
        },
      });
      setFiles((prev) => (append ? [...prev, ...res.files] : res.files));
      setNext(res.nextPageToken);
    } catch (e) {
      const msg = String(e?.message || e);
      setError(/not connected/i.test(msg)
        ? "Connect your Google Drive account before browsing."
        : /403/.test(msg)
          ? "Google denied access to this folder. Check the connector's Drive permissions."
          : /401/.test(msg)
            ? "Google rejected the Drive request. Check the connection and try again."
            : "Couldn't list this folder. Try again.");
      setFiles([]);
      setNext(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      setTrail([ROOT]);
      setFiles([]);
      setSelected(new Map());
      setQuery("");
      setError(null);
      load({ folderId: "root" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const openFolder = (folder) => {
    setQuery("");
    setTrail((t) => [...t, { id: folder.id, name: folder.name }]);
    setFiles([]);
    setNext(null);
    load({ folderId: folder.id });
  };

  const goToCrumb = (idx) => {
    setQuery("");
    const nextTrail = trail.slice(0, idx + 1);
    setTrail(nextTrail);
    setFiles([]);
    setNext(null);
    load({ folderId: nextTrail[idx].id });
  };

  const runSearch = () => {
    if (!query.trim()) {
      load({ folderId: parentId });
      return;
    }
    setFiles([]);
    setNext(null);
    load({ q: query.trim() });
  };

  const clearSearch = () => {
    setQuery("");
    setFiles([]);
    setNext(null);
    load({ folderId: parentId });
  };

  const toggle = (file) =>
    setSelected((s) => {
      const n = new Map(s);
      if (n.has(file.id)) n.delete(file.id);
      else n.set(file.id, file);
      return n;
    });

  const selectedList = [...selected.values()];

  const doImport = async () => {
    setBusy(true);
    try {
      await onImport(selectedList.map((f) => ({ fileId: f.id, name: f.name, size: f.size, mimeType: f.mimeType })));
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const searching = query.trim().length > 0;
  const folders = files.filter((f) => f.isFolder);
  const docs = files.filter((f) => !f.isFolder);

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Pick from Google Drive</DialogTitle>
        </DialogHeader>

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8A867C]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") runSearch(); }}
              placeholder="Search your Drive…"
              className="w-full rounded-full border border-[#E2D8C7] bg-white py-2 pl-8 pr-3 text-[12px] outline-none focus:border-[#2E4739]"
            />
          </div>
          {searching ? (
            <button type="button" onClick={clearSearch} className="rounded-full border border-[#E2D8C7] bg-white px-3 py-2 text-[11.5px] font-medium text-[#2E4739] hover:bg-[#F7F1E6]">
              Clear
            </button>
          ) : (
            <button type="button" onClick={runSearch} className="rounded-full border border-[#E2D8C7] bg-white px-3 py-2 text-[11.5px] font-medium text-[#2E4739] hover:bg-[#F7F1E6]">
              Search
            </button>
          )}
        </div>

        {/* Breadcrumb navigation — click any crumb to return to that folder. */}
        {!searching && (
          <nav className="flex flex-wrap items-center gap-0.5 text-[11.5px] text-[#6B6A60]">
            {trail.map((c, i) => (
              <span key={c.id} className="flex items-center">
                {i > 0 && <ChevronRight className="h-3 w-3 text-[#B9AE9B]" strokeWidth={2.2} />}
                <button
                  type="button"
                  onClick={() => i < trail.length - 1 && goToCrumb(i)}
                  className={`max-w-[160px] truncate px-1 ${i < trail.length - 1 ? "hover:text-[#2E4739] hover:underline" : "font-medium text-[#1E2A24]"}`}
                >
                  {c.name}
                </button>
              </span>
            ))}
          </nav>
        )}
        {searching && (
          <p className="text-[11.5px] text-[#6B6A60]">
            Search results across your Drive. Open a folder to browse its contents.
          </p>
        )}

        {error && <p className="text-[12px] text-rose-600">{error}</p>}

        <div className="max-h-72 overflow-y-auto rounded-xl border border-[#EFE7D9]">
          {loading && files.length === 0 && (
            <p className="px-3 py-8 text-center text-[12px] text-[#8A867C]">
              <Loader2 className="mx-auto h-4 w-4 animate-spin" />
            </p>
          )}
          {!loading && files.length === 0 && !error && (
            <p className="px-3 py-8 text-center text-[12px] text-[#8A867C]">
              {searching ? "No files match your search." : "This folder is empty."}
            </p>
          )}

          {folders.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => openFolder(f)}
              className="flex w-full items-center gap-2.5 border-b border-[#F3EBDE] px-3 py-2 text-left last:border-0 hover:bg-[#FBF7F0]"
            >
              <Folder className="h-4 w-4 shrink-0 text-[#C99A4E]" strokeWidth={1.9} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12px] font-medium text-[#1E2A24]">{f.name}</p>
                <p className="text-[10px] text-[#8A867C]">Folder</p>
              </div>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#B9AE9B]" strokeWidth={2.2} />
            </button>
          ))}

          {docs.map((f) => {
            const checked = selected.has(f.id);
            return (
              <label
                key={f.id}
                className="flex cursor-pointer items-center gap-2.5 border-b border-[#F3EBDE] px-3 py-2 last:border-0 hover:bg-[#FBF7F0]"
              >
                <input type="checkbox" checked={checked} onChange={() => toggle(f)} className="h-3.5 w-3.5" />
                {isGoogleDoc(f.mimeType) ? (
                  <FileText className="h-3.5 w-3.5 shrink-0 text-[#3B6EA2]" strokeWidth={1.9} />
                ) : (
                  <HardDrive className="h-3.5 w-3.5 shrink-0 text-[#8A867C]" strokeWidth={1.9} />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] font-medium text-[#1E2A24]">{f.name}</p>
                  <p className="text-[10px] text-[#8A867C]">{f.mimeType || "file"} · {formatBytes(f.size)}</p>
                </div>
              </label>
            );
          })}
        </div>

        {next && (
          <button type="button" onClick={() => load({ q: searching ? query.trim() : undefined, folderId: parentId, pageToken: next, append: true })} disabled={loading} className="text-[11px] text-[#2E4739] underline disabled:opacity-50">
            Load more
          </button>
        )}

        {/* Selection summary — chips with deselect, preserved across navigation. */}
        {selectedList.length > 0 && (
          <div className="rounded-xl border border-[#EFE7D9] bg-[#FBF7F0] p-2.5">
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8A867C]">
              {selectedList.length} selected
            </p>
            <div className="flex max-h-20 flex-wrap gap-1.5 overflow-y-auto">
              {selectedList.map((f) => (
                <span key={f.id} className="inline-flex items-center gap-1 rounded-full border border-[#E2D8C7] bg-white px-2 py-0.5 text-[11px] text-[#1E2A24]">
                  <span className="max-w-[140px] truncate">{f.name}</span>
                  <button type="button" onClick={() => toggle(f)} className="text-[#8A867C] hover:text-[#E2705A]">
                    <X className="h-3 w-3" strokeWidth={2.2} />
                  </button>
                </span>
              ))}
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={doImport} disabled={busy || selectedList.length === 0} className="bg-[#2E4739] text-[#FBF7F0] hover:bg-[#243a2e]">
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Import {selectedList.length || ""} file{selectedList.length === 1 ? "" : "s"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
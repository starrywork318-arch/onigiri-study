import { useEffect, useState } from "react";
import { HardDrive, Loader2, Search } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { listDriveFiles } from "@/lib/study-fns";

function formatBytes(n) {
  const bytes = Number(n);
  if (!Number.isFinite(bytes)) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

// Browse the connected Google Drive (shared, read-only) and pick multiple files
// to import. onImport receives [{fileId, name, size, mimeType}].
export default function DrivePicker({ open, onClose, onImport }) {
  const [files, setFiles] = useState([]);
  const [next, setNext] = useState(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(new Set());
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = async (q, pageToken, append) => {
    setLoading(true);
    setError(null);
    try {
      const res = await listDriveFiles({ data: { query: q || undefined, pageToken: pageToken || undefined } });
      setFiles(append ? (f) => [...f, ...res.files] : res.files);
      setNext(res.nextPageToken);
    } catch (e) {
      setError(/401|403|not connected/i.test(String(e?.message || e)) ? "Google Drive isn't connected yet." : "Couldn't list your Drive files.");
      setFiles([]);
      setNext(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      setFiles([]);
      setSelected(new Set());
      setQuery("");
      setError(null);
      load("", null, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const toggle = (id) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const selectedFiles = files.filter((f) => selected.has(f.id));

  const doImport = async () => {
    setBusy(true);
    try {
      await onImport(selectedFiles.map((f) => ({ fileId: f.id, name: f.name, size: f.size, mimeType: f.mimeType })));
      onClose();
    } finally {
      setBusy(false);
    }
  };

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
              onKeyDown={(e) => { if (e.key === "Enter") load(query, null, false); }}
              placeholder="Search your Drive…"
              className="w-full rounded-full border border-[#E2D8C7] bg-white py-2 pl-8 pr-3 text-[12px] outline-none focus:border-[#2E4739]"
            />
          </div>
          <button
            type="button"
            onClick={() => load(query, null, false)}
            className="rounded-full border border-[#E2D8C7] bg-white px-3 py-2 text-[11.5px] font-medium text-[#2E4739] hover:bg-[#F7F1E6]"
          >
            Search
          </button>
        </div>

        {error && <p className="text-[12px] text-rose-600">{error}</p>}

        <div className="max-h-80 overflow-y-auto rounded-xl border border-[#EFE7D9]">
          {loading && files.length === 0 && (
            <p className="px-3 py-8 text-center text-[12px] text-[#8A867C]">
              <Loader2 className="mx-auto h-4 w-4 animate-spin" />
            </p>
          )}
          {!loading && files.length === 0 && !error && (
            <p className="px-3 py-8 text-center text-[12px] text-[#8A867C]">No files found.</p>
          )}
          {files.map((f) => (
            <label
              key={f.id}
              className="flex cursor-pointer items-center gap-2.5 border-b border-[#F3EBDE] px-3 py-2 last:border-0 hover:bg-[#FBF7F0]"
            >
              <input type="checkbox" checked={selected.has(f.id)} onChange={() => toggle(f.id)} className="h-3.5 w-3.5" />
              <HardDrive className="h-3.5 w-3.5 shrink-0 text-[#8A867C]" strokeWidth={1.9} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12px] font-medium text-[#1E2A24]">{f.name}</p>
                <p className="text-[10px] text-[#8A867C]">{f.mimeType || "file"} · {formatBytes(f.size)}</p>
              </div>
            </label>
          ))}
        </div>

        {next && (
          <button type="button" onClick={() => load(query, next, true)} disabled={loading} className="text-[11px] text-[#2E4739] underline disabled:opacity-50">
            Load more
          </button>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={doImport} disabled={busy || selectedFiles.length === 0} className="bg-[#2E4739] text-[#FBF7F0] hover:bg-[#243a2e]">
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Import {selectedFiles.length || ""} file{selectedFiles.length === 1 ? "" : "s"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
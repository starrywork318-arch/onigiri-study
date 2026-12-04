import { useCallback, useEffect, useState } from "react";
import { FileText, FolderOpen, ScrollText } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { asList } from "@/lib/list";
import { compressImage } from "@/lib/compress";
import { analyseMaterials, deletePastPaper } from "@/lib/study-fns";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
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
import MaterialSection from "@/components/MaterialSection";
import { toast } from "sonner";

async function sha256(file) {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export default function MaterialsPanel({ examId, onChanged }) {
  const [open, setOpen] = useState(false);
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(null); // "notes" | "past_paper"
  const [busyId, setBusyId] = useState(null);
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [paperDelete, setPaperDelete] = useState(null);

  const reload = useCallback(async () => {
    if (!examId) return;
    setLoading(true);
    try {
      const list = asList(await base44.entities.Material.filter({ exam_id: examId }));
      list.sort((a, b) => String(b.created_date || "").localeCompare(String(a.created_date || "")));
      setMaterials(list);
    } catch {
      setMaterials([]);
    } finally {
      setLoading(false);
    }
  }, [examId]);

  useEffect(() => {
    reload();
  }, [reload]);

  const notes = materials.filter((m) => m.kind === "notes");
  const papers = materials.filter((m) => m.kind === "past_paper");
  const failed = materials.filter((m) => m.parse_status === "failed");
  const pending = materials.filter((m) => m.parse_status === "pending");
  const unsorted = materials.filter((m) => m.kind === "unsorted");

  const hashCounts = {};
  materials.forEach((m) => {
    if (m.content_hash) hashCounts[m.content_hash] = (hashCounts[m.content_hash] || 0) + 1;
  });
  const dupHashes = new Set(Object.entries(hashCounts).filter(([, c]) => c > 1).map(([h]) => h));

  const summary = [];
  if (notes.length === 0) summary.push("0 notes uploaded");
  if (papers.length === 0) summary.push("0 past papers uploaded");
  if (failed.length) summary.push(`${failed.length} file${failed.length === 1 ? "" : "s"} failed to parse`);
  if (pending.length) summary.push(`${pending.length} file${pending.length === 1 ? "" : "s"} still parsing`);
  if (unsorted.length) summary.push(`${unsorted.length} file${unsorted.length === 1 ? "" : "s"} unsorted`);

  const parseMaterial = async (material) => {
    try {
      const result = await analyseMaterials({ data: { examId, fileUri: material.file_uri, kind: material.kind, materialId: material.id } });
      await base44.entities.Material.update(material.id, {
        parse_status: "parsed",
        parse_note: `${result.added || 0} new, ${result.updated || 0} refreshed`,
      });
    } catch {
      await base44.entities.Material.update(material.id, {
        parse_status: "failed",
        parse_note: "Could not read this file.",
      });
    } finally {
      reload();
      onChanged?.();
    }
  };

  const uploadFiles = async (kind, fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setUploading(kind);
    const skipped = [];
    let stored = 0;
    const seen = new Set();
    try {
      for (const file of files) {
        const prepared = await compressImage(file);
        const hash = await sha256(prepared);
        const dup = asList(await base44.entities.Material.filter({ exam_id: examId, content_hash: hash }));
        if (dup.length || seen.has(hash)) {
          skipped.push(file.name);
          continue;
        }
        const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file: prepared });
        const material = await base44.entities.Material.create({
          exam_id: examId,
          kind,
          file_uri,
          file_name: file.name,
          file_type: prepared.type || file.type || "",
          size: prepared.size,
          content_hash: hash,
          parse_status: "pending",
        });
        stored += 1;
        seen.add(hash);
        reload();
        parseMaterial(material); // parse in the background; don't block the upload loop
      }
      if (stored || skipped.length) {
        const parts = [];
        if (stored) parts.push(`${stored} file${stored === 1 ? "" : "s"} added`);
        if (skipped.length) parts.push(`${skipped.length} duplicate${skipped.length === 1 ? "" : "s"} skipped`);
        toast.success(parts.join(" · "), {
          description: skipped.length ? `${skipped.join(", ")} (already uploaded)` : undefined,
        });
      }
    } catch {
      toast.error("Upload did not complete. Try again.");
    } finally {
      setUploading(null);
    }
  };

  const reparse = async (material) => {
    setBusyId(material.id);
    await base44.entities.Material.update(material.id, { parse_status: "pending", parse_note: "" });
    reload();
    try {
      const result = await analyseMaterials({ data: { examId, fileUri: material.file_uri, kind: material.kind, materialId: material.id } });
      await base44.entities.Material.update(material.id, {
        parse_status: "parsed",
        parse_note: `${result.added || 0} new, ${result.updated || 0} refreshed`,
      });
      reload();
      onChanged?.();
      toast.success("Re-parsed.");
    } catch {
      await base44.entities.Material.update(material.id, { parse_status: "failed", parse_note: "Could not read this file." });
      reload();
      toast.error("Could not parse that file.");
    } finally {
      setBusyId(null);
    }
  };

  const view = async (material) => {
    try {
      const { signed_url } = await base44.integrations.Core.CreateFileSignedUrl({ file_uri: material.file_uri, expires_in: 600 });
      window.open(signed_url, "_blank");
    } catch {
      toast.error("Could not open that file.");
    }
  };

  const remove = async (material) => {
    if (material.kind !== "past_paper") {
      setConfirmTarget(material);
      return;
    }
    setBusyId(material.id);
    try {
      const counts = asList(await base44.entities.TopicPaperCount.filter({ material_id: material.id }));
      const topics = asList(await base44.entities.Topic.filter({ exam_id: examId }));
      const changes = [];
      const manual = [];
      for (const c of counts) {
        const topic = topics.find((t) => t.id === c.topic_id);
        if (!topic) continue;
        if (topic.frequency_manual) {
          manual.push(topic.title);
          continue;
        }
        const oldF = Number(topic.frequency) || 0;
        const newF = Math.max(0, oldF - (Number(c.count) || 0));
        if (oldF !== newF) changes.push({ title: topic.title, old: oldF, new: newF });
      }
      setPaperDelete({ material, changes, manual });
    } catch {
      toast.error("Could not prepare the delete.");
    } finally {
      setBusyId(null);
    }
  };

  const doDeletePaper = async (material) => {
    setPaperDelete(null);
    setBusyId(material.id);
    setMaterials((prev) => prev.filter((m) => m.id !== material.id));
    try {
      await deletePastPaper({ data: { materialId: material.id, examId } });
      toast.success("Paper removed. Frequencies updated.");
      onChanged?.();
      reload();
    } catch {
      await reload();
      toast.error("Could not remove that paper.");
    } finally {
      setBusyId(null);
    }
  };

  const doDelete = async (material) => {
    setConfirmTarget(null);
    setBusyId(material.id);
    setMaterials((prev) => prev.filter((m) => m.id !== material.id));
    try {
      await base44.entities.Material.delete(material.id);
      toast.success("File removed.");
      onChanged?.();
      reload();
    } catch {
      await reload();
      toast.error("Could not remove that file.");
    } finally {
      setBusyId(null);
    }
  };

  const setType = async (material, kind) => {
    setBusyId(material.id);
    try {
      await base44.entities.Material.update(material.id, { kind });
      reload();
      onChanged?.();
      toast.success(kind === "notes" ? "Moved to Notes" : "Moved to Past papers");
    } catch {
      toast.error("Could not move that file.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-full bg-[#2E4739] px-4 py-2.5 text-[12.5px] font-semibold text-[#FBF7F0] transition-transform hover:-translate-y-0.5"
        >
          <FolderOpen className="h-4 w-4" strokeWidth={1.9} />
          Review materials
          {materials.length > 0 && (
            <span className="ml-1 rounded-full bg-[#FBF7F0]/20 px-1.5 py-0.5 font-mono text-[10px]">{materials.length}</span>
          )}
        </button>
      </SheetTrigger>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>Materials</SheetTitle>
        </SheetHeader>

        <div className="px-5 pb-8">
          {loading && <p className="text-[12px] text-[#8A867C]">Loading files…</p>}

          {!loading && summary.length > 0 && (
            <div className="mb-4 rounded-2xl border border-[#EFE7D9] bg-[#FFFDF9] px-4 py-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#8A867C]">Summary</p>
              <ul className="mt-1.5 space-y-0.5 text-[12px] text-[#6B6A60]">
                {summary.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="space-y-6">
            <MaterialSection
              kind="notes"
              title="Notes"
              icon={FileText}
              files={notes}
              uploading={uploading === "notes"}
              busyId={busyId}
              dupHashes={dupHashes}
              onUpload={uploadFiles}
              onView={view}
              onReparse={reparse}
              onRemove={remove}
              onSetType={setType}
            />
            <MaterialSection
              kind="past_paper"
              title="Past papers"
              icon={ScrollText}
              files={papers}
              uploading={uploading === "past_paper"}
              busyId={busyId}
              dupHashes={dupHashes}
              onUpload={uploadFiles}
              onView={view}
              onReparse={reparse}
              onRemove={remove}
              onSetType={setType}
            />
            {unsorted.length > 0 && (
              <MaterialSection
                kind="unsorted"
                title="Unsorted"
                icon={FileText}
                files={unsorted}
                busyId={busyId}
                showUpload={false}
                dupHashes={dupHashes}
                onView={view}
                onReparse={reparse}
                onRemove={remove}
                onSetType={setType}
              />
            )}
          </div>

          <p className="mt-6 text-[11px] leading-relaxed text-[#A9A296]">
            Files are stored privately. Duplicates are detected by content hash and skipped, never re-stored.
          </p>
        </div>
      </SheetContent>

      <AlertDialog open={Boolean(confirmTarget)} onOpenChange={(open) => { if (!open) setConfirmTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{confirmTarget?.file_name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the file from your materials. Any topics already extracted from it are kept.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => confirmTarget && doDelete(confirmTarget)}
              className="bg-[#2E4739] text-[#FBF7F0] hover:bg-[#243a2e]"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={Boolean(paperDelete)} onOpenChange={(open) => { if (!open) setPaperDelete(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Delete past paper “{paperDelete?.material.file_name}”?</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-[12.5px]">
            {paperDelete?.changes.length === 0 && paperDelete?.manual.length === 0 ? (
              <p className="text-[#6B6A60]">No topics are affected.</p>
            ) : (
              <>
                {paperDelete?.changes.length > 0 && (
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#8A867C]">
                      {paperDelete.changes.length} topic{paperDelete.changes.length === 1 ? "" : "s"} affected
                    </p>
                    <ul className="mt-1.5 max-h-52 space-y-0.5 overflow-y-auto">
                      {paperDelete.changes.map((c) => (
                        <li key={c.title} className="text-[#6B6A60]">
                          <span className="text-[#1E2A24]">{c.title}:</span> {c.old} → {c.new}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {paperDelete?.manual.length > 0 && (
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#8A867C]">Manually edited (kept)</p>
                    <p className="mt-0.5 text-[#6B6A60]">{paperDelete.manual.join(", ")}</p>
                  </div>
                )}
              </>
            )}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setPaperDelete(null)}>Cancel</Button>
            <Button
              onClick={() => paperDelete && doDeletePaper(paperDelete.material)}
              className="bg-[#2E4739] text-[#FBF7F0] hover:bg-[#243a2e]"
            >
              Delete paper
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Sheet>
  );
}
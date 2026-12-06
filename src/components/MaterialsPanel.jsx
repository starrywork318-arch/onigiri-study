import { useMemo, useState } from "react";
import { FileText, FolderOpen, RefreshCw, ScrollText } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { asList } from "@/lib/list";
import { useMaterialsData, useStudyData } from "@/lib/study-cache";
import { compressImage } from "@/lib/compress";
import {
  addExtractionSource,
  analysePastPaper,
  reviewSuggestion,
  reviewAllSuggestions,
  createTopicFromUnmatched,
  markBaseline,
  removeSourceFile,
  deletePastPaper,
  importDriveFiles,
  clusterUnmatched,
  reviewPastPaperMatch,
  assignUnmatchedQuestionToTopic,
} from "@/lib/study-fns";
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
import ExtractionSourcesSection from "@/components/ExtractionSourcesSection";
import InstructionsPanel from "@/components/InstructionsPanel";
import SuggestionReview from "@/components/SuggestionReview";
import UnmatchedQuestions from "@/components/UnmatchedQuestions";
import PastPaperEvidence from "@/components/PastPaperEvidence";
import BaselinePrompt from "@/components/BaselinePrompt";
import DrivePicker from "@/components/DrivePicker";
import GoogleDriveConnectionPanel from "@/components/GoogleDriveConnectionPanel";
import useGoogleDriveConnection from "@/lib/useGoogleDriveConnection";
import ReliableSourcesSection from "@/components/ReliableSourcesSection";
import { Label, useLabels } from "@/lib/LabelsContext";
import { toast } from "sonner";

async function sha256(file) {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export default function MaterialsPanel({ examId, onChanged, subtopicCount = 0 }) {
  const [open, setOpen] = useState(false);
  const { t } = useLabels();
  const { topics: allTopics } = useStudyData();
  const topics = allTopics.filter((topic) => topic.exam_id === examId);
  const {
    materials: rawMaterials,
    suggestions,
    unmatched,
    matches,
    status,
    fetchedAt,
    reload: invalidate,
    removeLocal,
  } = useMaterialsData(examId);
  const materials = useMemo(
    () => [...rawMaterials].sort((a, b) => String(b.created_date || "").localeCompare(String(a.created_date || ""))),
    [rawMaterials]
  );
  const loading = !fetchedAt && (status === "loading" || status === "retrying");
  const loadError = status === "error";
  const [uploading, setUploading] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [keepTopics, setKeepTopics] = useState(true);
  const [paperDelete, setPaperDelete] = useState(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [baselineOpen, setBaselineOpen] = useState(false);
  const [drivePicker, setDrivePicker] = useState(null);
  const [clustering, setClustering] = useState(false);
  const [reprocessingAll, setReprocessingAll] = useState(false);
  const [reviewingMatchId, setReviewingMatchId] = useState(null);
  const [assigningQuestionId, setAssigningQuestionId] = useState(null);
  const drive = useGoogleDriveConnection(open);

  const reload = invalidate;

  const sources = materials.filter((m) => m.is_source);
  const baselineFiles = sources.filter((m) => m.source_tier === "baseline");
  const otherNotes = materials.filter((m) => m.kind === "notes" && !m.is_source);
  const papers = materials.filter((m) => m.kind === "past_paper");
  const unsorted = materials.filter((m) => m.kind === "unsorted");
  const pendingSuggestions = suggestions.filter((s) => s.status === "pending");
  const pendingUnmatched = unmatched.filter((u) => u.status === "pending");
  const candidateBaseline = baselineFiles.length === 0 ? otherNotes : [];

  const hashCounts = {};
  materials.forEach((m) => {
    if (m.content_hash) hashCounts[m.content_hash] = (hashCounts[m.content_hash] || 0) + 1;
  });
  const dupHashes = new Set(Object.entries(hashCounts).filter(([, c]) => c > 1).map(([h]) => h));

  const statusLine = `Baseline: ${baselineFiles.length} file${baselineFiles.length === 1 ? "" : "s"}, ${subtopicCount} topic${subtopicCount === 1 ? "" : "s"}. Pending suggestions: ${pendingSuggestions.length}.`;

  const dedupeAndStore = async (file, kind, extra) => {
    const prepared = await compressImage(file);
    const hash = await sha256(prepared);
    const dup = asList(await base44.entities.Material.filter({ exam_id: examId, content_hash: hash }));
    if (dup.length) return { skipped: file.name };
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
      ...extra,
    });
    return { material };
  };

  const runSourceParse = async (material, tier) => {
    setBusyId(material.id);
    try {
      const result = await addExtractionSource({ data: { materialId: material.id, examId, tier } });
      await reload();
      onChanged?.();
      if (tier === "baseline") {
        if (result.auditPending > 0)
          toast.success(`${result.added} topic${result.added === 1 ? "" : "s"} extracted from ${material.file_name}`, {
            description: `${result.auditPending} more possible topic${result.auditPending === 1 ? "" : "s"} from the completeness audit — review to add or dismiss.`,
            duration: 10000,
            action: { label: "Review", onClick: () => setReviewOpen(true) },
          });
        else toast.success(`${result.added} topic${result.added === 1 ? "" : "s"} extracted from ${material.file_name}`);
      }
      else if (result.suggested > 0)
        toast(`${result.suggested} possible new topic${result.suggested === 1 ? "" : "s"} found in ${material.file_name}`, {
          duration: 10000,
          action: { label: "Review", onClick: () => setReviewOpen(true) },
        });
      else toast(`No new topics found in ${material.file_name}`);
    } catch {
      await base44.entities.Material.update(material.id, { parse_status: "failed", parse_note: "Could not read this file." }).catch(() => {});
      await reload();
      toast.error(`Could not parse ${material.file_name}.`);
    } finally {
      setBusyId(null);
    }
  };

  const runPaperParse = async (material, { quiet = false } = {}) => {
    setBusyId(material.id);
    try {
      const result = await analysePastPaper({ data: { materialId: material.id, examId } });
      if (!quiet) {
        await reload();
        onChanged?.();
        toast.success(`Past paper parsed: ${result.matched} accepted, ${result.review} to review, ${result.unmatched} unmatched.`);
      }
      return true;
    } catch {
      await base44.entities.Material.update(material.id, { parse_status: "failed", parse_note: "Could not read this file." }).catch(() => {});
      if (!quiet) {
        await reload();
        toast.error(`Could not parse ${material.file_name}.`);
      }
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const reprocessAllPapers = async () => {
    if (reprocessingAll || !papers.length) return;
    setReprocessingAll(true);
    let completed = 0;
    try {
      for (const paper of papers) {
        if (await runPaperParse(paper, { quiet: true })) completed += 1;
      }
      await reload();
      onChanged?.();
      const failed = papers.length - completed;
      if (failed) toast.error(`Reprocessed ${completed} of ${papers.length} past papers.`, { description: `${failed} could not be read; retry those papers individually.` });
      else toast.success(`Reprocessed all ${completed} past papers.`);
    } finally {
      setReprocessingAll(false);
    }
  };

  const onReviewMatch = async (matchId, action) => {
    setReviewingMatchId(matchId);
    try {
      await reviewPastPaperMatch({ data: { matchId, action } });
      await reload();
      onChanged?.();
      toast.success(action === "accept" ? "Match accepted; topic frequency updated." : "Match rejected.");
    } catch {
      toast.error("Could not update that question match.");
    } finally {
      setReviewingMatchId(null);
    }
  };

  const uploadSources = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setUploading("source");
    const tier = baselineFiles.length === 0 ? "baseline" : "additional";
    const skipped = [];
    let stored = 0;
    try {
      for (const file of files) {
        const res = await dedupeAndStore(file, "notes", { is_source: true, source_tier: tier });
        if (res.skipped) {
          skipped.push(res.skipped);
          continue;
        }
        stored += 1;
        await reload();
        await runSourceParse(res.material, tier);
      }
      if (stored || skipped.length) {
        const parts = [];
        if (stored) parts.push(`${stored} file${stored === 1 ? "" : "s"} added`);
        if (skipped.length) parts.push(`${skipped.length} duplicate${skipped.length === 1 ? "" : "s"} skipped`);
        toast.success(parts.join(" · "), { description: skipped.length ? `${skipped.join(", ")} (already uploaded)` : undefined });
      }
    } catch {
      toast.error("Upload did not complete. Try again.");
    } finally {
      setUploading(null);
    }
  };

  const uploadNotes = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setUploading("notes");
    const skipped = [];
    let stored = 0;
    try {
      for (const file of files) {
        const res = await dedupeAndStore(file, "notes", {});
        if (res.skipped) {
          skipped.push(res.skipped);
          continue;
        }
        await base44.entities.Material.update(res.material.id, { parse_status: "parsed", parse_note: "Stored — not a topic source" });
        stored += 1;
      }
      await reload();
      if (stored) toast.success(`${stored} note${stored === 1 ? "" : "s"} stored.`);
      if (skipped.length)
        toast(`${skipped.length} duplicate${skipped.length === 1 ? "" : "s"} skipped`, { description: `${skipped.join(", ")} (already uploaded)` });
    } catch {
      toast.error("Upload did not complete. Try again.");
    } finally {
      setUploading(null);
    }
  };

  const uploadPapers = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setUploading("past_paper");
    const skipped = [];
    let stored = 0;
    try {
      for (const file of files) {
        const res = await dedupeAndStore(file, "past_paper", {});
        if (res.skipped) {
          skipped.push(res.skipped);
          continue;
        }
        stored += 1;
        await reload();
        await runPaperParse(res.material);
      }
      if (skipped.length)
        toast(`${skipped.length} duplicate${skipped.length === 1 ? "" : "s"} skipped`, { description: `${skipped.join(", ")} (already uploaded)` });
    } catch {
      toast.error("Upload did not complete. Try again.");
    } finally {
      setUploading(null);
    }
  };

  const handleUpload = (kind, fileList) => {
    if (kind === "notes") uploadNotes(fileList);
    else if (kind === "past_paper") uploadPapers(fileList);
  };

  // Core import routine, separated from the picker so a "Retry failed" action can
  // re-run only the failed items with the same kind/isSource/tier, without re-importing
  // the successful ones. One failed file never blocks the rest — the server function
  // processes each item independently and returns a structured per-item result.
  const runDriveImport = async (items, kind, isSource, tier) => {
    if (!items.length) return;
    setUploading(isSource ? "source" : kind);
    try {
      const res = await importDriveFiles({ data: { examId, kind, isSource, tier, items } });
      for (const imp of res.imported) {
        const stub = { id: imp.materialId, file_name: imp.file_name };
        if (isSource) await runSourceParse(stub, tier);
        else if (kind === "past_paper") await runPaperParse(stub);
        else {
          await base44.entities.Material.update(imp.materialId, { parse_status: "parsed", parse_note: "Stored — not a topic source" });
          await reload();
        }
      }
      await reload();

      // Import summary: imported / awaiting AI / duplicates / skipped / failed.
      const awaiting = isSource ? res.imported.length : 0;
      if (res.imported.length)
        toast.success(
          `${res.imported.length} file${res.imported.length === 1 ? "" : "s"} imported from Drive${awaiting ? ` · ${awaiting} queued for AI` : ""}`,
        );
      if (res.duplicate.length)
        toast(`${res.duplicate.length} duplicate${res.duplicate.length === 1 ? "" : "s"} skipped`, {
          description: `${res.duplicate.map((s) => s.name).join(", ")} (already imported)`,
        });
      if (res.skipped.length)
        toast.error(`${res.skipped.length} file${res.skipped.length === 1 ? "" : "s"} skipped`, {
          description: res.skipped.map((s) => `${s.name}: ${s.reason}`).join(", "),
        });
      if (res.failed.length) {
        const retryItems = res.failed.map((f) => {
          const orig = items.find((i) => i.fileId === f.fileId) || {};
          return { fileId: f.fileId, name: f.name, size: orig.size, mimeType: orig.mimeType };
        });
        toast.error(`${res.failed.length} file${res.failed.length === 1 ? "" : "s"} couldn't be imported`, {
          description: res.failed.map((f) => `${f.name}: ${f.reason}`).join(", "),
          duration: 12000,
          action: { label: "Retry failed", onClick: () => runDriveImport(retryItems, kind, isSource, tier) },
        });
      }
    } catch {
      toast.error("Drive import failed. Check your connection and try again.");
    } finally {
      setUploading(null);
    }
  };

  const importFromDrive = async (items) => {
    if (!drivePicker || !items.length) return;
    const { kind, isSource, tier } = drivePicker;
    await runDriveImport(items, kind, isSource, tier);
  };

  const requestDrive = (intent) => {
    if (!drive.configReady || !drive.configured || !drive.statusReady || drive.error || drive.checking || drive.busy) return;
    if (drive.connected) setDrivePicker(intent);
    else drive.connect(() => setDrivePicker(intent));
  };
  const driveDisabledReason = !drive.isAuthenticated
    ? "Sign in to check Google Drive configuration"
    : drive.error
      ? "Retry the Google Drive connection check"
      : !drive.configReady || !drive.statusReady || drive.checking
        ? "Checking Google Drive connection…"
        : !drive.configured
          ? "Google Drive is not configured"
          : "";

  const reparse = async (material) => {
    if (material.is_source) {
      await runSourceParse(material, material.source_tier || "baseline");
      return;
    }
    if (material.kind === "past_paper") {
      await runPaperParse(material);
      return;
    }
    setBusyId(material.id);
    try {
      await base44.entities.Material.update(material.id, { parse_status: "parsed", parse_note: "Stored — not a topic source" });
      await reload();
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

  const preparePaperDelete = async (material) => {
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

  const remove = (material) => {
    if (material.kind === "past_paper" && !material.is_source) {
      preparePaperDelete(material);
      return;
    }
    setKeepTopics(true);
    setConfirmTarget(material);
  };

  const doDeletePaper = async (material) => {
    setPaperDelete(null);
    setBusyId(material.id);
    removeLocal(material.id);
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

  const doDelete = async (material, keep = true) => {
    setConfirmTarget(null);
    setBusyId(material.id);
    removeLocal(material.id);
    try {
      if (material.is_source) {
        const res = await removeSourceFile({ data: { materialId: material.id, keepTopics: keep } });
        toast.success(
          keep
            ? "Source removed. Its topics are kept and marked “source removed”."
            : `Source removed. ${res?.deletedTopics || 0} topic${res?.deletedTopics === 1 ? "" : "s"} deleted.`
        );
      } else {
        await base44.entities.Material.delete(material.id);
        toast.success("File removed.");
      }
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

  const onReviewAction = async (suggestionId, action, edits = {}) => {
    try {
      await reviewSuggestion({ data: { suggestionId, action, ...edits } });
      await reload();
      onChanged?.();
    } catch {
      toast.error("Could not update that suggestion.");
    }
  };

  const onReviewAll = async (action) => {
    try {
      await reviewAllSuggestions({ data: { examId, action } });
      await reload();
      onChanged?.();
      toast.success(action === "add" ? "All suggestions added." : "All suggestions rejected.");
    } catch {
      toast.error("Could not update suggestions.");
    }
  };

  const onCreateFromUnmatched = async (unmatchedId, headingTitle) => {
    try {
      await createTopicFromUnmatched({ data: { unmatchedId, headingTitle: headingTitle || undefined } });
      await reload();
      onChanged?.();
      toast.success("Topic created from question.");
    } catch {
      toast.error("Could not create that topic.");
    }
  };

  const onAssignUnmatched = async (unmatchedId, topicId) => {
    setAssigningQuestionId(unmatchedId);
    try {
      await assignUnmatchedQuestionToTopic({ data: { unmatchedId, topicId } });
      await reload();
      onChanged?.();
      toast.success("Question assigned; topic frequency updated.");
    } catch {
      toast.error("Could not assign that question.");
    } finally {
      setAssigningQuestionId(null);
    }
  };

  const onClusterUnmatched = async () => {
    try {
      setClustering(true);
      const res = await clusterUnmatched({ data: { examId } });
      await reload();
      onChanged?.();
      if (res.suggested > 0) {
        toast.success(
          `${res.suggested} topic${res.suggested === 1 ? "" : "s"} proposed from ${res.questionsGrouped} past-paper question${res.questionsGrouped === 1 ? "" : "s"}`,
          { action: { label: "Review", onClick: () => setReviewOpen(true) } }
        );
      } else {
        toast(`No new topic clusters found from ${pendingUnmatched.length} question${pendingUnmatched.length === 1 ? "" : "s"}`, {
          description: "Grouping needs 3+ questions sharing a theme that isn't already in your plan.",
        });
      }
    } catch {
      toast.error("Could not cluster those questions.");
    } finally {
      setClustering(false);
    }
  };

  const onMarkBaseline = async (materialIds) => {
    try {
      await markBaseline({ data: { materialIds } });
      setBaselineOpen(false);
      await reload();
      onChanged?.();
      toast.success(`${materialIds.length} file${materialIds.length === 1 ? "" : "s"} marked as baseline.`);
    } catch {
      toast.error("Could not mark baseline.");
    }
  };

  const failedCount = materials.filter((m) => m.parse_status === "failed").length;
  const summary = [];
  if (sources.length === 0) summary.push("0 extraction sources");
  if (otherNotes.length === 0) summary.push("0 notes uploaded");
  if (papers.length === 0) summary.push("0 past papers uploaded");
  if (failedCount) summary.push(`${failedCount} file${failedCount === 1 ? "" : "s"} failed to parse`);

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
          {pendingSuggestions.length > 0 && (
            <span className="ml-1 rounded-full bg-[#E2705A] px-1.5 py-0.5 font-mono text-[10px] text-white">{pendingSuggestions.length} new</span>
          )}
        </button>
      </SheetTrigger>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle><Label k="panel.materials" /></SheetTitle>
        </SheetHeader>

        <div className="px-5 pb-8">
          {loadError && (
            <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-[12px] text-rose-700">
              Couldn't load your materials.{" "}
              <button type="button" onClick={() => invalidate()} className="font-semibold underline">Try again</button>
            </div>
          )}

          {loading && <p className="text-[12px] text-[#8A867C]">Loading…</p>}

          {!loading && !loadError && (
            <>
              {summary.length > 0 && (
                <div className="mb-4 rounded-2xl border border-[#EFE7D9] bg-[#FFFDF9] px-4 py-3">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#8A867C]">Summary</p>
                  <ul className="mt-1.5 space-y-0.5 text-[12px] text-[#6B6A60]">
                    {summary.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="space-y-4">
                <InstructionsPanel examId={examId} statusLine={statusLine} />
                <GoogleDriveConnectionPanel drive={drive} />

                {candidateBaseline.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setBaselineOpen(true)}
                    className="w-full rounded-2xl border border-[#E2705A]/40 bg-[#FDF1ED] px-4 py-3 text-left transition-colors hover:bg-[#FBE7E0]"
                  >
                    <span className="text-[12px] font-medium text-[#9a4a36]">
                      You have {candidateBaseline.length} existing note file{candidateBaseline.length === 1 ? "" : "s"}.
                    </span>
                    <span className="mt-0.5 block text-[11px] text-[#b06a55]">
                      Choose which to mark as your baseline so future uploads only suggest new topics.
                    </span>
                  </button>
                )}

                <ExtractionSourcesSection
                  sourceFiles={sources}
                  baselineCount={baselineFiles.length}
                  pendingSuggestions={pendingSuggestions}
                  uploading={uploading === "source"}
                  busyId={busyId}
                  dupHashes={dupHashes}
                  onUpload={uploadSources}
                  onPickDrive={() => requestDrive({ kind: "notes", isSource: true, tier: baselineFiles.length === 0 ? "baseline" : "additional" })}
                  driveDisabledReason={driveDisabledReason}
                  driveBusy={drive.busy}
                  onView={view}
                  onReparse={reparse}
                  onRemove={remove}
                  onOpenReview={() => setReviewOpen(true)}
                />

                <ReliableSourcesSection examId={examId} onChanged={onChanged} />

                <MaterialSection
                  kind="notes"
                  title={<Label k="panel.notes" />}
                  icon={FileText}
                  files={otherNotes}
                  uploading={uploading === "notes"}
                  busyId={busyId}
                  dupHashes={dupHashes}
                  onUpload={handleUpload}
                  onPickDrive={() => requestDrive({ kind: "notes", isSource: false })}
                  driveDisabledReason={driveDisabledReason}
                  driveBusy={drive.busy}
                  onView={view}
                  onReparse={reparse}
                  onRemove={remove}
                  onSetType={setType}
                />

                <MaterialSection
                  kind="past_paper"
                  title={<Label k="panel.past_papers" />}
                  icon={ScrollText}
                  files={papers}
                  uploading={uploading === "past_paper"}
                  busyId={busyId}
                  dupHashes={dupHashes}
                  onUpload={handleUpload}
                  onPickDrive={() => requestDrive({ kind: "past_paper", isSource: false })}
                  driveDisabledReason={driveDisabledReason}
                  driveBusy={drive.busy}
                  onView={view}
                  onReparse={reparse}
                  onRemove={remove}
                  onSetType={setType}
                  headerAction={papers.length > 0 && (
                    <button
                      type="button"
                      onClick={reprocessAllPapers}
                      disabled={reprocessingAll || Boolean(busyId) || Boolean(uploading) || Boolean(reviewingMatchId)}
                      className="ml-1 inline-flex items-center gap-1 rounded-full border border-[#E2D8C7] bg-white px-2.5 py-1 text-[10px] font-medium text-[#2E4739] transition-colors hover:bg-[#F7F1E6] disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3 w-3 ${reprocessingAll ? "animate-spin" : ""}`} />
                      {reprocessingAll ? "Reprocessing…" : "Reprocess all"}
                    </button>
                  )}
                  globalBusy={reprocessingAll || Boolean(reviewingMatchId)}
                />

                <PastPaperEvidence
                  matches={matches}
                  materials={papers}
                  topics={topics}
                  onReview={onReviewMatch}
                  reviewingId={reviewingMatchId}
                  reviewingDisabled={Boolean(busyId) || reprocessingAll}
                />

                {pendingUnmatched.length > 0 && (
                  <UnmatchedQuestions
                    questions={pendingUnmatched.map((question) => ({
                      ...question,
                      material_name: papers.find((paper) => paper.id === question.material_id)?.file_name,
                    }))}
                    topics={topics}
                    onCreate={onCreateFromUnmatched}
                    onAssign={onAssignUnmatched}
                    assigningId={assigningQuestionId}
                    onCluster={onClusterUnmatched}
                    clustering={clustering}
                  />
                )}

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
                {t("panel.extraction_sources")} define and suggest topics. {t("panel.notes")} and {t("panel.past_papers").toLowerCase()} never create
                topics. Duplicates are detected by content hash. Files are stored privately.
              </p>
            </>
          )}
        </div>
      </SheetContent>

      <SuggestionReview
        open={reviewOpen}
        onOpenChange={setReviewOpen}
        suggestions={suggestions}
        onReview={onReviewAction}
        onReviewAll={onReviewAll}
      />

      <BaselinePrompt open={baselineOpen} onOpenChange={setBaselineOpen} files={candidateBaseline} onMark={onMarkBaseline} />

      <DrivePicker open={!!drivePicker} onClose={() => setDrivePicker(null)} onImport={importFromDrive} />

      <AlertDialog open={Boolean(confirmTarget)} onOpenChange={(o) => { if (!o) setConfirmTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{confirmTarget?.file_name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmTarget?.is_source
                ? "This removes the file from your sources."
                : "This removes the file from your materials."}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {confirmTarget?.is_source && (
            <div className="space-y-2">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#8A867C]">Its topics</p>
              <button
                type="button"
                onClick={() => setKeepTopics(true)}
                className={`flex w-full items-start gap-3 rounded-2xl border px-4 py-3 text-left transition-colors ${keepTopics ? "border-[#2E4739] bg-[#F0F4F0]" : "border-[#EFE7D9] bg-white hover:bg-[#FBF9F4]"}`}
              >
                <span className={`mt-0.5 flex h-4 w-4 flex-none items-center justify-center rounded-full border ${keepTopics ? "border-[#2E4739]" : "border-[#C9C2B4]"}`}>
                  {keepTopics && <span className="h-2 w-2 rounded-full bg-[#2E4739]" />}
                </span>
                <span>
                  <span className="block text-[12.5px] font-semibold text-[#1E2A24]">Keep the topics</span>
                  <span className="block text-[11px] text-[#6B6A60]">They stay in your plan, marked “source removed”.</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => setKeepTopics(false)}
                className={`flex w-full items-start gap-3 rounded-2xl border px-4 py-3 text-left transition-colors ${!keepTopics ? "border-[#E2705A] bg-[#FDF1ED]" : "border-[#EFE7D9] bg-white hover:bg-[#FBF9F4]"}`}
              >
                <span className={`mt-0.5 flex h-4 w-4 flex-none items-center justify-center rounded-full border ${!keepTopics ? "border-[#E2705A]" : "border-[#C9C2B4]"}`}>
                  {!keepTopics && <span className="h-2 w-2 rounded-full bg-[#E2705A]" />}
                </span>
                <span>
                  <span className="block text-[12.5px] font-semibold text-[#1E2A24]">Delete the topics too</span>
                  <span className="block text-[11px] text-[#6B6A60]">Permanently remove the topics from this file and their scheduled sessions.</span>
                </span>
              </button>
            </div>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => confirmTarget && doDelete(confirmTarget, confirmTarget?.is_source ? keepTopics : true)}
              className="bg-[#2E4739] text-[#FBF7F0] hover:bg-[#243a2e]"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={Boolean(paperDelete)} onOpenChange={(o) => { if (!o) setPaperDelete(null); }}>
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
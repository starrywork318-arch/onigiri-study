import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { asList } from "@/lib/list";
import { Plus, Trash2, ShieldCheck, FileText, Link as LinkIcon } from "lucide-react";
import { toast } from "sonner";

const TYPES = [
  ["guideline", "Hospital/institution guideline"],
  ["professor", "Professor's own material"],
  ["textbook", "Textbook"],
  ["notes", "Personal notes"],
  ["other", "Other"],
];

const TYPE_LABEL = Object.fromEntries(TYPES);

// Reliable sources: the AI prefers these for quiz/teach answers, above notes.
// Past papers are never answer truth. Sources here are active/inactive; an
// optional scope note records locality/institution. Adding is self-contained
// (uploads are private). Nothing is auto-added — the AI only proposes via the
// per-topic chatbox (SourceSuggestionChat), which the user accepts/rejects.
export default function ReliableSourcesSection({ examId, onChanged }) {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [type, setType] = useState("guideline");
  const [url, setUrl] = useState("");
  const [scope, setScope] = useState("");
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const items = asList(await base44.entities.ReliableSource.filter({ exam_id: examId }));
    setList(items.sort((a, b) => String(b.created_date || "").localeCompare(String(a.created_date || ""))));
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, [examId]);

  const save = async () => {
    if (!title.trim() || (!file && !url.trim())) {
      toast.error("Add a title and either a file or a URL.");
      return;
    }
    setSaving(true);
    try {
      let file_uri = null;
      let file_name = null;
      if (file) {
        const up = await base44.integrations.Core.UploadPrivateFile({ file });
        file_uri = up.file_uri;
        file_name = file.name;
      }
      await base44.entities.ReliableSource.create({
        exam_id: examId,
        title: title.trim().slice(0, 180),
        type,
        file_uri,
        file_name,
        url: url.trim() ? url.trim().slice(0, 500) : null,
        scope_note: scope.trim() ? scope.trim().slice(0, 400) : null,
        active: true,
      });
      setTitle("");
      setUrl("");
      setScope("");
      setFile(null);
      setOpen(false);
      await load();
      onChanged?.();
      toast.success("Reliable source added.");
    } catch {
      toast.error("Could not add that source.");
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (s) => {
    try {
      await base44.entities.ReliableSource.update(s.id, { active: !s.active });
      await load();
      onChanged?.();
    } catch {
      toast.error("Could not toggle that source.");
    }
  };

  const remove = async (s) => {
    try {
      await base44.entities.ReliableSource.delete(s.id);
      await load();
      onChanged?.();
      toast.success("Source removed.");
    } catch {
      toast.error("Could not remove that source.");
    }
  };

  return (
    <div className="rounded-2xl border border-[#EFE7D9] bg-white">
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#EFE7D9]">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#8A867C]">Reliable sources</p>
          <h3 className="mt-0.5 font-heading text-[15px] font-semibold text-[#1E2A24]">
            Sources the AI prefers for answers {list.length > 0 && <span className="text-[#B9AE9B]">({list.filter((s) => s.active).length}/{list.length})</span>}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#2E4739] px-3 py-1.5 text-[11px] font-semibold text-[#FBF7F0]"
        >
          <Plus className="h-3.5 w-3.5" /> Add
        </button>
      </div>

      {open && (
        <div className="space-y-2.5 px-4 py-3 border-b border-[#EFE7D9]">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title, e.g. General Hospital Medicine Guideline 2026" className="w-full rounded-xl border border-[#E2D8C7] bg-white px-3 py-2 text-[12px] outline-none focus:border-[#2E4739]" />
          <div className="grid grid-cols-2 gap-2">
            <select value={type} onChange={(e) => setType(e.target.value)} className="rounded-xl border border-[#E2D8C7] bg-white px-3 py-2 text-[12px]">
              {TYPES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
            </select>
            <input value={scope} onChange={(e) => setScope(e.target.value)} placeholder="Scope note (optional)" className="rounded-xl border border-[#E2D8C7] bg-white px-3 py-2 text-[12px] outline-none focus:border-[#2E4739]" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex items-center gap-2 rounded-xl border border-dashed border-[#E2D8C7] bg-[#FBF9F4] px-3 py-2 text-[11.5px] text-[#6B6A60]">
              <FileText className="h-3.5 w-3.5" />
              <span className="truncate">{file ? file.name : "Upload a file"}</span>
              <input type="file" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} />
            </label>
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="or paste a URL" className="rounded-xl border border-[#E2D8C7] bg-white px-3 py-2 text-[12px] outline-none focus:border-[#2E4739]" />
          </div>
          <button type="button" onClick={save} disabled={saving} className="w-full rounded-full bg-[#2E4739] py-2 text-[12px] font-semibold text-[#FBF7F0] disabled:opacity-50">
            {saving ? "Saving…" : "Add source (stored privately)"}
          </button>
        </div>
      )}

      <div className="px-4 py-3">
        {loading ? (
          <p className="text-[12px] text-[#8A867C]">Loading…</p>
        ) : list.length === 0 ? (
          <p className="text-[12px] text-[#8A867C]">No reliable sources yet. The AI will use your notes, then general knowledge (tagged “unverified”).</p>
        ) : (
          <ul className="space-y-1.5">
            {list.map((s) => (
              <li key={s.id} className="flex items-center gap-2.5 rounded-xl border border-[#EFE7D9] bg-[#FFFDF9] px-3 py-2">
                <ShieldCheck className={`h-4 w-4 shrink-0 ${s.active ? "text-[#2E4739]" : "text-[#C9C2B4]"}`} />
                <div className="min-w-0 flex-1">
                  <p className={`truncate text-[12.5px] font-medium ${s.active ? "text-[#1E2A24]" : "text-[#A9A296]"}`}>{s.title}</p>
                  <p className="truncate text-[10.5px] text-[#8A867C]">
                    {TYPE_LABEL[s.type] || s.type}
                    {s.scope_note ? ` · ${s.scope_note}` : ""}
                    {s.url ? " · url" : ""}
                    {s.file_name ? ` · ${s.file_name}` : ""}
                  </p>
                </div>
                <button type="button" onClick={() => toggle(s)} className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-medium ${s.active ? "bg-[#E8F0E9] text-[#2E4739]" : "bg-[#F1EADF] text-[#8A867C]"}`}>
                  {s.active ? "active" : "inactive"}
                </button>
                <button type="button" onClick={() => remove(s)} className="shrink-0 text-[#A9A296] hover:text-[#C2533B]" aria-label="Remove">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2.5 text-[10.5px] leading-relaxed text-[#A9A296]">
          Active reliable sources are the highest-priority ground truth for quiz and teach answers, above your notes. Past papers are never used as answer truth — only for question wording.
        </p>
      </div>
    </div>
  );
}
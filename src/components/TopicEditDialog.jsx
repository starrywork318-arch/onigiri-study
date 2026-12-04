import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { base44 } from "@/api/base44Client";
import { asList } from "@/lib/list";
import { toast } from "sonner";
import { useLabels } from "@/lib/LabelsContext";

const FAMILIARITY_OPTIONS = [
  ["never", "fam.never"],
  ["skimmed", "fam.skimmed"],
  ["recall", "fam.recall"],
  ["teach", "fam.teach"],
];

const PRIORITY_OPTIONS = [
  ["none", "Automatic"],
  ["high", "High priority"],
  ["medium", "Medium priority"],
  ["low", "Low priority"],
];

const CLASS_OPTIONS = [
  ["auto", "Automatic (Must/Optional)"],
  ["must", "Always Must Study"],
  ["optional", "Always Optional"],
];

const fieldClass =
  "mt-1 w-full rounded-xl border border-[#E2D8C7] bg-white px-3 py-2 text-[12.5px] outline-none focus:border-[#2E4739]";

export default function TopicEditDialog({ topic, open, onClose, onSaved }) {
  const { t } = useLabels();
  const [form, setForm] = useState(null);
  const [headings, setHeadings] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!topic) return;
    setForm({
      title: topic.title || "",
      summary: topic.summary || "",
      key_terms: (topic.key_terms || []).join(", "),
      frequency: topic.frequency || 0,
      familiarity: topic.familiarity || "never",
      last_revised_date: topic.last_revised_date || "",
      manual_priority: topic.manual_priority || "none",
      manual_classification: topic.manual_classification || "auto",
      parent_id: topic.parent_id || "",
      personal_notes: topic.personal_notes || "",
    });
    if (!topic.is_heading) {
      base44.entities.Topic
        .filter({ exam_id: topic.exam_id, is_heading: true })
        .then((res) => setHeadings(asList(res)))
        .catch(() => setHeadings([]));
    }
  }, [topic, open]);

  if (!topic || !form) return null;

  const set = (field) => (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }));

  const save = async () => {
    setSaving(true);
    try {
      const nextFreq = Math.max(0, Math.round(Number(form.frequency) || 0));
      await base44.entities.Topic.update(topic.id, {
        title: form.title.trim().slice(0, 180) || topic.title,
        summary: String(form.summary).slice(0, 1200),
        key_terms: String(form.key_terms)
          .split(",")
          .map((term) => term.trim())
          .filter(Boolean)
          .slice(0, 8),
        frequency: nextFreq,
        frequency_manual: nextFreq !== (Number(topic.frequency) || 0) ? true : Boolean(topic.frequency_manual),
        familiarity: form.familiarity,
        last_revised_date: form.last_revised_date || undefined,
        manual_priority: form.manual_priority,
        manual_classification: form.manual_classification,
        parent_id: topic.is_heading ? topic.parent_id : (form.parent_id || undefined),
        personal_notes: String(form.personal_notes).slice(0, 4000) || undefined,
      });
      toast.success("Topic updated.");
      onSaved?.();
      onClose?.();
    } catch {
      toast.error("Could not save the topic.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose?.(); }}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit topic</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <label className="block text-[11px] font-medium text-[#6B6A60]">
            Title
            <input value={form.title} onChange={set("title")} className={fieldClass} />
          </label>
          <label className="block text-[11px] font-medium text-[#6B6A60]">
            AI summary <span className="text-[#A9A296]">(extracted from your files — editable)</span>
            <textarea value={form.summary} onChange={set("summary")} rows={3} className={fieldClass + " resize-none"} />
          </label>
          <label className="block text-[11px] font-medium text-[#6B6A60]">
            Your notes <span className="text-[#A9A296]">(private — not used by the ranking or AI)</span>
            <textarea
              value={form.personal_notes}
              onChange={set("personal_notes")}
              rows={3}
              placeholder="Add your own notes, mnemonics or explanations…"
              className={fieldClass + " resize-none"}
            />
          </label>
          <label className="block text-[11px] font-medium text-[#6B6A60]">
            Key terms (comma separated)
            <input value={form.key_terms} onChange={set("key_terms")} className={fieldClass} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-[11px] font-medium text-[#6B6A60]">
              Past-paper frequency
              <input type="number" min="0" value={form.frequency} onChange={set("frequency")} className={fieldClass} />
            </label>
            <label className="block text-[11px] font-medium text-[#6B6A60]">
              Familiarity
              <select value={form.familiarity} onChange={set("familiarity")} className={fieldClass}>
                {FAMILIARITY_OPTIONS.map(([value, key]) => (
                  <option key={value} value={value}>{t(key)}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-[11px] font-medium text-[#6B6A60]">
              Manual priority
              <select value={form.manual_priority} onChange={set("manual_priority")} className={fieldClass}>
                {PRIORITY_OPTIONS.map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </label>
            <label className="block text-[11px] font-medium text-[#6B6A60]">
              Must / Optional
              <select value={form.manual_classification} onChange={set("manual_classification")} className={fieldClass}>
                {CLASS_OPTIONS.map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </label>
          </div>
          {!topic.is_heading && headings.length > 0 && (
            <label className="block text-[11px] font-medium text-[#6B6A60]">
              Move to category
              <select value={form.parent_id} onChange={set("parent_id")} className={fieldClass}>
                <option value="">Ungrouped</option>
                {headings.map((h) => (
                  <option key={h.id} value={h.id}>{h.title}</option>
                ))}
              </select>
            </label>
          )}
          <label className="block text-[11px] font-medium text-[#6B6A60]">
            Last revised
            <input type="date" value={form.last_revised_date} onChange={set("last_revised_date")} className={fieldClass} />
          </label>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
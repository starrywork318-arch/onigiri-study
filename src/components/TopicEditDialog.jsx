import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";
import { useLabels } from "@/lib/LabelsContext";

const FAMILIARITY_OPTIONS = [
  ["never", "fam.never"],
  ["skimmed", "fam.skimmed"],
  ["recall", "fam.recall"],
  ["teach", "fam.teach"],
];

const fieldClass =
  "mt-1 w-full rounded-xl border border-[#E2D8C7] bg-white px-3 py-2 text-[12.5px] outline-none focus:border-[#2E4739]";

export default function TopicEditDialog({ topic, open, onClose, onSaved }) {
  const { t } = useLabels();
  const [form, setForm] = useState(null);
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
    });
  }, [topic, open]);

  if (!topic || !form) return null;

  const set = (field) => (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }));

  const save = async () => {
    setSaving(true);
    try {
      await base44.entities.Topic.update(topic.id, {
        title: form.title.trim().slice(0, 180) || topic.title,
        summary: String(form.summary).slice(0, 1200),
        key_terms: String(form.key_terms)
          .split(",")
          .map((term) => term.trim())
          .filter(Boolean)
          .slice(0, 8),
        frequency: Math.max(0, Math.round(Number(form.frequency) || 0)),
        frequency_manual:
          Math.max(0, Math.round(Number(form.frequency) || 0)) !== (Number(topic.frequency) || 0)
            ? true
            : Boolean(topic.frequency_manual),
        familiarity: form.familiarity,
        last_revised_date: form.last_revised_date || undefined,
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
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit topic</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <label className="block text-[11px] font-medium text-[#6B6A60]">
            Title
            <input value={form.title} onChange={set("title")} className={fieldClass} />
          </label>
          <label className="block text-[11px] font-medium text-[#6B6A60]">
            Summary
            <textarea
              value={form.summary}
              onChange={set("summary")}
              rows={3}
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
              <input
                type="number"
                min="0"
                value={form.frequency}
                onChange={set("frequency")}
                className={fieldClass}
              />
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
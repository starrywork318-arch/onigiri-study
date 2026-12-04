import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { daysSince, formatLongDate, scheduleSkimRecheck } from "@/lib/scheduler";
import { toast } from "sonner";

function recencyTier(days) {
  if (days == null) return { label: "No date given", detail: "Pick the last time you looked at it." };
  if (days <= 7) return { label: "Revised this week", detail: "Still warm — treated as your strongest skim." };
  if (days <= 30) return { label: "Revised this month", detail: "Fading, but the shape is still there." };
  if (days <= 90) return { label: "Revised this term", detail: "Needs a proper pass soon." };
  return { label: "Distant memory", detail: "Treated almost like a new topic." };
}

export default function SkimPanel({ topic, onVerified }) {
  const [date, setDate] = useState(topic.last_revised_date || "");
  const [saving, setSaving] = useState(false);

  const days = date ? daysSince(date) : null;
  const tier = recencyTier(days);
  const alreadyStronger = topic.familiarity === "teach" || topic.familiarity === "recall";

  const save = async () => {
    if (!date) {
      toast.error("Choose the date you last revised this topic.");
      return;
    }
    setSaving(true);
    try {
      await base44.entities.Topic.update(topic.id, {
        last_revised_date: date,
        familiarity: alreadyStronger ? topic.familiarity : "skimmed",
        verification_method: alreadyStronger ? topic.verification_method : "skim",
        ...(alreadyStronger ? {} : scheduleSkimRecheck()),
      });
      toast.success("Revision date saved — the schedule has been re-weighted.");
      onVerified?.();
    } catch (error) {
      toast.error("Could not save that date. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-[22px] border border-[#E2D8C7] bg-white">
      <div className="border-b border-[#EFE7D9] px-5 py-3">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8A867C]">Method 3</p>
        <h3 className="mt-1 font-heading text-[17px] font-semibold text-[#1E2A24]">When did you last revise it?</h3>
        <p className="mt-1 text-[12px] leading-relaxed text-[#6B6A60]">
          For topics you have only skimmed. The more recent the revision, the stronger the level, and the longer
          the first gap before it comes back.
        </p>
      </div>

      <div className="space-y-3 px-5 py-4">
        <div>
          <label className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#8A867C]">
            Last revised on
          </label>
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className="mt-1 w-full rounded-xl border border-[#E2D8C7] bg-white px-3 py-2 text-[12.5px] outline-none focus:border-[#2E4739]"
          />
        </div>

        <div className="rounded-2xl bg-[#FBF7F0] px-4 py-3">
          <p className="text-[12.5px] font-semibold text-[#1E2A24]">{tier.label}</p>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#6B6A60]">{tier.detail}</p>
          {date && (
            <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.1em] text-[#A9A296]">
              {formatLongDate(date)} · {days} day{days === 1 ? "" : "s"} ago
            </p>
          )}
        </div>

        {alreadyStronger && (
          <p className="text-[11.5px] leading-relaxed text-[#8A867C]">
            You are already verified at a higher level — saving only updates the revision date.
          </p>
        )}

        <button
          type="button"
          onClick={save}
          disabled={saving || !date}
          className="w-full rounded-full bg-[#2E4739] py-2.5 text-[12.5px] font-semibold text-[#FBF7F0] disabled:opacity-60"
        >
          {saving ? "Saving…" : "Save and re-weight the schedule"}
        </button>
      </div>
    </div>
  );
}
import { useState } from "react";
import { selfRateTopic } from "@/lib/study-fns";
import { daysSince } from "@/lib/scheduler";
import { toast } from "sonner";

const LEVELS = [
  { id: "never", label: "Never heard of it", hint: "Maps to Again (rating 1)." },
  { id: "skimmed", label: "Skimmed", hint: "Recency-based — pick when you last revised it." },
  { id: "recall", label: "Can recall it", hint: "Pick your confidence." },
  { id: "teach", label: "Can teach it", hint: "Pick your confidence." },
];

const CONFIDENCE = [
  { id: 1, label: "Again", hint: "I'd fail it right now." },
  { id: 2, label: "Hard", hint: "I'd need a moment to recall it." },
  { id: 3, label: "Good", hint: "I know it, but it takes effort." },
  { id: 4, label: "Easy", hint: "I could explain this without hesitation." },
];

function recencyLabel(days) {
  if (days == null) return "Pick the date you last revised it.";
  if (days <= 7) return "Revised this week — strongest skim.";
  if (days <= 30) return "Revised this month — fading.";
  if (days <= 90) return "Revised this term — needs a pass soon.";
  return "Distant memory — almost like new.";
}

// Reusable self-rate picker. The user's own again/hard/good/easy choice is
// passed straight into FSRS as the rating (1/2/3/4). "Not sure" hands off to
// the existing quiz or teach-it (caller decides where that opens).
export default function FamiliarityPicker({ topic, onSaved, onTest }) {
  const [level, setLevel] = useState(null);
  const [rating, setRating] = useState(null);
  const [date, setDate] = useState(topic.last_revised_date || "");
  const [saving, setSaving] = useState(false);

  const canSave =
    level === "never" ||
    (level === "skimmed" && date) ||
    ((level === "recall" || level === "teach") && rating != null);

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      const r = await selfRateTopic({
        data: {
          topicId: topic.id,
          level,
          rating: rating || undefined,
          lastRevisedDate: level === "skimmed" ? date : undefined,
        },
      });
      toast.success(`Set to “${level}” · rating ${r.rating} · re-check ${r.recheck_at || "—"}.`);
      onSaved?.();
      setLevel(null);
      setRating(null);
    } catch {
      toast.error("Could not save that rating.");
    } finally {
      setSaving(false);
    }
  };

  const days = date ? daysSince(date) : null;

  return (
    <div className="rounded-[22px] border border-[#E2D8C7] bg-white">
      <div className="border-b border-[#EFE7D9] px-5 py-3">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8A867C]">Self-rate</p>
        <h3 className="mt-1 font-heading text-[17px] font-semibold text-[#1E2A24]">Set familiarity yourself</h3>
        <p className="mt-1 text-[12px] leading-relaxed text-[#6B6A60]">
          Pick a level and your confidence — it feeds the FSRS rating directly. Or take the quiz / teach-it if you’re not sure.
        </p>
      </div>

      <div className="space-y-3 px-5 py-4">
        <div className="grid grid-cols-2 gap-2">
          {LEVELS.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => setLevel(l.id)}
              className={`rounded-2xl border px-3 py-2.5 text-left transition-colors ${
                level === l.id ? "border-[#2E4739] bg-[#F0F4F0]" : "border-[#EFE7D9] bg-white hover:bg-[#FBF9F4]"
              }`}
            >
              <span className="block text-[12.5px] font-semibold text-[#1E2A24]">{l.label}</span>
              <span className="block text-[10.5px] text-[#8A867C]">{l.hint}</span>
            </button>
          ))}
        </div>

        {level === "skimmed" && (
          <div className="rounded-2xl bg-[#FBF7F0] px-4 py-3">
            <label className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#8A867C]">Last revised on</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#E2D8C7] bg-white px-3 py-2 text-[12.5px] outline-none focus:border-[#2E4739]"
            />
            <p className="mt-1.5 text-[11px] text-[#6B6A60]">
              {recencyLabel(days)}
              {days != null && <span className="font-mono text-[10px] text-[#A9A296]"> · {days} day{days === 1 ? "" : "s"} ago</span>}
            </p>
          </div>
        )}

        {(level === "recall" || level === "teach") && (
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#8A867C]">Your confidence (sets the FSRS rating)</p>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              {CONFIDENCE.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setRating(c.id)}
                  className={`rounded-2xl border px-3 py-2.5 text-left transition-colors ${
                    rating === c.id ? "border-[#2E4739] bg-[#F0F4F0]" : "border-[#EFE7D9] bg-white hover:bg-[#FBF9F4]"
                  }`}
                >
                  <span className="block text-[12.5px] font-semibold text-[#1E2A24]">
                    {c.label} <span className="font-mono text-[10px] text-[#A9A296]">· {c.id}</span>
                  </span>
                  <span className="block text-[10.5px] text-[#8A867C]">{c.hint}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-[#EFE7D9] pt-3">
          <button
            type="button"
            onClick={save}
            disabled={saving || !canSave}
            className="rounded-full bg-[#2E4739] px-4 py-2 text-[12.5px] font-semibold text-[#FBF7F0] disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save rating"}
          </button>
          <span className="text-[11px] text-[#8A867C]">Not sure?</span>
          <button
            type="button"
            onClick={() => onTest?.("recall")}
            className="rounded-full border border-[#E2D8C7] px-3 py-1.5 text-[11px] text-[#2E4739] hover:bg-[#F1EADF]"
          >
            Take 40-Q quiz
          </button>
          <button
            type="button"
            onClick={() => onTest?.("teach")}
            className="rounded-full border border-[#E2D8C7] px-3 py-1.5 text-[11px] text-[#2E4739] hover:bg-[#F1EADF]"
          >
            Teach it
          </button>
        </div>
      </div>
    </div>
  );
}
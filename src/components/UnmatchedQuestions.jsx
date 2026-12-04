import { useState } from "react";
import { Plus } from "lucide-react";
import { Label } from "@/lib/LabelsContext";

export default function UnmatchedQuestions({ questions = [], onCreate }) {
  const [heading, setHeading] = useState({});
  if (!questions.length) return null;

  return (
    <section className="rounded-2xl border border-[#EFE7D9] bg-[#FFFDF9] p-4">
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#8A867C]">
        <Label k="panel.unmatched" />
      </p>
      <p className="mt-1 text-[11.5px] text-[#6B6A60]">
        {questions.length} past-paper question{questions.length === 1 ? "" : "s"} matched no existing topic.
      </p>
      <ul className="mt-2 space-y-2">
        {questions.map((u) => (
          <li key={u.id} className="rounded-xl border border-[#EFE7D9] bg-white p-2.5">
            <p className="text-[12px] text-[#1E2A24]">{u.question_text}</p>
            <div className="mt-1.5 flex gap-1.5">
              <input
                value={heading[u.id] || ""}
                onChange={(e) => setHeading((h) => ({ ...h, [u.id]: e.target.value }))}
                placeholder="Grand heading (optional)"
                className="min-w-0 flex-1 rounded-lg border border-[#E2D8C7] px-2 py-1 text-[11px] outline-none focus:border-[#2E4739]"
              />
              <button
                type="button"
                onClick={() => onCreate(u.id, heading[u.id])}
                className="inline-flex items-center gap-1 rounded-full bg-[#2E4739] px-2.5 py-1 text-[10.5px] font-medium text-[#FBF7F0]"
              >
                <Plus className="h-3 w-3" strokeWidth={2.2} />
                Create topic
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
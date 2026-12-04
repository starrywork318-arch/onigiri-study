import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { asList } from "@/lib/list";
import { sourceSuggestionTurn } from "@/lib/reliable-sources";
import { Check, X, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";

// Per-topic chatbox for an AI-proposed reliable source. The AI proposes a
// candidate when it notices a locality/professor-specific guidance gap during
// quiz generation; nothing is added automatically. The user can ask "why this
// one", propose an alternative, accept (adds to reliable sources) or reject
// (never re-proposed for this topic).
export default function SourceSuggestionChat({ examId, topicId }) {
  const [pending, setPending] = useState([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(null);

  const load = async () => {
    const items = asList(await base44.entities.SourceSuggestion.filter({ exam_id: examId, topic_id: topicId, status: "pending" }));
    setPending(items);
  };
  useEffect(() => {
    load();
  }, [examId, topicId]);

  if (!pending.length) return null;

  const send = async (s) => {
    if (!msg.trim() || busy) return;
    setBusy(s.id);
    try {
      await sourceSuggestionTurn({ data: { suggestionId: s.id, message: msg } });
      setMsg("");
      await load();
    } catch {
      toast.error("Couldn't send.");
    } finally {
      setBusy(null);
    }
  };

  const accept = async (s) => {
    try {
      const created = await base44.entities.ReliableSource.create({
        exam_id: examId,
        title: s.candidate_title,
        type: s.candidate_type || "guideline",
        url: s.candidate_url || null,
        scope_note: "",
        active: true,
      });
      await base44.entities.SourceSuggestion.update(s.id, { status: "accepted", created_source_id: created.id });
      toast.success(`Added “${s.candidate_title}” to reliable sources.`);
      await load();
    } catch {
      toast.error("Couldn't accept.");
    }
  };

  const reject = async (s) => {
    try {
      await base44.entities.SourceSuggestion.update(s.id, { status: "rejected" });
      toast("Suggestion rejected — won't be proposed again for this topic.");
      await load();
    } catch {
      toast.error("Couldn't reject.");
    }
  };

  return (
    <div className="mt-5 space-y-3">
      {pending.map((s) => (
        <div key={s.id} className="rounded-2xl border border-[#E0D6F2] bg-[#F7F3FC] p-4">
          <div className="flex items-start gap-2">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#6B4FAE]" />
            <div className="min-w-0 flex-1">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#8A867C]">Suggested reliable source</p>
              <p className="mt-0.5 text-[13px] font-semibold text-[#1E2A24]">{s.candidate_title}</p>
              <p className="text-[10.5px] text-[#8A867C]">{s.candidate_type || "guideline"}{s.candidate_url ? ` · ${s.candidate_url}` : ""}</p>
            </div>
          </div>

          <div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto">
            {(Array.isArray(s.messages) ? s.messages : []).map((m, i) => (
              <p key={i} className={`text-[12px] leading-relaxed ${m.role === "user" ? "text-[#1E2A24]" : "text-[#6B4FAE]"}`}>
                <span className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-[#A9A296]">{m.role === "user" ? "you" : "ai"} · </span>
                {m.content}
              </p>
            ))}
          </div>

          <div className="mt-2 flex items-center gap-1.5">
            <input
              value={msg}
              onChange={(e) => setMsg(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); send(s); } }}
              placeholder="Ask “why this one”, propose an alternative…"
              className="min-w-0 flex-1 rounded-full border border-[#E0D6F2] bg-white px-3 py-1.5 text-[12px] outline-none focus:border-[#6B4FAE]"
            />
            <button type="button" onClick={() => send(s)} disabled={busy === s.id} className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#2E4739] text-[#FBF7F0] disabled:opacity-50">
              <Send className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-2 flex items-center gap-2">
            <button type="button" onClick={() => accept(s)} className="inline-flex items-center gap-1.5 rounded-full bg-[#2E4739] px-3 py-1.5 text-[11.5px] font-semibold text-[#FBF7F0]">
              <Check className="h-3.5 w-3.5" /> Add to reliable sources
            </button>
            <button type="button" onClick={() => reject(s)} className="inline-flex items-center gap-1.5 rounded-full border border-[#E2D8C7] bg-white px-3 py-1.5 text-[11.5px] text-[#8A867C] hover:bg-[#F1EADF]">
              <X className="h-3.5 w-3.5" /> Decline
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
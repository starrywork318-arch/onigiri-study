import { useState } from "react";
import { Loader2, Send, Sparkles } from "lucide-react";
import { teachTurn, evaluateTeach } from "@/lib/study-fns";
import { useLabels } from "@/lib/LabelsContext";
import { toast } from "sonner";

export default function TeachPanel({ topic, onVerified }) {
  const { t } = useLabels();
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [verdict, setVerdict] = useState(null);

  const userTurns = messages.filter((message) => message.role === "user").length;

  const start = async () => {
    setBusy(true);
    try {
      const result = await teachTurn({ data: { topicId: topic.id, messages: [] } });
      setMessages([{ role: "assistant", content: result.reply }]);
    } catch (error) {
      toast.error("The learner did not join. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    const text = draft.trim();
    if (!text || busy) return;
    const next = [...messages, { role: "user", content: text }];
    setMessages(next);
    setDraft("");
    setBusy(true);
    try {
      const result = await teachTurn({ data: { topicId: topic.id, messages: next } });
      setMessages([...next, { role: "assistant", content: result.reply }]);
    } catch (error) {
      toast.error("That message did not go through. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const check = async () => {
    setChecking(true);
    try {
      const result = await evaluateTeach({ data: { topicId: topic.id, messages } });
      setVerdict(result);
      if (result.passed) onVerified?.();
    } catch (error) {
      toast.error("Could not grade that explanation. Try again.");
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="rounded-[22px] border border-[#E2D8C7] bg-white">
      <div className="border-b border-[#EFE7D9] px-5 py-3">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8A867C]">Method 1</p>
        <h3 className="mt-1 font-heading text-[17px] font-semibold text-[#1E2A24]">Teach it to an AI learner</h3>
        <p className="mt-1 text-[12px] leading-relaxed text-[#6B6A60]">
          Explain the topic to someone who has never studied it. They will ask questions. When your explanation
          holds up, the topic is verified as “{t("fam.teach")}”.
        </p>
      </div>

      <div className="max-h-[380px] space-y-3 overflow-y-auto px-5 py-4">
        {messages.length === 0 && (
          <div className="rounded-2xl bg-[#FBF7F0] px-4 py-6 text-center">
            <Sparkles className="mx-auto h-5 w-5 text-[#C4BAAB]" strokeWidth={1.6} />
            <p className="mt-2 text-[12px] text-[#8A867C]">
              Start with the basics: what it is, why it matters, how it works.
            </p>
          </div>
        )}
        {messages.map((message, index) => (
          <div
            key={`${message.role}-${index}`}
            className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <p
              className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[12.5px] leading-relaxed ${
                message.role === "user"
                  ? "bg-[#2E4739] text-[#FBF7F0]"
                  : "border border-[#EFE7D9] bg-[#FFFDF9] text-[#1E2A24]"
              }`}
            >
              {message.content}
            </p>
          </div>
        ))}
        {busy && (
          <p className="flex items-center gap-2 text-[11.5px] text-[#8A867C]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> thinking…
          </p>
        )}
      </div>

      {verdict && (
        <div
          className={`mx-5 mb-3 rounded-2xl border p-3.5 ${
            verdict.passed ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50"
          }`}
        >
          <p className={`text-[12.5px] font-semibold ${verdict.passed ? "text-emerald-800" : "text-amber-800"}`}>
            {verdict.passed ? `Verified · ${verdict.score}/100` : `Not yet · ${verdict.score}/100`}
          </p>
          <p className="mt-1 text-[12px] leading-relaxed text-[#4A4A44]">{verdict.verdict}</p>
          {verdict.gaps?.length > 0 && (
            <ul className="mt-2 space-y-0.5">
              {verdict.gaps.map((gap) => (
                <li key={gap} className="text-[11.5px] text-[#6B6A60]">
                  • {gap}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="border-t border-[#EFE7D9] px-4 py-3">
        {messages.length === 0 ? (
          <button
            type="button"
            onClick={start}
            disabled={busy}
            className="w-full rounded-full bg-[#2E4739] py-2.5 text-[12.5px] font-semibold text-[#FBF7F0] disabled:opacity-60"
          >
            {busy ? "Finding a learner…" : "Start the conversation"}
          </button>
        ) : (
          <div className="space-y-2">
            <div className="flex gap-2">
              <input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") send();
                }}
                placeholder="Explain the next part…"
                className="min-w-0 flex-1 rounded-full border border-[#E2D8C7] bg-white px-3.5 py-2 text-[12.5px] outline-none focus:border-[#2E4739]"
              />
              <button
                type="button"
                onClick={send}
                disabled={busy || !draft.trim()}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#2E4739] text-[#FBF7F0] disabled:opacity-40"
              >
                <Send className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>
            <button
              type="button"
              onClick={check}
              disabled={checking || userTurns < 2}
              className="w-full rounded-full border border-[#2E4739] py-2 text-[12px] font-semibold text-[#2E4739] disabled:opacity-40"
            >
              {checking ? "Checking your explanation…" : `Check my explanation (${userTurns}/2 turns)`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
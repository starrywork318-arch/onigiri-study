import { useState } from "react";
import { Loader2 } from "lucide-react";
import { generateRecallQuiz, gradeRecallQuiz } from "@/lib/study-fns";
import { useLabels } from "@/lib/LabelsContext";
import { toast } from "sonner";

export default function RecallPanel({ topic, onVerified }) {
  const { t } = useLabels();
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState([]);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [grading, setGrading] = useState(false);

  const start = async () => {
    setBusy(true);
    setResult(null);
    try {
      const response = await generateRecallQuiz({ data: { topicId: topic.id } });
      setQuestions(response.questions);
      setAnswers(new Array(response.questions.length).fill(""));
    } catch (error) {
      toast.error("Could not build the question set. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const setAnswer = (index, value) => {
    setAnswers((prev) => {
      const next = [...prev];
      next[index] = value;
      return next;
    });
  };

  const submit = async () => {
    setGrading(true);
    try {
      const response = await gradeRecallQuiz({ data: { topicId: topic.id, questions, answers } });
      setResult(response);
      if (response.passed) onVerified?.();
      else toast.error(`Scored ${response.score}/${response.total}. You need 70% to move up.`);
    } catch (error) {
      toast.error("Could not grade the answers. Try again.");
    } finally {
      setGrading(false);
    }
  };

  const answered = answers.filter((answer) => answer.trim().length > 0).length;

  return (
    <div className="rounded-[22px] border border-[#E2D8C7] bg-white">
      <div className="border-b border-[#EFE7D9] px-5 py-3">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8A867C]">Method 2</p>
        <h3 className="mt-1 font-heading text-[17px] font-semibold text-[#1E2A24]">40-question recall test</h3>
        <p className="mt-1 text-[12px] leading-relaxed text-[#6B6A60]">
          Forty short answers written in the style of your past papers. Score 70% or more and the topic is
          verified as “{t("fam.recall")}”.
        </p>
      </div>

      {questions.length === 0 ? (
        <div className="px-5 py-6">
          <button
            type="button"
            onClick={start}
            disabled={busy}
            className="w-full rounded-full bg-[#2E4739] py-2.5 text-[12.5px] font-semibold text-[#FBF7F0] disabled:opacity-60"
          >
            {busy ? "Writing 40 questions…" : "Generate 40 questions"}
          </button>
          {busy && (
            <p className="mt-2 flex items-center justify-center gap-2 text-[11px] text-[#8A867C]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> this takes a moment
            </p>
          )}
        </div>
      ) : (
        <>
          <div className="max-h-[440px] space-y-3 overflow-y-auto px-5 py-4">
            {questions.map((question, index) => {
              const graded = result?.results?.find((item) => item.id === question.id);
              return (
                <div key={question.id}>
                  <p className="text-[12px] font-medium text-[#1E2A24]">
                    {index + 1}. {question.question}
                  </p>
                  {question.source && (
                    <p className={`mt-0.5 font-mono text-[9.5px] ${question.source === "reliable" ? "text-[#2E4739]" : question.source === "notes" ? "text-[#A9A296]" : "text-[#C2533B]"}`}>
                      {question.source === "reliable" ? `reliable source · ${question.source_title || ""}` : question.source === "notes" ? `notes · ${question.source_file || ""}` : "unverified — not grounded in your sources"}
                    </p>
                  )}
                  {question.original_question && (
                    <p className="mt-0.5 text-[10.5px] italic text-[#8A867C]">&ldquo;{String(question.original_question).slice(0, 120)}&rdquo;</p>
                  )}
                  <input
                    value={answers[index] || ""}
                    onChange={(event) => setAnswer(index, event.target.value)}
                    placeholder="Short answer…"
                    className={`mt-1 w-full rounded-xl border px-3 py-1.5 text-[12px] outline-none ${
                      graded
                        ? graded.correct
                          ? "border-emerald-300 bg-emerald-50"
                          : "border-rose-300 bg-rose-50"
                        : "border-[#E2D8C7] bg-white focus:border-[#2E4739]"
                    }`}
                  />
                </div>
              );
            })}
          </div>

          {result && (
            <div
              className={`mx-5 mb-3 rounded-2xl border p-3.5 ${
                result.passed ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50"
              }`}
            >
              <p className={`text-[12.5px] font-semibold ${result.passed ? "text-emerald-800" : "text-amber-800"}`}>
                {result.score} / {result.total} correct
                {result.passed ? " · verified" : " · 70% needed to move up"}
              </p>
            </div>
          )}

          <div className="border-t border-[#EFE7D9] px-4 py-3">
            <button
              type="button"
              onClick={submit}
              disabled={grading || answered === 0}
              className="w-full rounded-full bg-[#2E4739] py-2.5 text-[12.5px] font-semibold text-[#FBF7F0] disabled:opacity-60"
            >
              {grading ? "Marking…" : `Submit ${answered}/${questions.length} answers`}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
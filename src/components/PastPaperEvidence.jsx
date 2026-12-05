import { useMemo } from "react";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";

const STATUS_LABEL = {
  auto_accepted: "Accepted automatically",
  pending: "Needs review",
  accepted: "Accepted",
  rejected: "Rejected",
};

export default function PastPaperEvidence({
  matches = [],
  materials = [],
  topics = [],
  onReview,
  reviewingId,
  reviewingDisabled = false,
}) {
  const grouped = useMemo(() => {
    const materialById = new Map(materials.map((material) => [material.id, material]));
    const topicById = new Map(topics.map((topic) => [topic.id, topic]));
    const groups = new Map();
    for (const match of matches) {
      const material = materialById.get(match.material_id);
      const topic = topicById.get(match.topic_id);
      if (!material || !topic || topic.is_heading) continue;
      if (!groups.has(material.id)) groups.set(material.id, { material, rows: [] });
      groups.get(material.id).rows.push({ ...match, topic });
    }
    return [...groups.values()];
  }, [matches, materials, topics]);
  const pendingCount = matches.filter((match) => match.review_status === "pending").length;

  if (!matches.length) return null;

  return (
    <section className="rounded-2xl border border-[#EFE7D9] bg-[#FFFDF9] p-4">
      <div>
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#8A867C]">Question-level evidence</p>
        <p className="mt-1 text-[11.5px] text-[#6B6A60]">
          {matches.length} question-to-topic match{matches.length === 1 ? "" : "es"}
          {pendingCount ? ` · ${pendingCount} awaiting review` : ""}
        </p>
        <p className="mt-1 text-[10.5px] text-[#A9A296]">Matches at 85% confidence or higher with supporting evidence are accepted automatically.</p>
      </div>
      {grouped.length === 0 ? (
        <p className="mt-3 text-[11.5px] text-[#8A867C]">No evidence records are linked to current papers and topics.</p>
      ) : (
        <div className="mt-3 space-y-2">
          {grouped.map(({ material, rows }) => (
            <details key={material.id} open={rows.some((match) => match.review_status === "pending")} className="rounded-xl border border-[#EFE7D9] bg-white">
              <summary className="cursor-pointer px-3 py-2.5 text-[12px] font-medium text-[#1E2A24]">
                {material.file_name} <span className="ml-1 font-mono text-[10px] text-[#A9A296]">{rows.length} match{rows.length === 1 ? "" : "es"}</span>
              </summary>
              <ul className="space-y-2 border-t border-[#F3EBDE] p-2.5">
                {rows.map((match) => {
                  const confidence = Math.round(Math.max(0, Math.min(1, Number(match.confidence) || 0)) * 100);
                  return (
                    <li key={match.id} className="rounded-lg border border-[#F3EBDE] bg-[#FFFDF9] p-2.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-mono text-[10.5px] text-[#6B6A60]">
                          {match.question_ref || "Question"}{match.page_number ? ` · p.${match.page_number}` : ""}
                        </span>
                        <span className="rounded-full bg-[#EAF0F6] px-1.5 py-0.5 text-[9px] text-[#3B6EA2]">{match.topic.title}</span>
                        <span className="font-mono text-[9px] text-[#8A867C]">{confidence}% · {STATUS_LABEL[match.review_status] || match.review_status}</span>
                      </div>
                      <p className="mt-1 text-[11.5px] text-[#1E2A24]">{match.question_text}</p>
                      <p className="mt-1 text-[10.5px] text-[#6B6A60]">Evidence: {match.evidence || "No explanation supplied."}</p>
                      {match.review_status === "pending" && (
                        <div className="mt-2 flex gap-1.5">
                          <Button size="sm" className="h-7 bg-[#2E4739] px-2.5 text-[10.5px] text-[#FBF7F0] hover:bg-[#243a2e]" disabled={reviewingId === match.id || reviewingDisabled} onClick={() => onReview(match.id, "accept")}>
                            <Check className="mr-1 h-3 w-3" /> Accept
                          </Button>
                          <Button size="sm" variant="outline" className="h-7 px-2.5 text-[10.5px]" disabled={reviewingId === match.id || reviewingDisabled} onClick={() => onReview(match.id, "reject")}>
                            <X className="mr-1 h-3 w-3" /> Reject
                          </Button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </details>
          ))}
        </div>
      )}
    </section>
  );
}

import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import FamiliarityBadge from "@/components/FamiliarityBadge";
import { formatDayLabel } from "@/lib/scheduler";

export default function TopicTable({ topics = [], schedule = [] }) {
  const maxFrequency = topics.reduce((max, topic) => Math.max(max, Number(topic.frequency) || 0), 1);

  const nextReview = (topicId) => {
    const day = schedule.find((entry) =>
      [...entry.must, ...entry.optional].some((item) => item.topic?.id === topicId)
    );
    return day ? formatDayLabel(day.date) : "—";
  };

  if (topics.length === 0) {
    return (
      <p className="rounded-[22px] border border-[#E2D8C7] bg-[#FFFDF9] px-5 py-8 text-center text-[12.5px] text-[#8A867C]">
        No topics yet. Upload your notes or a past paper above.
      </p>
    );
  }

  return (
    <div className="overflow-hidden rounded-[22px] border border-[#E2D8C7] bg-white">
      <div className="hidden grid-cols-[1fr_120px_150px_110px_40px] gap-3 border-b border-[#EFE7D9] bg-[#FBF7F0] px-4 py-2 font-mono text-[9.5px] uppercase tracking-[0.14em] text-[#8A867C] md:grid">
        <span>Topic</span>
        <span>Past papers</span>
        <span>Familiarity</span>
        <span>Next review</span>
        <span />
      </div>
      <div className="divide-y divide-[#F3EBDE]">
        {topics.map((topic) => (
          <Link
            key={topic.id}
            to="/topics/$topicId"
            params={{ topicId: topic.id }}
            className="grid grid-cols-1 items-center gap-2 px-4 py-3 transition-colors hover:bg-[#FBF7F0] md:grid-cols-[1fr_120px_150px_110px_40px] md:gap-3"
          >
            <div className="min-w-0">
              <p className="truncate text-[13.5px] font-medium text-[#1E2A24]">{topic.title}</p>
              {topic.summary && (
                <p className="mt-0.5 line-clamp-1 text-[11px] text-[#8A867C]">{topic.summary}</p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <div className="h-1 w-14 overflow-hidden rounded-full bg-[#F1EADF]">
                <div
                  className="h-full rounded-full bg-[#E2705A]"
                  style={{ width: `${Math.min(100, ((Number(topic.frequency) || 0) / maxFrequency) * 100)}%` }}
                />
              </div>
              <span className="font-mono text-[11px] text-[#6B6A60]">{topic.frequency || 0}×</span>
            </div>
            <div>
              <FamiliarityBadge level={topic.familiarity} />
            </div>
            <div className="font-mono text-[11px] text-[#6B6A60]">{nextReview(topic.id)}</div>
            <div className="flex justify-end">
              <ArrowRight className="h-4 w-4 text-[#C4BAAB]" strokeWidth={1.8} />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
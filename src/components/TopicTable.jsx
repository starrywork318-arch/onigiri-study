import TopicRow from "@/components/TopicRow";
import { formatDayLabel } from "@/lib/scheduler";

export default function TopicTable({ topics = [], schedule = [], onChange }) {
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
      <div className="hidden grid-cols-[1fr_120px_150px_110px_96px] gap-3 border-b border-[#EFE7D9] bg-[#FBF7F0] px-4 py-2 font-mono text-[9.5px] uppercase tracking-[0.14em] text-[#8A867C] md:grid">
        <span>Topic</span>
        <span>Past papers</span>
        <span>Familiarity</span>
        <span>Next review</span>
        <span />
      </div>
      <div className="divide-y divide-[#F3EBDE]">
        {topics.map((topic) => (
          <TopicRow
            key={topic.id}
            topic={topic}
            maxFrequency={maxFrequency}
            nextReview={nextReview(topic.id)}
            onChange={onChange}
          />
        ))}
      </div>
    </div>
  );
}
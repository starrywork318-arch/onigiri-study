import { useState } from "react";
import TopicRow from "@/components/TopicRow";
import HeadingRow from "@/components/HeadingRow";
import { formatDayLabel } from "@/lib/scheduler";

export default function TopicTable({ topics = [], schedule = [], onChange, onDeleteTopic, onDeleteHeading }) {
  const [expanded, setExpanded] = useState({});

  const headings = topics.filter((t) => t.is_heading);
  const leaves = topics.filter((t) => !t.is_heading);
  const byParent = {};
  leaves.forEach((topic) => {
    const key = topic.parent_id || "__orphan";
    (byParent[key] ||= []).push(topic);
  });

  const maxFrequency = leaves.reduce((max, topic) => Math.max(max, Number(topic.frequency) || 0), 1);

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

  const orphans = byParent["__orphan"] || [];
  const toggle = (id) => setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));

  return (
    <div className="overflow-hidden rounded-[22px] border border-[#E2D8C7] bg-white">
      {headings.map((heading) => {
        const children = byParent[heading.id] || [];
        const isOpen = Boolean(expanded[heading.id]);
        return (
          <div key={heading.id} className="border-b border-[#F3EBDE] last:border-0">
            <HeadingRow
              heading={heading}
              children={children}
              expanded={isOpen}
              onToggle={() => toggle(heading.id)}
              onChange={onChange}
              onDeleteHeading={onDeleteHeading}
            />
            {isOpen && (
              <div className="divide-y divide-[#F7F1E6] bg-[#FCFAF5]">
                {children.length === 0 ? (
                  <p className="px-5 py-3 text-[11.5px] text-[#A9A296]">
                    No subtopics yet — use “Add subtopics with AI” on the heading.
                  </p>
                ) : (
                  children.map((topic) => (
                    <TopicRow
                      key={topic.id}
                      topic={topic}
                      maxFrequency={maxFrequency}
                      nextReview={nextReview(topic.id)}
                      onChange={onChange}
                      onDelete={onDeleteTopic}
                      indent
                    />
                  ))
                )}
              </div>
            )}
          </div>
        );
      })}

      {orphans.length > 0 && (
        <div className="border-b border-[#F3EBDE] last:border-0">
          <div className="flex items-center gap-2 bg-[#FBF7F0] px-4 py-2.5">
            <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[#8A867C]">Ungrouped</span>
            <span className="font-mono text-[10px] text-[#B9AE9B]">{orphans.length}</span>
          </div>
          <div className="divide-y divide-[#F7F1E6]">
            {orphans.map((topic) => (
              <TopicRow
                key={topic.id}
                topic={topic}
                maxFrequency={maxFrequency}
                nextReview={nextReview(topic.id)}
                onChange={onChange}
                onDelete={onDeleteTopic}
                indent
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
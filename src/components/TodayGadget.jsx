import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Flame, Leaf } from "lucide-react";
import FamiliarityBadge from "@/components/FamiliarityBadge";

function TopicRow({ topic, tone }) {
  return (
    <Link
      to="/topics/$topicId"
      params={{ topicId: topic.id }}
      className="group flex items-start gap-3 rounded-2xl px-3 py-2.5 transition-colors hover:bg-[#F7F1E6]"
    >
      <span
        className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
          tone === "must" ? "bg-[#E2705A]" : "bg-[#B9AE9B]"
        }`}
      />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-3">
          <span className="truncate text-[13.5px] font-medium text-[#1E2A24]">{topic.title}</span>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#B9AE9B] opacity-0 transition-opacity group-hover:opacity-100" />
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-[11px] text-[#8A867C]">{topic.frequency || 0}× in past papers</span>
          <span className="text-[11px] text-[#CFC5B4]">·</span>
          <FamiliarityBadge level={topic.familiarity} />
        </span>
      </span>
    </Link>
  );
}

export default function TodayGadget({
  dateLabel,
  examLabel,
  examId,
  daysLeft,
  must = [],
  optional = [],
  compact = false,
}) {
  return (
    <section className="relative overflow-hidden rounded-[26px] border border-[#E2D8C7] bg-white shadow-[0_30px_60px_-45px_rgba(30,42,36,0.45)]">
      <div className="flex items-center justify-between border-b border-[#EFE7D9] bg-[#FBF7F0] px-5 py-3">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#E2705A]" />
          <span className="h-2 w-2 rounded-full bg-[#E8C56A]" />
          <span className="h-2 w-2 rounded-full bg-[#9DBBA5]" />
          <span className="ml-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#8A867C]">
            {dateLabel}
          </span>
        </div>
        {daysLeft != null && (
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#8A867C]">
            {daysLeft} days left
          </span>
        )}
      </div>

      <div className={compact ? "px-3 py-3" : "px-4 py-4 sm:px-5"}>
        <div className="mb-3 flex items-end justify-between gap-4 px-1">
          <div className="min-w-0">
            <p className="truncate font-heading text-[19px] font-semibold leading-tight text-[#1E2A24]">
              {examLabel}
            </p>
            <p className="mt-1 text-[11.5px] text-[#8A867C]">
              {must.length + optional.length} topics scheduled today
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-[#F0E6D6] bg-[#FFFDF9] p-2">
          <div className="flex items-center gap-1.5 px-2 pb-1 pt-1.5">
            <Flame className="h-3.5 w-3.5 text-[#E2705A]" strokeWidth={2} />
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8A867C]">Must study</span>
            <span className="ml-auto font-mono text-[10px] text-[#B9AE9B]">{must.length}</span>
          </div>
          <div className="divide-y divide-[#F6EFE2]">
            {must.length === 0 && (
              <p className="px-3 py-3 text-[12px] text-[#A9A296]">Nothing urgent today — pull from the optional list.</p>
            )}
            {must.map((topic) => (
              <TopicRow key={`m-${topic.id}`} topic={topic} tone="must" />
            ))}
          </div>

          <div className="mt-2 flex items-center gap-1.5 px-2 pb-1 pt-2">
            <Leaf className="h-3.5 w-3.5 text-[#7C9A83]" strokeWidth={2} />
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8A867C]">Optional</span>
            <span className="ml-auto font-mono text-[10px] text-[#B9AE9B]">{optional.length}</span>
          </div>
          <div className="divide-y divide-[#F6EFE2]">
            {optional.length === 0 && (
              <p className="px-3 py-3 text-[12px] text-[#A9A296]">A light day — the schedule is breathing.</p>
            )}
            {optional.map((topic) => (
              <TopicRow key={`o-${topic.id}`} topic={topic} tone="optional" />
            ))}
          </div>
        </div>

        {examId && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-[#2E4739] px-4 py-2.5">
            <p className="text-[11.5px] text-[#DDE7DE]">End the day by testing what you reviewed.</p>
            <Link
              to="/exams/$examId"
              params={{ examId }}
              className="shrink-0 rounded-full bg-[#FBF7F0] px-3 py-1 text-[11px] font-semibold text-[#2E4739]"
            >
              Verify
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
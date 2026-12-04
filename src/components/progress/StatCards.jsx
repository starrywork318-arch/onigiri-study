import { BookOpen, BadgeCheck, TrendingUp, GraduationCap } from "lucide-react";

const CARDS = [
  { key: "topics", label: "Topics", icon: BookOpen },
  { key: "verified", label: "Verified", icon: BadgeCheck },
  { key: "progressed", label: "Progressed", icon: TrendingUp },
  { key: "teachable", label: "Teachable", icon: GraduationCap },
];

export default function StatCards({ totals }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {CARDS.map((c) => {
        const Icon = c.icon;
        return (
          <div key={c.key} className="card-craft p-4">
            <div className="flex items-center gap-2 text-[#8A867C]">
              <Icon className="h-4 w-4" strokeWidth={1.8} />
              <span className="label-tiny">{c.label}</span>
            </div>
            <p className="mt-2 font-heading text-3xl font-semibold text-[#1E2A24]">
              {totals?.[c.key] ?? 0}
            </p>
          </div>
        );
      })}
    </div>
  );
}
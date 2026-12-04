import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { LEVEL_COLORS, LEVEL_LABELS, LEVEL_ORDER } from "@/components/progress/DistributionDonut";

const fmtDate = (s) => {
  const d = new Date(String(s));
  if (isNaN(d.getTime())) return s;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
};

function TrendTip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-[#E6DCCB] bg-white px-3 py-2 shadow-sm">
      <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-[#8A867C]">{fmtDate(label)}</p>
      {LEVEL_ORDER.slice().reverse().map((k) => {
        const v = payload.find((p) => p.dataKey === k)?.value ?? 0;
        return (
          <p key={k} className="flex items-center gap-2 text-[11.5px] text-[#3C423B]">
            <span className="h-2 w-2 rounded-full" style={{ background: LEVEL_COLORS[k] }} />
            {LEVEL_LABELS[k]}: <span className="font-mono">{v}</span>
          </p>
        );
      })}
    </div>
  );
}

export default function MasteryTimeline({ timeline }) {
  const points = Array.isArray(timeline) && timeline.length ? timeline : [];
  // Stack order: never at the bottom, teach on top — so the teach band visibly
  // widens as topics move toward mastery.
  const stack = ["never", "skimmed", "recall", "teach"];
  return (
    <div className="card-craft p-5">
      <h3 className="font-heading text-lg font-semibold text-[#1E2A24]">Mastery over time</h3>
      <p className="mb-3 text-[12px] text-[#8A867C]">Topics at each level as verifications are logged</p>
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={points} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
            <defs>
              {stack.map((k) => (
                <linearGradient key={k} id={`grad-${k}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={LEVEL_COLORS[k]} stopOpacity={0.92} />
                  <stop offset="100%" stopColor={LEVEL_COLORS[k]} stopOpacity={0.7} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#EFE7D9" vertical={false} />
            <XAxis dataKey="date" tickFormatter={fmtDate} minTickGap={28} tick={{ fontSize: 11, fill: "#8A867C" }} axisLine={{ stroke: "#EFE7D9" }} tickLine={false} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#8A867C" }} axisLine={false} tickLine={false} width={36} />
            <Tooltip content={<TrendTip />} />
            {stack.map((k) => (
              <Area key={k} type="monotone" dataKey={k} name={LEVEL_LABELS[k]} stackId="1" stroke={LEVEL_COLORS[k]} strokeWidth={1.4} fill={`url(#grad-${k})`} />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
        {stack.slice().reverse().map((k) => (
          <li key={k} className="flex items-center gap-1.5 text-[11px] text-[#6B6A60]">
            <span className="h-2 w-2 rounded-full" style={{ background: LEVEL_COLORS[k] }} />
            {LEVEL_LABELS[k]}
          </li>
        ))}
      </ul>
    </div>
  );
}
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

const METHODS = [
  { key: "self", label: "Self-rate", color: "#9B6FC9" },
  { key: "quiz", label: "Quiz", color: "#4F7AB5" },
  { key: "teach", label: "Teach", color: "#2E4739" },
];

const fmtDate = (s) => {
  const d = new Date(String(s));
  if (isNaN(d.getTime())) return s;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
};

function ActTip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-[#E6DCCB] bg-white px-3 py-2 shadow-sm">
      <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-[#8A867C]">{fmtDate(label)}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="flex items-center gap-2 text-[11.5px] text-[#3C423B]">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          {p.name}: <span className="font-mono">{p.value}</span>
        </p>
      ))}
    </div>
  );
}

export default function ActivityChart({ activity, methodCounts }) {
  const data = Array.isArray(activity) ? activity : [];
  const total = METHODS.reduce((a, m) => a + (methodCounts?.[m.key] || 0), 0);
  return (
    <div className="card-craft p-5">
      <div className="mb-1 flex items-baseline justify-between">
        <h3 className="font-heading text-lg font-semibold text-[#1E2A24]">Verification activity</h3>
        <span className="font-mono text-[11px] text-[#8A867C]">{total} total</span>
      </div>
      <p className="mb-3 text-[12px] text-[#8A867C]">Verifications per week, by method</p>
      {data.length === 0 ? (
        <p className="py-16 text-center text-[12px] text-[#A9A296]">No verifications logged yet. Self-rate, quiz, or teach a topic to see activity here.</p>
      ) : (
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#EFE7D9" vertical={false} />
              <XAxis dataKey="week" tickFormatter={fmtDate} minTickGap={20} tick={{ fontSize: 11, fill: "#8A867C" }} axisLine={{ stroke: "#EFE7D9" }} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#8A867C" }} axisLine={false} tickLine={false} width={36} />
              <Tooltip cursor={{ fill: "#F7F1E6" }} content={<ActTip />} />
              {METHODS.map((m) => (
                <Bar key={m.key} dataKey={m.key} name={m.label} stackId="a" fill={m.color} radius={[0, 0, 0, 0]} maxBarSize={36} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
        {METHODS.map((m) => (
          <li key={m.key} className="flex items-center gap-1.5 text-[11px] text-[#6B6A60]">
            <span className="h-2 w-2 rounded-full" style={{ background: m.color }} />
            {m.label} <span className="font-mono text-[10px] text-[#A9A296]">({methodCounts?.[m.key] || 0})</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
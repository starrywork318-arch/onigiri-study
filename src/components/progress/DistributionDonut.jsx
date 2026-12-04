import { PieChart, Pie, Cell, ResponsiveContainer } from "recharts";

export const LEVEL_COLORS = { never: "#E2705A", skimmed: "#E0A93B", recall: "#4F7AB5", teach: "#2E4739" };
export const LEVEL_LABELS = { never: "Never heard", skimmed: "Skimmed", recall: "Can recall", teach: "Can teach" };
export const LEVEL_ORDER = ["never", "skimmed", "recall", "teach"];

export default function DistributionDonut({ distribution }) {
  const data = LEVEL_ORDER.map((k) => ({ key: k, name: LEVEL_LABELS[k], value: distribution?.[k] || 0 }));
  const total = data.reduce((a, d) => a + d.value, 0);

  return (
    <div className="card-craft p-5">
      <h3 className="font-heading text-lg font-semibold text-[#1E2A24]">Current mastery</h3>
      <p className="mb-3 text-[12px] text-[#8A867C]">Where your topics sit right now</p>
      {total === 0 ? (
        <p className="py-16 text-center text-[12px] text-[#A9A296]">No topics yet.</p>
      ) : (
        <div className="flex flex-col items-center gap-4 md:flex-row">
          <div className="relative h-48 w-48 flex-none">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data} dataKey="value" nameKey="name" innerRadius={58} outerRadius={84} paddingAngle={2} stroke="#FBF7F0">
                  {data.map((d) => <Cell key={d.key} fill={LEVEL_COLORS[d.key]} />)}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-heading text-3xl font-semibold text-[#1E2A24]">{total}</span>
              <span className="label-tiny">topics</span>
            </div>
          </div>
          <ul className="w-full space-y-1.5">
            {data.map((d) => {
              const pct = total ? Math.round((d.value / total) * 100) : 0;
              return (
                <li key={d.key} className="flex items-center justify-between gap-3 text-[12.5px]">
                  <span className="flex items-center gap-2 text-[#3C423B]">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: LEVEL_COLORS[d.key] }} />
                    {d.name}
                  </span>
                  <span className="font-mono text-[11px] text-[#6B6A60]">{d.value} · {pct}%</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
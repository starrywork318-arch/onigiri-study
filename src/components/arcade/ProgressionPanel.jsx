import { Lock, Check, Star, Zap, Shield, Map, Trophy, Ghost, Sparkles } from "lucide-react";
import { OUTFITS, ACCESSORIES, THEMES } from "@/lib/arcade/maze";
import { levelFromXp, ACHIEVEMENTS_LIST, MISSION_TEMPLATES_LIST, STUDY_TASKS_LIST } from "@/lib/arcade/arcade-state";

const ACH_ICON = {
  first_pellet: Sparkles,
  power_up: Zap,
  first_ghost: Ghost,
  ghost_buster: Shield,
  maze_clear: Map,
  level_5: Star,
  xp_1000: Trophy,
};

function Section({ title, children }) {
  return (
    <section className="rounded-2xl border border-yellow-500/20 bg-black/70 p-4">
      <h2 className="font-mono text-[10px] uppercase tracking-[0.18em] text-yellow-400">{title}</h2>
      <div className="mt-1">{children}</div>
    </section>
  );
}

function ChipRow({ label, items, selected, lvl, onSelect }) {
  return (
    <div className="mt-2 first:mt-0">
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-gray-400">{label}</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {Object.entries(items).map(([id, v]) => {
          const unlocked = lvl >= (v.unlocked || 1);
          const active = selected === id;
          return (
            <button
              key={id}
              type="button"
              disabled={!unlocked}
              onClick={() => onSelect(id)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                active
                  ? "border-yellow-400 bg-yellow-400 text-black"
                  : unlocked
                  ? "border-yellow-500/40 bg-black text-yellow-100 hover:bg-yellow-500/10"
                  : "cursor-not-allowed border-white/10 bg-white/5 text-gray-600"
              }`}
            >
              {v.color && <span className="h-2.5 w-2.5 rounded-full" style={{ background: v.color }} />}
              {!unlocked && <Lock className="h-3 w-3" strokeWidth={2} />}
              {v.name}
              {!unlocked && ` · L${v.unlocked}`}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function ProgressionPanel({ arcade }) {
  const { state } = arcade;
  const lvl = levelFromXp(state.xp);

  return (
    <div className="space-y-4">
      <Section title="Character">
        <ChipRow label="Outfit" items={OUTFITS} selected={state.outfit} lvl={lvl} onSelect={arcade.selectOutfit} />
        <ChipRow label="Accessory" items={ACCESSORIES} selected={state.accessory} lvl={lvl} onSelect={arcade.selectAccessory} />
        <ChipRow label="Maze" items={THEMES} selected={state.maze} lvl={lvl} onSelect={arcade.selectMaze} />
      </Section>

      <Section title="Daily missions">
        <ul className="space-y-2">
          {MISSION_TEMPLATES_LIST.map((m) => {
            const prog = state.missions[m.stat] || 0;
            const done = prog >= m.goal;
            const claimed = state.missions.claimed.includes(m.id);
            return (
              <li key={m.id} className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] text-yellow-100">{m.label}</span>
                  <span className="font-mono text-[10px] text-gray-400">+{m.xp} XP</span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div className="h-full bg-yellow-400" style={{ width: `${Math.min(100, (prog / m.goal) * 100)}%` }} />
                </div>
                <div className="mt-1.5 flex items-center justify-between">
                  <span className="font-mono text-[10px] text-gray-400">
                    {Math.min(prog, m.goal)}/{m.goal}
                  </span>
                  {claimed ? (
                    <span className="inline-flex items-center gap-1 text-[10.5px] text-yellow-300">
                      <Check className="h-3 w-3" /> Claimed
                    </span>
                  ) : done ? (
                    <button type="button" onClick={() => arcade.claimMission(m.id)} className="rounded-full bg-yellow-400 px-2.5 py-1 font-mono text-[10.5px] font-semibold text-black">
                      Claim
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title="Achievements">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {ACHIEVEMENTS_LIST.map((a) => {
            const earned = state.achievements.includes(a.id);
            const Icon = ACH_ICON[a.id] || Star;
            return (
              <div
                key={a.id}
                className={`rounded-xl border p-2.5 text-center ${earned ? "border-yellow-400/50 bg-yellow-400/10" : "border-white/10 bg-white/5 opacity-70"}`}
              >
                <div className={`mx-auto grid h-9 w-9 place-items-center rounded-full ${earned ? "bg-yellow-400 text-black" : "bg-white/5 text-gray-600"}`}>
                  <Icon className="h-4 w-4" />
                </div>
                <p className="mt-1 text-[11px] font-medium text-yellow-100">{a.name}</p>
                <p className="text-[10px] text-gray-500">{a.desc}</p>
              </div>
            );
          })}
        </div>
      </Section>

      <Section title="Study XP (placeholder)">
        <ul className="space-y-1.5">
          {STUDY_TASKS_LIST.map((t) => {
            const claimed = state.claimedTasks.includes(t.id);
            return (
              <li key={t.id} className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2">
                <div>
                  <p className="text-[12px] text-yellow-100">{t.label}</p>
                  <p className="font-mono text-[10px] text-gray-400">
                    {t.kind} · +{t.xp} XP
                  </p>
                </div>
                {claimed ? (
                  <span className="inline-flex items-center gap-1 text-[10.5px] text-yellow-300">
                    <Check className="h-3 w-3" /> Claimed
                  </span>
                ) : (
                  <button type="button" onClick={() => arcade.claimTask(t.id)} className="rounded-full bg-yellow-400 px-2.5 py-1 font-mono text-[10.5px] font-semibold text-black">
                    Claim +{t.xp}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-[10.5px] text-gray-500">
          Each task can be claimed once. Placeholder samples standing in for real completed study tasks.
        </p>
      </Section>

      <button
        type="button"
        onClick={arcade.reset}
        className="w-full rounded-xl border border-white/10 bg-black px-3 py-2 font-mono text-[11px] text-gray-400 transition-colors hover:bg-white/5"
      >
        Reset arcade progress
      </button>
    </div>
  );
}
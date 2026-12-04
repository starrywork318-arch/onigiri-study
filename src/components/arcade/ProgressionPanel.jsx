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
    <section className="rounded-2xl border border-[#EFE7D9] bg-white p-4">
      <h2 className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8A867C]">{title}</h2>
      <div className="mt-1">{children}</div>
    </section>
  );
}

function ChipRow({ label, items, selected, lvl, onSelect }) {
  return (
    <div className="mt-2 first:mt-0">
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#8A867C]">{label}</p>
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
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                active
                  ? "border-[#2E4739] bg-[#2E4739] text-[#FBF7F0]"
                  : unlocked
                  ? "border-[#E2D8C7] bg-white text-[#3A3F3B] hover:bg-[#F1EADF]"
                  : "cursor-not-allowed border-[#E2D8C7] bg-[#F7F3EC] text-[#B9AE9B]"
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
              <li key={m.id} className="rounded-xl border border-[#EFE7D9] bg-[#FFFDF9] p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] text-[#1E2A24]">{m.label}</span>
                  <span className="font-mono text-[10px] text-[#8A867C]">+{m.xp} XP</span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#F1EADF]">
                  <div className="h-full bg-[#FFD43B]" style={{ width: `${Math.min(100, (prog / m.goal) * 100)}%` }} />
                </div>
                <div className="mt-1.5 flex items-center justify-between">
                  <span className="font-mono text-[10px] text-[#8A867C]">
                    {Math.min(prog, m.goal)}/{m.goal}
                  </span>
                  {claimed ? (
                    <span className="inline-flex items-center gap-1 text-[10.5px] text-[#2E4739]">
                      <Check className="h-3 w-3" /> Claimed
                    </span>
                  ) : done ? (
                    <button type="button" onClick={() => arcade.claimMission(m.id)} className="rounded-full bg-[#2E4739] px-2.5 py-1 text-[10.5px] font-medium text-[#FBF7F0]">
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
                className={`rounded-xl border p-2.5 text-center ${earned ? "border-[#E8F0E9] bg-[#F4F8F4]" : "border-[#EFE7D9] bg-[#F7F3EC] opacity-70"}`}
              >
                <div className={`mx-auto grid h-9 w-9 place-items-center rounded-full ${earned ? "bg-[#FFD43B] text-[#1E2A24]" : "bg-[#EFE7D9] text-[#B9AE9B]"}`}>
                  <Icon className="h-4 w-4" />
                </div>
                <p className="mt-1 text-[11px] font-medium text-[#1E2A24]">{a.name}</p>
                <p className="text-[10px] text-[#8A867C]">{a.desc}</p>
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
              <li key={t.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#EFE7D9] bg-[#FFFDF9] px-3 py-2">
                <div>
                  <p className="text-[12px] text-[#1E2A24]">{t.label}</p>
                  <p className="font-mono text-[10px] text-[#8A867C]">
                    {t.kind} · +{t.xp} XP
                  </p>
                </div>
                {claimed ? (
                  <span className="inline-flex items-center gap-1 text-[10.5px] text-[#2E4739]">
                    <Check className="h-3 w-3" /> Claimed
                  </span>
                ) : (
                  <button type="button" onClick={() => arcade.claimTask(t.id)} className="rounded-full bg-[#2E4739] px-2.5 py-1 text-[10.5px] font-medium text-[#FBF7F0]">
                    Claim +{t.xp}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-[10.5px] text-[#A9A296]">
          Each task can be claimed once — duplicate rewards are prevented. These are placeholder samples standing in for real completed study tasks.
        </p>
      </Section>

      <button
        type="button"
        onClick={arcade.reset}
        className="w-full rounded-xl border border-[#E2D8C7] bg-white px-3 py-2 text-[11px] text-[#8A867C] transition-colors hover:bg-[#F1EADF]"
      >
        Reset prototype progress
      </button>
    </div>
  );
}
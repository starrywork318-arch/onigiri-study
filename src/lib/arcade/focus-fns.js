import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { asList } from "@/lib/list";

// Focus-timer server functions. Each Stay→Stop is one uninterrupted session;
// its duration alone decides the reward. Sessions are never summed, so previous
// sessions cannot be combined. Short sessions are still recorded (reward none).

export const FOCUS_MILESTONES = [
  { minutes: 120, reward: "power_pellet", label: "Power Pellet" },
  { minutes: 240, reward: "cherry", label: "Cherry" },
  { minutes: 360, reward: "special_ghost", label: "Special Ghost" },
  { minutes: 480, reward: "maze_theme", label: "New Maze Theme" },
];

export const REWARD_LABEL = {
  none: "Recorded",
  power_pellet: "Power Pellet",
  cherry: "Cherry",
  special_ghost: "Special Ghost",
  maze_theme: "New Maze Theme",
};

export function rewardFor(minutes, interrupted) {
  if (interrupted) return "none";
  let reward = "none";
  for (const m of FOCUS_MILESTONES) if (minutes >= m.minutes) reward = m.reward;
  return reward;
}

export const endFocus = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      durationMinutes: z.number().min(0).max(1440),
      interrupted: z.boolean().optional(),
      note: z.string().max(300).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const interrupted = !!data.interrupted;
    const minutes = Math.max(0, Math.round(data.durationMinutes));
    const reward = rewardFor(minutes, interrupted);
    const session = await base44.entities.FocusSession.create({
      duration_minutes: minutes,
      interrupted,
      reward,
      note: data.note || "",
    });
    return { session, reward, minutes };
  });

export const listFocusSessions = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ limit: z.number().min(1).max(50).optional() }).optional())
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const items = asList(await base44.entities.FocusSession.list("-created_date", data?.limit || 30));
    return { items };
  });

export const focusStats = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const items = asList(await base44.entities.FocusSession.list("-created_date", 200));
    const today = new Date().toISOString().slice(0, 10);
    let todayMinutes = 0;
    let bestUninterrupted = 0;
    const unlocked = new Set();
    for (const s of items) {
      if (String(s.created_date || "").slice(0, 10) === today) todayMinutes += s.duration_minutes || 0;
      if (!s.interrupted) {
        bestUninterrupted = Math.max(bestUninterrupted, s.duration_minutes || 0);
        if (s.reward && s.reward !== "none") unlocked.add(s.reward);
      }
    }
    return {
      todayMinutes,
      bestUninterrupted,
      unlocked: [...unlocked],
      totalSessions: items.length,
    };
  });
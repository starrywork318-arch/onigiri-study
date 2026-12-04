import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { asList } from "@/lib/list";

// Focus-timer server functions. The backend is the authoritative source of the
// active session: started_at and the final duration are both computed server-
// side, so the client never submits an arbitrary duration. Only one active
// session may exist per user; starting while one is active returns that session
// instead of creating a duplicate. Reward eligibility is validated here against
// a single uninterrupted session — previous sessions are never combined.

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

// Start (or rejoin) the user's single active session. `started` is true when a
// new session was created, false when an existing active session was returned.
export const startFocus = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const existing = asList(await base44.entities.FocusSession.filter({ active: true }));
    if (existing.length) return { session: existing[0], started: false };
    const now = new Date().toISOString();
    const session = await base44.entities.FocusSession.create({
      active: true,
      started_at: now,
      ended_at: "",
      duration_minutes: 0,
      interrupted: false,
      reward: "none",
      note: "",
    });
    return { session, started: true };
  });

// Retrieve the active session, if any — used by any client (website, companion,
// future desktop) to restore a running timer after refresh / reopen / tab switch.
export const getActiveFocus = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const existing = asList(await base44.entities.FocusSession.filter({ active: true }));
    return { session: existing[0] || null };
  });

// Stop the active session. Duration is computed from the server's started_at
// and now — never from a client-supplied value. Applies the reward rules to
// that single uninterrupted session.
export const endFocus = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const existing = asList(await base44.entities.FocusSession.filter({ active: true }));
    if (!existing.length) return { session: null, reward: "none", minutes: 0 };
    const s = existing[0];
    const startedAt = s.started_at ? new Date(s.started_at).getTime() : Date.now();
    const minutes = Math.max(0, Math.round((Date.now() - startedAt) / 60000));
    const interrupted = false;
    const reward = rewardFor(minutes, interrupted);
    const updated = await base44.entities.FocusSession.update(s.id, {
      active: false,
      ended_at: new Date().toISOString(),
      duration_minutes: minutes,
      interrupted,
      reward,
    });
    return { session: updated, reward, minutes };
  });

export const listFocusSessions = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ limit: z.number().min(1).max(50).optional() }).optional())
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const all = asList(await base44.entities.FocusSession.list("-created_date", data?.limit || 30));
    return { items: all.filter((s) => !s.active) };
  });

export const focusStats = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const all = asList(await base44.entities.FocusSession.list("-created_date", 200));
    const completed = all.filter((s) => !s.active);
    const today = new Date().toISOString().slice(0, 10);
    let todayMinutes = 0;
    let bestUninterrupted = 0;
    const unlocked = new Set();
    for (const s of completed) {
      if (String(s.created_date || "").slice(0, 10) === today) todayMinutes += s.duration_minutes || 0;
      if (!s.interrupted) {
        bestUninterrupted = Math.max(bestUninterrupted, s.duration_minutes || 0);
        if (s.reward && s.reward !== "none") unlocked.add(s.reward);
      }
    }
    return { todayMinutes, bestUninterrupted, unlocked: [...unlocked], totalSessions: completed.length };
  });
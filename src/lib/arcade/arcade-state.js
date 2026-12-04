// Local-only progression for the Knowledge Maze prototype. XP, level, unlocks,
// achievements and missions persist to localStorage only — they never touch the
// app database or study records. Study XP tasks are placeholder samples that
// stand in for real completed study tasks until the design is approved.

import { useCallback, useEffect, useState } from "react";

const KEY = "onigiri-arcade-v1";
const XP_PER_LEVEL = 250;

export const XP_PER_LEVEL_VAL = XP_PER_LEVEL;

export const ACHIEVEMENTS_LIST = [
  { id: "first_pellet", name: "First Knowledge", desc: "Collect your first pellet" },
  { id: "power_up", name: "Power Up", desc: "Grab a power-up" },
  { id: "first_ghost", name: "Ghost Buster", desc: "Defeat a forgotten topic" },
  { id: "ghost_buster", name: "Topic Specialist", desc: "Defeat 10 forgotten topics" },
  { id: "maze_clear", name: "Maze Explorer", desc: "Clear a full maze" },
  { id: "level_5", name: "Seasoned Explorer", desc: "Reach level 5" },
  { id: "xp_1000", name: "Knowledge Seeker", desc: "Earn 1000 XP" },
];

export const MISSION_TEMPLATES_LIST = [
  { id: "pellets30", label: "Collect 30 knowledge pellets", goal: 30, xp: 60, stat: "missionPellets" },
  { id: "ghosts2", label: "Defeat 2 forgotten topics", goal: 2, xp: 80, stat: "missionGhosts" },
  { id: "xp200", label: "Earn 200 XP today", goal: 200, xp: 100, stat: "missionXp" },
];

export const STUDY_TASKS_LIST = [
  { id: "stub-mcq-cardio", label: "MCQ set · Cardiology", kind: "MCQ", xp: 20 },
  { id: "stub-flash-resp", label: "Flashcards · Respiratory", kind: "Flashcards", xp: 10 },
  { id: "stub-rev-gi", label: "Revision topic · GI pathology", kind: "Revision", xp: 30 },
  { id: "stub-paper-final", label: "Past paper · Final MB", kind: "Past paper", xp: 50 },
  { id: "stub-teach-cvs", label: "Teach-back · Ischaemic heart disease", kind: "Teach", xp: 40 },
];

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function defaultState() {
  return {
    xp: 0,
    pelletsEaten: 0,
    ghostsEaten: 0,
    powerPelletsEaten: 0,
    mazesCleared: 0,
    achievements: [],
    outfit: "classic",
    accessory: "none",
    maze: "classic",
    missions: { date: todayKey(), missionPellets: 0, missionGhosts: 0, missionXp: 0, claimed: [] },
    claimedTasks: [],
    muted: false,
  };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultState();
    return { ...defaultState(), ...JSON.parse(raw) };
  } catch {
    return defaultState();
  }
}

function save(s) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

function rerollMissions(s) {
  const d = todayKey();
  if (s.missions.date !== d) {
    return { ...s, missions: { date: d, missionPellets: 0, missionGhosts: 0, missionXp: 0, claimed: [] } };
  }
  return s;
}

export function levelFromXp(xp) {
  return Math.floor(xp / XP_PER_LEVEL) + 1;
}
export function xpInLevel(xp) {
  return xp % XP_PER_LEVEL;
}

function checkAchievements(s) {
  const e = new Set(s.achievements);
  if (s.pelletsEaten >= 1) e.add("first_pellet");
  if (s.powerPelletsEaten >= 1) e.add("power_up");
  if (s.ghostsEaten >= 1) e.add("first_ghost");
  if (s.ghostsEaten >= 10) e.add("ghost_buster");
  if (s.mazesCleared >= 1) e.add("maze_clear");
  if (levelFromXp(s.xp) >= 5) e.add("level_5");
  if (s.xp >= 1000) e.add("xp_1000");
  return { ...s, achievements: [...e] };
}

export function useArcadeState() {
  const [state, setState] = useState(() => rerollMissions(load()));
  useEffect(() => {
    save(state);
  }, [state]);

  const update = useCallback((fn) => setState((s) => checkAchievements(fn({ ...s }))), []);

  const eatPellet = useCallback(
    () =>
      update((s) => ({
        ...s,
        pelletsEaten: s.pelletsEaten + 1,
        xp: s.xp + 10,
        missions: { ...s.missions, missionPellets: s.missions.missionPellets + 1, missionXp: s.missions.missionXp + 10 },
      })),
    [update]
  );
  const eatPowerPellet = useCallback(
    () =>
      update((s) => ({
        ...s,
        powerPelletsEaten: s.powerPelletsEaten + 1,
        xp: s.xp + 30,
        missions: { ...s.missions, missionXp: s.missions.missionXp + 30 },
      })),
    [update]
  );
  const eatGhost = useCallback(
    () =>
      update((s) => ({
        ...s,
        ghostsEaten: s.ghostsEaten + 1,
        xp: s.xp + 50,
        missions: { ...s.missions, missionGhosts: s.missions.missionGhosts + 1, missionXp: s.missions.missionXp + 50 },
      })),
    [update]
  );
  const clearMaze = useCallback(
    () =>
      update((s) => ({
        ...s,
        mazesCleared: s.mazesCleared + 1,
        xp: s.xp + 100,
        missions: { ...s.missions, missionXp: s.missions.missionXp + 100 },
      })),
    [update]
  );
  const claimMission = useCallback(
    (id) =>
      update((s) => {
        if (s.missions.claimed.includes(id)) return s;
        const t = MISSION_TEMPLATES_LIST.find((m) => m.id === id);
        return { ...s, xp: s.xp + (t?.xp || 0), missions: { ...s.missions, claimed: [...s.missions.claimed, id] } };
      }),
    [update]
  );
  const claimTask = useCallback(
    (id) =>
      update((s) => {
        if (s.claimedTasks.includes(id)) return s;
        const t = STUDY_TASKS_LIST.find((x) => x.id === id);
        return { ...s, xp: s.xp + (t?.xp || 0), claimedTasks: [...s.claimedTasks, id] };
      }),
    [update]
  );
  const selectOutfit = useCallback((id) => update((s) => ({ ...s, outfit: id })), [update]);
  const selectAccessory = useCallback((id) => update((s) => ({ ...s, accessory: id })), [update]);
  const selectMaze = useCallback((id) => update((s) => ({ ...s, maze: id })), [update]);
  const setMuted = useCallback((m) => update((s) => ({ ...s, muted: m })), [update]);
  const reset = useCallback(() => setState(defaultState()), []);

  return {
    state,
    eatPellet,
    eatPowerPellet,
    eatGhost,
    clearMaze,
    claimMission,
    claimTask,
    selectOutfit,
    selectAccessory,
    selectMaze,
    setMuted,
    reset,
  };
}
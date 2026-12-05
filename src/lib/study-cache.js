import { useEffect, useSyncExternalStore } from "react";
import { base44 } from "@/api/base44Client";
import { asList } from "@/lib/list";
import { ensureSeasonPlan } from "@/lib/study-fns";

// Shared, in-memory cache for the study data every page needs (exams, topics,
// scheduled items, plan settings, plan changes) and for materials. One fetch
// per entity, filtered/grouped in memory, with a 60s stale time so switching
// between Season, Today and the gadget does not refetch. Includes a dev counter
// of client list/filter/count calls in the last 60s and 429 retry-then-error.

const STALE = 60_000;
const DEFAULT_SETTINGS = { capacity_minutes: 180, days_off: [0], blackout_dates: [] };

// --- dev counter of client entity_list calls in the last 60s -----------------
const callTimes = [];
function recordCall() {
  const t = Date.now();
  callTimes.push(t);
  while (callTimes.length && t - callTimes[0] > 60000) callTimes.shift();
}
export function listCallCount() {
  const now = Date.now();
  let count = 0;
  for (let i = callTimes.length - 1; i >= 0; i--) {
    if (now - callTimes[i] < 60000) count += 1;
    else break;
  }
  return count;
}
let sdkWrapped = false;
const RECORDED = new Set(["list", "filter", "count", "aggregate", "distinct"]);
function wrapEntity(e) {
  return new Proxy(e, {
    get(target, prop, receiver) {
      const v = Reflect.get(target, prop, receiver);
      if (typeof v !== "function") return v;
      if (RECORDED.has(prop)) {
        return function (...args) {
          recordCall();
          return v.apply(target, args);
        };
      }
      return v.bind(target);
    },
  });
}
function wrapSdk() {
  if (sdkWrapped) return;
  sdkWrapped = true;
  try {
    const entities = base44.entities;
    base44.entities = new Proxy(entities, {
      get(target, name, receiver) {
        const e = Reflect.get(target, name, receiver);
        if (e && typeof e === "object" && typeof e.list === "function") return wrapEntity(e);
        return e;
      },
    });
  } catch {
    /* ignore */
  }
}

// --- 429 detection + retry delay -------------------------------------------
function isRateLimit(e) {
  return /rate limit/i.test(String(e?.message || e));
}
function retrySeconds(e) {
  const m = String(e?.message || "").match(/Retry after (\d+)s/i);
  const n = m ? Number(m[1]) : 0;
  return n > 0 && n <= 60 ? n : 18;
}

// --- shared study-data store ------------------------------------------------
let store = {
  exams: [],
  topics: [],
  items: [],
  settings: DEFAULT_SETTINGS,
  changes: [],
  status: "loading",
  error: null,
  fetchedAt: 0,
};
let snapshot = { ...store };
const subs = new Set();
function commit() {
  snapshot = { ...store };
  subs.forEach((s) => s());
}
let loadingPromise = null;

async function fetchAll() {
  const [exams, topics, items, settingsList, changes] = await Promise.all([
    base44.entities.Exam.list({ sort: "exam_date", limit: 200 }),
    base44.entities.Topic.list({ sort: "-created_date", limit: 500 }),
    base44.entities.ScheduledItem.list({ sort: "-created_date", limit: 1000 }),
    base44.entities.PlanSettings.list({ limit: 1 }),
    base44.entities.PlanChange.list({ sort: "-created_date", limit: 20 }),
  ]);
  store = {
    exams: asList(exams),
    topics: asList(topics),
    items: asList(items),
    settings: asList(settingsList)[0] || DEFAULT_SETTINGS,
    changes: asList(changes),
    status: "ready",
    error: null,
    fetchedAt: Date.now(),
  };
  commit();
  maybeGeneratePlan();
}

function fail(msg) {
  store = {
    ...store,
    status: "error",
    error: msg || "Couldn't load your study data. Check your connection and try again.",
  };
  commit();
}

export function loadStudyData(force) {
  if (!force && loadingPromise) return loadingPromise;
  if (!force && store.status === "ready" && Date.now() - store.fetchedAt < STALE) return Promise.resolve();
  store = { ...store, status: store.fetchedAt ? "refreshing" : "loading", error: null };
  commit();
  loadingPromise = (async () => {
    try {
      await fetchAll();
    } catch (e) {
      if (isRateLimit(e)) {
        store = { ...store, status: "retrying", error: "Rate limited — retrying…" };
        commit();
        await new Promise((r) => setTimeout(r, retrySeconds(e) * 1000));
        try {
          await fetchAll();
        } catch {
          fail();
        }
      } else {
        fail();
      }
    } finally {
      loadingPromise = null;
    }
  })();
  return loadingPromise;
}

// Ensure the plan for every exam with studyable topics: create items for any
// new topics, mark missed past items, and re-spread any schedule the old
// cramming algorithm left concentrated on a few days. Idempotent — once items
// exist and are spread, ensureSeasonPlan no-ops (no new topics, cramming
// condition false), so this self-throttles on later loads.
async function maybeGeneratePlan() {
  const studyable = new Set();
  for (const t of store.topics) if (!t.is_heading) studyable.add(t.exam_id);
  if (!studyable.size) return;
  const need = store.exams.filter((e) => studyable.has(e.id)).map((e) => e.id);
  if (!need.length) return;
  try {
    await ensureSeasonPlan({ data: { examIds: need } });
    await refreshItems();
  } catch {
    /* background; ignore */
  }
}

export async function refreshItems() {
  try {
    const items = asList(await base44.entities.ScheduledItem.list({ sort: "-created_date", limit: 1000 }));
    store = { ...store, items, fetchedAt: Date.now() };
    commit();
  } catch {
    /* ignore */
  }
}
export async function refreshChanges() {
  try {
    const changes = asList(await base44.entities.PlanChange.list({ sort: "-created_date", limit: 20 }));
    store = { ...store, changes };
    commit();
  } catch {
    /* ignore */
  }
}
export async function refreshTopics() {
  try {
    const topics = asList(await base44.entities.Topic.list({ sort: "-created_date", limit: 500 }));
    store = { ...store, topics, fetchedAt: Date.now() };
    commit();
  } catch {
    /* ignore */
  }
}
export function patchItem(itemId, patch) {
  store = { ...store, items: store.items.map((it) => (it.id === itemId ? { ...it, ...patch } : it)) };
  commit();
}
export function patchTopics(updater) {
  store = { ...store, topics: updater(store.topics) };
  commit();
}

export function useStudyData() {
  wrapSdk();
  useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => snapshot
  );
  useEffect(() => {
    loadStudyData(false);
  }, []);
  return {
    exams: snapshot.exams,
    topics: snapshot.topics,
    items: snapshot.items,
    settings: snapshot.settings,
    changes: snapshot.changes,
    status: snapshot.status,
    error: snapshot.error,
    fetchedAt: snapshot.fetchedAt,
    refetch: () => loadStudyData(true),
    invalidateItems: refreshItems,
    reloadChanges: refreshChanges,
    refreshTopics,
    patchItem,
    patchTopics,
  };
}

// --- materials store (Materials panel) --------------------------------------
let matStore = { materials: [], suggestions: [], unmatched: [], matches: [], status: "loading", error: null, fetchedAt: 0 };
let matSnapshot = { ...matStore };
const matSubs = new Set();
function matCommit() {
  matSnapshot = { ...matStore };
  matSubs.forEach((s) => s());
}
let matLoading = null;
async function fetchMaterials() {
  const [m, s, u, matches] = await Promise.all([
    base44.entities.Material.list({ sort: "-created_date", limit: 500 }),
    base44.entities.TopicSuggestion.list({ limit: 500 }),
    base44.entities.UnmatchedQuestion.list({ limit: 500 }),
    base44.entities.PastPaperMatch.list({ limit: 1000 }),
  ]);
  matStore = {
    materials: asList(m),
    suggestions: asList(s),
    unmatched: asList(u),
    matches: asList(matches),
    status: "ready",
    error: null,
    fetchedAt: Date.now(),
  };
  matCommit();
}
export function loadMaterials(force) {
  if (!force && matLoading) return matLoading;
  if (!force && matStore.status === "ready" && Date.now() - matStore.fetchedAt < STALE) return Promise.resolve();
  matStore = { ...matStore, status: matStore.fetchedAt ? "refreshing" : "loading", error: null };
  matCommit();
  matLoading = (async () => {
    try {
      await fetchMaterials();
    } catch (e) {
      if (isRateLimit(e)) {
        matStore = { ...matStore, status: "retrying", error: "Rate limited — retrying…" };
        matCommit();
        await new Promise((r) => setTimeout(r, retrySeconds(e) * 1000));
        try {
          await fetchMaterials();
        } catch {
          matStore = { ...matStore, status: "error", error: "Couldn't load your materials." };
          matCommit();
        }
      } else {
        matStore = { ...matStore, status: "error", error: "Couldn't load your materials." };
        matCommit();
      }
    } finally {
      matLoading = null;
    }
  })();
  return matLoading;
}
export function refreshMaterials() {
  return loadMaterials(true);
}
export function removeMaterialLocal(id) {
  matStore = { ...matStore, materials: matStore.materials.filter((m) => m.id !== id) };
  matCommit();
}
export function useMaterialsData(examId) {
  wrapSdk();
  const snap = useSyncExternalStore(
    (cb) => {
      matSubs.add(cb);
      return () => matSubs.delete(cb);
    },
    () => matSnapshot
  );
  useEffect(() => {
    loadMaterials(false);
  }, []);
  const forExam = (arr) => (arr || []).filter((x) => x.exam_id === examId);
  return {
    materials: forExam(snap.materials),
    suggestions: forExam(snap.suggestions),
    unmatched: forExam(snap.unmatched),
    matches: forExam(snap.matches),
    status: snap.status,
    error: snap.error,
    fetchedAt: snap.fetchedAt,
    reload: refreshMaterials,
    invalidate: refreshMaterials,
    removeLocal: removeMaterialLocal,
  };
}
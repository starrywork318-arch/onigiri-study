import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { getDefault, resolveName, validateName, groupOf, allKeys } from "@/lib/labels";
import { saveLabelOverrides, resetLabelOverrides, getLabelSettings } from "@/lib/label-settings-fns";
import { toast } from "sonner";

// Personalization layer: stable keys everywhere in logic, display names from
// a per-user overrides map. localStorage is the source of truth on the client
// (instant, zero list calls on load); edits write-through to the per-user
// LabelSettings record (debounced). If storage fails, defaults are shown —
// never blank or raw keys.

const LS_KEY = "examplanner.labels.v1";
const PERS_KEY = "examplanner.labels.personalizing";

const Ctx = createContext(null);

function loadLocal() {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(LS_KEY) || "{}") || {};
  } catch {
    return {};
  }
}
function saveLocal(o) {
  try {
    window.localStorage.setItem(LS_KEY, JSON.stringify(o));
  } catch {
    /* ignore */
  }
}

export function LabelsProvider({ children }) {
  const [overrides, setOverrides] = useState(() => loadLocal());
  const [personalizing, setPersonalizing] = useState(() =>
    typeof window === "undefined" ? false : window.localStorage.getItem(PERS_KEY) === "1"
  );
  const overridesRef = useRef(overrides);
  overridesRef.current = overrides;
  const timer = useRef(null);
  const editedRef = useRef(false); // true once the user changes anything; guards the server load from clobbering an edit

  const persist = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      saveLabelOverrides({ data: { overrides: overridesRef.current } }).catch(() => {
        /* silent: localStorage is truth on the client */
      });
    }, 900);
  }, []);

  // Pull the per-user overrides from the server once on mount so names survive
  // a localStorage clear and sync across devices. A server-function RPC, not a
  // client entity_list call, so the client list-call counter is unchanged. If it
  // fails, localStorage/defaults remain — never blank labels or raw keys.
  useEffect(() => {
    let alive = true;
    getLabelSettings({ data: {} })
      .then((r) => {
        if (!alive || editedRef.current) return;
        const ov = r?.overrides || {};
        if (ov && Object.keys(ov).length) {
          setOverrides(ov);
          overridesRef.current = ov;
          saveLocal(ov);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // Flush any pending write when the provider unmounts.
  useEffect(() => () => {
    if (timer.current) {
      clearTimeout(timer.current);
      saveLabelOverrides({ data: { overrides: overridesRef.current } }).catch(() => {});
    }
  }, []);

  const t = useCallback((key) => resolveName(key, overrides), [overrides]);
  const isRenamed = useCallback(
    (key) => Boolean(overrides[key] && String(overrides[key]).trim() && overrides[key] !== getDefault(key)),
    [overrides]
  );

  const save = useCallback(
    (key, name) => {
      const v = validateName(key, name, overridesRef.current);
      if (!v.ok) {
        toast.error(v.error);
        return false;
      }
      setOverrides((prev) => {
        const next = { ...prev };
        if (v.reset) delete next[key];
        else next[key] = v.value;
        saveLocal(next);
        return next;
      });
      editedRef.current = true;
      persist();
      return true;
    },
    [persist]
  );

  const reset = useCallback(
    (key) => {
      editedRef.current = true;
      setOverrides((prev) => {
        if (!prev[key]) return prev;
        const next = { ...prev };
        delete next[key];
        saveLocal(next);
        return next;
      });
      persist();
    },
    [persist]
  );

  const resetAll = useCallback(async () => {
    editedRef.current = true;
    setOverrides({});
    saveLocal({});
    if (timer.current) clearTimeout(timer.current);
    try {
      await resetLabelOverrides({ data: {} });
    } catch {
      /* ignore */
    }
    toast.success("All names reset to default.");
  }, []);

  const togglePersonalizing = useCallback(() => {
    setPersonalizing((p) => {
      const n = !p;
      try {
        window.localStorage.setItem(PERS_KEY, n ? "1" : "0");
      } catch {
        /* ignore */
      }
      return n;
    });
  }, []);

  const value = {
    t,
    overrides,
    isRenamed,
    personalizing,
    setPersonalizing: togglePersonalizing,
    save,
    reset,
    resetAll,
    groupOf,
    getDefault,
    allKeys,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLabels() {
  const c = useContext(Ctx);
  if (!c) {
    return {
      t: getDefault,
      overrides: {},
      isRenamed: () => false,
      personalizing: false,
      setPersonalizing: () => {},
      save: () => false,
      reset: () => {},
      resetAll: () => {},
      groupOf,
      getDefault,
      allKeys,
    };
  }
  return c;
}

// Display a label by key. Truncates with the full name available on hover/tap,
// and shows the default as a tooltip when the label has been renamed.
export function Label({ k, className = "", title: extraTitle, as: As = "span" }) {
  const { t, isRenamed, getDefault } = useLabels();
  const name = t(k);
  const renamed = isRenamed(k);
  const title = renamed ? `Default: ${getDefault(k)}` : extraTitle;
  return (
    <As title={title} className={`inline-flex min-w-0 max-w-full items-center ${className}`}>
      <span className="truncate">{name}</span>
    </As>
  );
}
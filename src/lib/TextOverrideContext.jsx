import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { getTextOverrides, saveTextOverrides } from "@/lib/text-override-fns";

// Inline text-editing layer. `overrides` is a {key -> wording} map. localStorage
// is the source of truth on the client (instant, zero list calls on load);
// edits write-through to the per-user TextOverride record (debounced). Edit
// Mode is a global toggle (default off) remembered in localStorage.

const LS_KEY = "examplanner.text.v1";
const EM_KEY = "examplanner.text.editmode";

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

export function TextOverrideProvider({ children }) {
  const [overrides, setOverrides] = useState(() => loadLocal());
  const [editMode, setEditMode] = useState(() =>
    typeof window === "undefined" ? false : window.localStorage.getItem(EM_KEY) === "1"
  );
  const ref = useRef(overrides);
  ref.current = overrides;
  const timer = useRef(null);
  const editedRef = useRef(false);

  const persist = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      saveTextOverrides({ data: { overrides: ref.current } }).catch(() => {
        /* silent: localStorage is truth on the client */
      });
    }, 600);
  }, []);

  useEffect(() => {
    let alive = true;
    getTextOverrides({ data: {} })
      .then((r) => {
        if (!alive || editedRef.current) return;
        const ov = r?.overrides || {};
        if (ov && Object.keys(ov).length) {
          setOverrides(ov);
          ref.current = ov;
          saveLocal(ov);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current);
        saveTextOverrides({ data: { overrides: ref.current } }).catch(() => {});
      }
    },
    []
  );

  const save = useCallback(
    (key, value) => {
      const v = String(value ?? "").trim();
      setOverrides((prev) => {
        const next = { ...prev };
        if (!v) delete next[key];
        else next[key] = v;
        saveLocal(next);
        return next;
      });
      editedRef.current = true;
      persist();
      return true;
    },
    [persist]
  );

  const toggleEdit = useCallback(() => {
    setEditMode((p) => {
      const n = !p;
      try {
        window.localStorage.setItem(EM_KEY, n ? "1" : "0");
      } catch {
        /* ignore */
      }
      return n;
    });
  }, []);

  const value = { overrides, editMode, toggleEdit, save };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTextOverride() {
  const c = useContext(Ctx);
  if (!c) return { overrides: {}, editMode: false, toggleEdit: () => {}, save: () => false };
  return c;
}
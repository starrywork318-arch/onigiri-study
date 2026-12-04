import { useEffect, useState } from "react";

// Dev/test override for "today". Stored in localStorage so it survives reloads
// while testing missed-item behaviour. Nothing on the server changes — this only
// shifts the app's client-side notion of "today" used for display and missed
// classification. Clear it to return to the real date.
const KEY = "examplanner.dev.today";

function realToday() {
  return new Date().toISOString().slice(0, 10);
}

export function getAppToday() {
  if (typeof window === "undefined") return realToday();
  const v = window.localStorage.getItem(KEY);
  return v || realToday();
}

export function setAppToday(date) {
  if (typeof window === "undefined") return;
  if (!date) window.localStorage.removeItem(KEY);
  else window.localStorage.setItem(KEY, String(date).slice(0, 10));
  window.dispatchEvent(new Event("app-today-change"));
}

export function clearAppToday() {
  setAppToday(null);
}

export function isSimulating() {
  if (typeof window === "undefined") return false;
  return Boolean(window.localStorage.getItem(KEY));
}

export function useAppToday() {
  const [today, setToday] = useState(getAppToday);
  useEffect(() => {
    const handler = () => setToday(getAppToday());
    window.addEventListener("app-today-change", handler);
    window.addEventListener("storage", handler);
    return () => {
      window.removeEventListener("app-today-change", handler);
      window.removeEventListener("storage", handler);
    };
  }, []);
  return today;
}
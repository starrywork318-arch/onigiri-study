import { useAppToday, setAppToday, clearAppToday } from "@/lib/app-today";

function realToday() {
  return new Date().toISOString().slice(0, 10);
}

// Dev/test control to simulate "today" so missed-item behaviour can be checked
// without waiting for midnight. Non-destructive: it only shifts the app's
// client-side notion of today used for display and missed classification.
export default function DevTodayControl() {
  const today = useAppToday();
  const overridden = today !== realToday();
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-[#D9CDB6] bg-[#FBF7F0] px-3 py-2 text-[11px] text-[#8A867C]">
      <span className="font-mono uppercase tracking-[0.14em]">🧪 Simulate today</span>
      <input
        type="date"
        value={today}
        onChange={(e) => (e.target.value ? setAppToday(e.target.value) : clearAppToday())}
        className="rounded-md border border-[#E2D8C7] bg-white px-2 py-1 text-[11px] text-[#1E2A24]"
      />
      {overridden && (
        <button
          type="button"
          onClick={clearAppToday}
          className="rounded-full border border-[#E2D8C7] bg-white px-2.5 py-1 text-[10.5px] font-medium text-[#2E4739] hover:bg-[#F7F1E6]"
        >
          Reset to real today
        </button>
      )}
    </div>
  );
}
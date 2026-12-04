import { useState } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

const WEEKDAYS = [
  { n: 0, label: "Sun" },
  { n: 1, label: "Mon" },
  { n: 2, label: "Tue" },
  { n: 3, label: "Wed" },
  { n: 4, label: "Thu" },
  { n: 5, label: "Fri" },
  { n: 6, label: "Sat" },
];

export default function PlanSettingsDialog({ open, onOpenChange, settings, onSave }) {
  const [cap, setCap] = useState(String(settings?.capacity_minutes || 180));
  const [daysOff, setDaysOff] = useState(new Set(settings?.days_off || []));
  const [blackout, setBlackout] = useState((settings?.blackout_dates || []).join("\n"));

  const toggleDay = (n) =>
    setDaysOff((prev) => {
      const next = new Set(prev);
      if (next.has(n)) next.delete(n);
      else next.add(n);
      return next;
    });

  const save = () => {
    onSave({
      capacity_minutes: Math.max(15, Math.min(720, Number(cap) || 180)),
      days_off: [...daysOff],
      blackout_dates: blackout.split(/\s+/).map((s) => s.trim()).filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s)),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Availability</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-[12.5px]">
          <label className="block">
            <span className="text-[#6B6A60]">Daily capacity (minutes)</span>
            <input
              type="number"
              min={15}
              max={720}
              value={cap}
              onChange={(e) => setCap(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#E2D8C7] px-2.5 py-1.5 text-[12px] outline-none focus:border-[#2E4739]"
            />
          </label>
          <div>
            <span className="text-[#6B6A60]">Weekly days off</span>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {WEEKDAYS.map((d) => (
                <button
                  key={d.n}
                  type="button"
                  onClick={() => toggleDay(d.n)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                    daysOff.has(d.n) ? "border-[#2E4739] bg-[#2E4739] text-[#FBF7F0]" : "border-[#E2D8C7] bg-white text-[#6B6A60]"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>
          <label className="block">
            <span className="text-[#6B6A60]">Blackout dates (one per line, YYYY-MM-DD)</span>
            <textarea
              value={blackout}
              onChange={(e) => setBlackout(e.target.value)}
              rows={3}
              className="mt-1 w-full rounded-lg border border-[#E2D8C7] px-2.5 py-1.5 font-mono text-[11px] outline-none focus:border-[#2E4739]"
            />
          </label>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onOpenChange}>Cancel</Button>
          <Button className="bg-[#2E4739] text-[#FBF7F0] hover:bg-[#243a2e]" onClick={save}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
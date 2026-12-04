import { useState } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export default function MissedDaysDialog({ open, onOpenChange, onConfirm, today }) {
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>I missed days</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-[12.5px]">
          <p className="text-[#6B6A60]">Mark study as missed for a date range. Those items become the backlog to rebalance.</p>
          <label className="block">
            <span className="text-[#6B6A60]">From</span>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-1 w-full rounded-lg border border-[#E2D8C7] px-2.5 py-1.5 text-[12px]" />
          </label>
          <label className="block">
            <span className="text-[#6B6A60]">To</span>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="mt-1 w-full rounded-lg border border-[#E2D8C7] px-2.5 py-1.5 text-[12px]" />
          </label>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onOpenChange}>Cancel</Button>
          <Button className="bg-[#2E4739] text-[#FBF7F0] hover:bg-[#243a2e]" onClick={() => onConfirm(from, to)}>
            Mark missed & rebalance
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
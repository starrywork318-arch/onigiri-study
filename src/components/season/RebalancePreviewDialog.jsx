import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { hhmm } from "@/lib/rebalance";
import { formatDayLabel } from "@/lib/scheduler";
import EditableText from "@/components/EditableText";

export default function RebalancePreviewDialog({ open, onOpenChange, preview, onApply, applying }) {
  const p = preview;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[80vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Rebalance preview</DialogTitle>
        </DialogHeader>
        {!p ? (
          <p className="text-[12.5px] text-[#8A867C]">Working out a new plan…</p>
        ) : (
          <div className="space-y-3 text-[12.5px]">
            <p className="text-[#1E2A24]">
              <span className="font-semibold">{p.items_moved}</span> item{p.items_moved === 1 ? "" : "s"} move to a new day.
              {p.unplaced > 0 && <span className="ml-1 text-rose-600">· {p.unplaced} couldn't fit.</span>}
            </p>
            <p className="text-[11px] text-[#8A867C]">
              Sessions you moved yourself stay put — only auto-planned sessions are reshuffled.
            </p>

            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#8A867C]">Next 14 days — load before → after</p>
              <ul className="mt-1.5 max-h-44 space-y-0.5 overflow-y-auto">
                {p.afterLoad.map((a, i) => (
                  <li key={a.date} className="flex items-center justify-between font-mono text-[11px] text-[#6B6A60]">
                    <span>{formatDayLabel(a.date)}</span>
                    <span>
                      {hhmm(p.beforeLoad[i].minutes)} → {hhmm(a.minutes)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {p.movedFar?.length > 0 && (
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#8A867C]">Moved more than 3 days</p>
                <ul className="mt-1.5 space-y-0.5">
                  {p.movedFar.map((m, i) => (
                    <li key={i} className="text-[#6B6A60]">
                      <span className="text-[#1E2A24]">{m.title}</span>: {formatDayLabel(m.from)} → {formatDayLabel(m.to)}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {p.overload?.length > 0 && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11.5px] text-rose-700">
                Not enough time before <EditableText id={`exam.name.${p.overload[0].exam.id}`}>{p.overload[0].exam.name}</EditableText>. See the overload warning for options.
              </p>
            )}
          </div>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={onOpenChange}>Cancel</Button>
          <Button className="bg-[#2E4739] text-[#FBF7F0] hover:bg-[#243a2e]" disabled={!p || applying} onClick={onApply}>
            {applying ? "Applying…" : "Apply"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
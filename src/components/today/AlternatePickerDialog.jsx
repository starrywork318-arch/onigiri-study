import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { RotateCcw } from "lucide-react";

const REL_LABEL = { match: "similar urgency", lower: "slightly less urgent", higher: "slightly more urgent" };

// Picker for choosing an alternate topic that replaces an AI-recommended
// Must-Study topic. Lists only eligible, similar-urgency topics (computed by
// alternateCandidates). When an alternate is already active, a "Restore
// original" control brings the AI pick back.
export default function AlternatePickerDialog({ open, onOpenChange, originalTopic, candidates, color, onPick, onRestore, hasAlternate }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Choose an alternate topic</DialogTitle>
          <DialogDescription>
            Replaces the AI pick: <span className="font-medium text-foreground">{originalTopic?.title}</span>. Only
            not-yet-completed topics of similar urgency are listed.
          </DialogDescription>
        </DialogHeader>

        <div className="-mx-1 max-h-[300px] overflow-y-auto">
          {candidates.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-muted-foreground">
              No eligible similar-urgency topics available.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {candidates.map((c) => (
                <li key={c.topic.id}>
                  <button
                    type="button"
                    onClick={() => onPick(c.topic.id)}
                    className="flex w-full items-center gap-2.5 px-1 py-2.5 text-left transition-colors hover:bg-muted/50"
                  >
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: color || "#2E4739" }} />
                    <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">{c.topic.title}</span>
                    {c.topic.frequency ? (
                      <span className="shrink-0 font-mono text-[10px] text-muted-foreground">×{c.topic.frequency}</span>
                    ) : null}
                    <span className="shrink-0 text-[10px] text-muted-foreground">{REL_LABEL[c.rel]}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {hasAlternate && (
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onRestore} className="gap-1.5">
              <RotateCcw className="h-3.5 w-3.5" /> Restore original
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
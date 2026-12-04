import { useState } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export default function BaselinePrompt({ open, onOpenChange, files = [], onMark }) {
  const [picked, setPicked] = useState({});
  const selected = files.filter((f) => picked[f.id]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Mark your baseline files</DialogTitle>
        </DialogHeader>
        <p className="text-[12px] text-[#6B6A60]">
          Choose which existing note files defined your current topics. This won't change your topics — it just sets the
          baseline so future uploads only suggest new topics.
        </p>
        <ul className="mt-3 space-y-1.5">
          {files.map((f) => (
            <li key={f.id}>
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#EFE7D9] px-3 py-2 text-[12px] hover:bg-[#F7F1E6]">
                <input
                  type="checkbox"
                  checked={!!picked[f.id]}
                  onChange={(e) => setPicked((p) => ({ ...p, [f.id]: e.target.checked }))}
                />
                <span className="truncate text-[#1E2A24]">{f.file_name}</span>
              </label>
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Skip for now
          </Button>
          <Button
            disabled={!selected.length}
            className="bg-[#2E4739] text-[#FBF7F0] hover:bg-[#243a2e]"
            onClick={() => {
              onMark(selected.map((f) => f.id));
              setPicked({});
            }}
          >
            Mark as baseline
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
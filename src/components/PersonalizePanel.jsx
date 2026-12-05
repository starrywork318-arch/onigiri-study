import { useState } from "react";
import { Pencil } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { LABEL_GROUPS, getDefault } from "@/lib/labels";
import { useLabels } from "@/lib/LabelsContext";

// The Personalize mode: a panel listing every renamable label grouped, each
// with an inline editable input, a per-label reset, and a global reset-all
// with confirmation. Pencils never appear outside this panel.
export default function PersonalizeButton() {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          title="Personalize labels"
          className="flex items-center gap-1.5 rounded-xl border border-[#E2D8C7] bg-white/60 px-2.5 py-1.5 text-[12px] font-medium text-[#5B5A54] transition-colors hover:border-[#2E4739] hover:bg-[#F1EADF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E4739]/40"
        >
          <Pencil className="h-3.5 w-3.5" strokeWidth={1.8} />
          <span className="hidden sm:inline">Personalize</span>
        </button>
      </SheetTrigger>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Personalize labels</SheetTitle>
        </SheetHeader>
        <Body />
      </SheetContent>
    </Sheet>
  );
}

function Body() {
  const { t, isRenamed, save, reset, resetAll } = useLabels();
  const [drafts, setDrafts] = useState({});
  const [confirmAll, setConfirmAll] = useState(false);

  const cur = (key) => (drafts[key] !== undefined ? drafts[key] : t(key));
  const commit = (key, value) => {
    if (value === undefined) return;
    const ok = save(key, value);
    setDrafts((d) => {
      const n = { ...d };
      delete n[key];
      return n;
    });
    if (!ok) {
      // invalid name: dropping the draft reverts the input to the stored/default name
    }
  };
  const revert = (key) =>
    setDrafts((d) => {
      const n = { ...d };
      delete n[key];
      return n;
    });

  return (
    <div className="space-y-5 px-5 pb-8">
      <p className="text-[12px] leading-relaxed text-[#6B6A60]">
        Rename sections, levels and tabs to fit how you study. Logic, scheduling and grading keep
        using the original keys, so nothing else changes.
      </p>

      {LABEL_GROUPS.map((g) => (
        <div key={g.id}>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#8A867C]">{g.label}</p>
          <div className="mt-2 space-y-2">
            {g.items.map((it) => {
              const key = it.key;
              const renamed = isRenamed(key);
              return (
                <div key={key} className="rounded-xl border border-[#EFE7D9] bg-white px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-[10.5px] text-[#A9A296]">Default: {getDefault(key)}</p>
                    {renamed && (
                      <button
                        type="button"
                        onClick={() => {
                          reset(key);
                          revert(key);
                        }}
                        className="shrink-0 text-[10px] font-medium text-[#2E4739] hover:underline"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                  <input
                    value={cur(key)}
                    onChange={(e) => setDrafts((d) => ({ ...d, [key]: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        commit(key, e.target.value); // commit directly from the input value
                        e.target.blur();
                      } else if (e.key === "Escape") {
                        e.preventDefault();
                        revert(key);
                        e.target.blur();
                      }
                    }}
                    onBlur={(e) => commit(key, e.target.value)}
                    maxLength={30}
                    className="mt-1 w-full rounded-lg border border-[#E2D8C7] bg-white px-2.5 py-1.5 text-[12.5px] text-[#1E2A24] outline-none focus:border-[#2E4739]"
                  />
                </div>
              );
            })}
          </div>
        </div>
      ))}

      <div className="sticky bottom-0 -mx-5 mt-2 border-t border-[#EFE7D9] bg-white px-5 pb-4 pt-3">
        <button
          type="button"
          onClick={() => setConfirmAll(true)}
          className="w-full rounded-full border border-[#E2D8C7] bg-white px-4 py-2 text-[12px] font-medium text-[#9a4a36] transition-colors hover:bg-[#FBE7E0]"
        >
          Reset all names
        </button>
      </div>

      <AlertDialog open={confirmAll} onOpenChange={setConfirmAll}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset all names?</AlertDialogTitle>
            <AlertDialogDescription>
              This restores every label to its default. You can rename them again anytime.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                resetAll();
                setConfirmAll(false);
              }}
              className="bg-[#2E4739] text-[#FBF7F0] hover:bg-[#243a2e]"
            >
              Reset all
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
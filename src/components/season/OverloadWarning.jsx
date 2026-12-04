import { AlertTriangle } from "lucide-react";
import { hhmm } from "@/lib/rebalance";
import EditableText from "@/components/EditableText";

// overload: [{ exam, mustMinutes, availableMinutes, moveToOptional: [{item,title}] }]
// options: onRaiseCapacity, onAddDayBack, onMoveToOptional(itemIds), onDismiss
export default function OverloadWarning({ overload, onRaiseCapacity, onAddDayBack, onMoveToOptional, onDismiss }) {
  if (!overload || overload.length === 0) return null;
  const top = overload[0];
  return (
    <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4">
      <div className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 text-rose-600" strokeWidth={2} />
        <p className="text-[12.5px] font-semibold text-rose-700">
          Not enough time: {hhmm(top.mustMinutes)} of must-study left, {hhmm(top.availableMinutes)} available before <EditableText id={`exam.name.${top.exam.id}`}>{top.exam.name}</EditableText>.
        </p>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={onRaiseCapacity} className="rounded-full border border-rose-300 bg-white px-3 py-1.5 text-[11.5px] font-medium text-rose-700 hover:bg-rose-100">
          Raise daily capacity
        </button>
        <button type="button" onClick={onAddDayBack} className="rounded-full border border-rose-300 bg-white px-3 py-1.5 text-[11.5px] font-medium text-rose-700 hover:bg-rose-100">
          Add a day off back
        </button>
        <button type="button" onClick={() => onMoveToOptional(top.moveToOptional.map((m) => m.item.id))} className="rounded-full border border-rose-300 bg-white px-3 py-1.5 text-[11.5px] font-medium text-rose-700 hover:bg-rose-100">
          Move {top.moveToOptional.length} low-frequency must → optional
        </button>
        <button type="button" onClick={onDismiss} className="rounded-full border border-rose-300 bg-white px-3 py-1.5 text-[11.5px] font-medium text-rose-700 hover:bg-rose-100">
          Keep plan as is
        </button>
      </div>
      {top.moveToOptional.length > 0 && (
        <p className="mt-2 text-[11px] text-rose-600">
          Would move: {top.moveToOptional.map((m) => m.title).join(", ")}
        </p>
      )}
    </div>
  );
}
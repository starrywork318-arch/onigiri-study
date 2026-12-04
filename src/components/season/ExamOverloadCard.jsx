import { Link } from "@tanstack/react-router";
import { AlertTriangle } from "lucide-react";
import { useEffect, useState } from "react";
import { getOverloadState } from "@/lib/study-fns";
import { asList } from "@/lib/list";
import { hhmm } from "@/lib/rebalance";
import EditableText from "@/components/EditableText";

export default function ExamOverloadCard({ examId }) {
  const [overload, setOverload] = useState([]);
  useEffect(() => {
    let alive = true;
    getOverloadState({ data: { examIds: [examId] } })
      .then((r) => { if (alive) setOverload(asList(r)); })
      .catch(() => { if (alive) setOverload([]); });
    return () => { alive = false; };
  }, [examId]);
  if (!overload.length) return null;
  const top = overload[0];
  return (
    <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4">
      <div className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 text-rose-600" strokeWidth={2} />
        <p className="text-[12.5px] font-semibold text-rose-700">
          Not enough time: {hhmm(top.mustMinutes)} of must-study left, {hhmm(top.availableMinutes)} available before <EditableText id={`exam.name.${top.exam.id}`}>{top.exam.name}</EditableText>.
        </p>
      </div>
      <Link to="/season" className="mt-2 inline-block text-[11.5px] font-medium text-rose-700 underline">
        Rebalance in the Season tab
      </Link>
    </div>
  );
}
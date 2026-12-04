import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { useStudyData } from "@/lib/study-cache";
import { examColors } from "@/lib/season-calendar";
import ExamFilter from "@/components/ExamFilter";
import { getProgressData } from "@/lib/progress-fns";
import StatCards from "@/components/progress/StatCards";
import DistributionDonut from "@/components/progress/DistributionDonut";
import MasteryTimeline from "@/components/progress/MasteryTimeline";
import ActivityChart from "@/components/progress/ActivityChart";
import EditableText from "@/components/EditableText";

export default function ProgressDashboard() {
  const { exams } = useStudyData();
  const colors = examColors(exams);
  const [filter, setFilter] = useState(null); // null = all exams
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const fetchProgress = useServerFn(getProgressData);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    fetchProgress({ data: { examIds: filter ? [...filter] : undefined } })
      .then((d) => { if (alive) { setData(d); setLoading(false); } })
      .catch((e) => { if (alive) { setError(String(e?.message || e)); setLoading(false); } });
    return () => { alive = false; };
  }, [filter]);

  const toggleExam = (id) =>
    setFilter((f) => {
      const s = new Set(f || []);
      if (s.has(id)) s.delete(id); else s.add(id);
      return s.size ? s : null;
    });
  const onAll = () => setFilter(null);

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 md:px-8">
      <header className="mb-5">
        <p className="label-tiny">Mastery</p>
        <h1 className="font-heading text-3xl font-semibold text-[#1E2A24]">
          <EditableText id="progress.title">Mastery progress</EditableText>
        </h1>
        <p className="mt-1 text-[13px] text-[#6B6A60]">
          <EditableText id="progress.subtitle">How topics move from never heard toward teach over time.</EditableText>
        </p>
      </header>

      <div className="mb-5">
        <ExamFilter exams={exams} colors={colors} filter={filter} onToggleExam={toggleExam} onAll={onAll} />
      </div>

      {loading && (
        <div className="flex items-center gap-2 px-1 text-[#8A867C]">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading progress…
        </div>
      )}
      {!loading && error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-[12px] text-rose-700">
          Couldn't load progress — {error}
        </div>
      )}
      {!loading && data && data.totals.topics === 0 && (
        <div className="card-craft p-8 text-center text-[13px] text-[#6B6A60]">
          No topics yet for this selection. Add a source file to an exam and the mastery breakdown will appear here.
        </div>
      )}
      {!loading && data && data.totals.topics > 0 && (
        <div className="space-y-5">
          <StatCards totals={data.totals} />
          <div className="grid gap-5 lg:grid-cols-2">
            <DistributionDonut distribution={data.distribution} />
            <MasteryTimeline timeline={data.timeline} />
          </div>
          <ActivityChart activity={data.activity} methodCounts={data.methodCounts} />
        </div>
      )}
    </div>
  );
}
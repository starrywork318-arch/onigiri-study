import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, CalendarRange } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { asList } from "@/lib/list";
import { formatLongDate, todayISO } from "@/lib/scheduler";
import {
  addDaysISO,
  addMonthsISO,
  buildSeasonCalendar,
  monthGrid,
  monthLabel,
  weekDays,
  weekLabel,
} from "@/lib/season-calendar";
import SeasonToolbar from "@/components/season/SeasonToolbar";
import DayView from "@/components/season/DayView";
import WeekView from "@/components/season/WeekView";
import MonthView from "@/components/season/MonthView";

export const Route = createFileRoute("/_authed/season")({
  ssr: false,
  head: () => ({ meta: [{ title: "Exam season" }] }),
  component: SeasonPage,
});

const VIEW_KEY = "examplanner.season.view";

function SeasonPage() {
  const [state, setState] = useState({ loading: true, exams: [], topics: [], attempts: [], sessions: [] });
  const [view, setView] = useState(() =>
    typeof window !== "undefined" ? window.localStorage.getItem(VIEW_KEY) || "week" : "week"
  );
  const [anchor, setAnchor] = useState(todayISO());
  const [filter, setFilter] = useState(null);

  useEffect(() => {
    let alive = true;
    Promise.all([
      base44.entities.Exam.list({ sort: "exam_date" }),
      base44.entities.Topic.list({ sort: "-created_date", limit: 500 }),
      base44.entities.QuizAttempt.list({ sort: "-created_date", limit: 200 }),
      base44.entities.TeachSession.list({ sort: "-created_date", limit: 200 }),
    ])
      .then(([exams, topics, att, sess]) => {
        if (!alive) return;
        setState({
          loading: false,
          exams: asList(exams),
          topics: asList(topics),
          attempts: asList(att),
          sessions: asList(sess),
        });
      })
      .catch(() => {
        if (alive) setState({ loading: false, exams: [], topics: [], attempts: [], sessions: [] });
      });
    return () => {
      alive = false;
    };
  }, []);

  const setViewPersist = (v) => {
    setView(v);
    if (typeof window !== "undefined") window.localStorage.setItem(VIEW_KEY, v);
  };

  const cal = useMemo(
    () => buildSeasonCalendar(state.exams, state.topics, state.attempts, state.sessions, todayISO()),
    [state]
  );

  const filteredDays = useMemo(() => {
    if (!filter) return cal.days;
    const m = new Map();
    for (const [date, day] of cal.days) {
      const keep = (arr) => arr.filter((it) => it.exam && filter.has(it.exam.id));
      const papers = day.papers.filter((p) => filter.has(p.id));
      const next = {
        ...day,
        must: keep(day.must),
        optional: keep(day.optional),
        recheck: keep(day.recheck),
        completed: keep(day.completed),
        missed: keep(day.missed),
        papers,
      };
      if (
        next.must.length ||
        next.optional.length ||
        next.recheck.length ||
        next.completed.length ||
        next.missed.length ||
        next.papers.length
      )
        m.set(date, next);
    }
    return m;
  }, [cal, filter]);

  const today = todayISO();

  const step = (dir) => {
    if (view === "day") setAnchor(addDaysISO(anchor, dir));
    else if (view === "week") setAnchor(addDaysISO(anchor, dir * 7));
    else setAnchor(addMonthsISO(anchor, dir));
  };

  const pickDate = (d) => {
    setAnchor(d);
    setViewPersist("day");
  };

  const toggleExam = (id) =>
    setFilter((prev) => {
      if (!prev) return new Set([id]);
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next.size === 0 ? null : next;
    });

  const label =
    view === "day" ? formatLongDate(anchor) : view === "week" ? weekLabel(anchor) : monthLabel(anchor);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 md:px-8 md:py-12">
      <div className="flex items-center gap-2">
        <CalendarRange className="h-4 w-4 text-[#8A867C]" strokeWidth={1.8} />
        <p className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-[#8A867C]">Exam season</p>
      </div>
      <h1 className="mt-2 font-heading text-[28px] font-semibold leading-[1.05] tracking-tight text-[#1E2A24] md:text-[40px]">
        One plan for every paper
      </h1>

      {state.loading ? (
        <div className="mt-6 h-[420px] animate-pulse rounded-[22px] border border-[#E2D8C7] bg-white/70" />
      ) : cal.exams.length === 0 ? (
        <div className="mt-6 rounded-[22px] border border-dashed border-[#DCCFBB] bg-[#FFFDF9] px-6 py-12 text-center">
          <h2 className="font-heading text-[22px] font-semibold text-[#1E2A24]">No exams on the horizon</h2>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-[#6B6A60]">
            Add each paper in your season and its topics — the calendar builds itself from there.
          </p>
          <Link
            to="/exams"
            className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-[#2E4739] px-4 py-2 text-[12px] font-semibold text-[#FBF7F0]"
          >
            Add your exams
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
          </Link>
        </div>
      ) : (
        <>
          <div className="mt-5">
            <SeasonToolbar
              view={view}
              onView={setViewPersist}
              label={label}
              onPrev={() => step(-1)}
              onNext={() => step(1)}
              onToday={() => setAnchor(today)}
              exams={cal.exams}
              colors={cal.colors}
              filter={filter}
              onToggleExam={toggleExam}
              onAllExams={() => setFilter(null)}
            />
          </div>

          <div className="mt-4">
            {view === "day" && (
              <DayView date={anchor} day={filteredDays.get(anchor)} colors={cal.colors} />
            )}
            {view === "week" && (
              <WeekView weekDates={weekDays(anchor)} days={filteredDays} colors={cal.colors} today={today} />
            )}
            {view === "month" && (
              <MonthView
                gridDates={monthGrid(anchor)}
                days={filteredDays}
                colors={cal.colors}
                today={today}
                anchor={anchor}
                onPickDate={pickDate}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}
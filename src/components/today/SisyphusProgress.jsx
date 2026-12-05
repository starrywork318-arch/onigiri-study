import { useEffect, useState } from "react";

// Animated Sisyphus-style silhouette for the Today section: a figure pushing a
// boulder up a slope. The climber (figure + boulder) translates up the hill in
// proportion to daily progress (done/total). When everything is done, the
// boulder rolls over the summit and the figure swaps to a brief arms-up
// celebration, with a short humorous status line.
//
// Motion rules:
//  - The climber position uses a CSS transform with a transition, so only
//    meaningful progress changes animate (no looping/idle animation).
//  - Under prefers-reduced-motion, transitions and the victory roll are
//    suppressed (snap to position, celebration pose without motion).
//  - Progress is derived purely from props, so a refresh/revisit re-renders at
//    the correct position.

const HILL_FILL = "#E8E0D0";
const SLOPE_LINE = "#D2C9B8";
const FIG = "#2E4739";
const ROCK = "#E2705A";
const ROCK_HI = "#F1B49A";

export default function SisyphusProgress({ done, total, progress }) {
  const p = Math.max(0, Math.min(1, progress || 0));
  const pct = Math.round(p * 100);
  const [reduced, setReduced] = useState(false);
  const [ready, setReady] = useState(false);
  const [victory, setVictory] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(mq.matches);
    on();
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    if (p >= 1 && total > 0) {
      const t = setTimeout(() => setVictory(true), reduced ? 0 : 820);
      return () => clearTimeout(t);
    }
    if (victory) setVictory(false);
  }, [p, total, reduced, victory]);

  // Contact point along the uphill slope (bottom-left → summit).
  const cx = 38 + p * 202;
  const cy = 114 - p * 80;
  const climberTransform = `translate(${cx}px, ${cy}px)`;
  const climberTransition = ready && !reduced ? "transform 0.6s cubic-bezier(0.22,0.61,0.36,1)" : "none";
  const rollStyle = !reduced && victory ? { animation: "sisyphus-roll 0.8s ease-in forwards" } : undefined;

  const status =
    p >= 1
      ? "Summit reached. The boulder stays — for now. Sisyphus rests, briefly."
      : p === 0
      ? "The boulder awaits. The first push is the hardest."
      : "Up the hill. Keep pushing.";

  return (
    <div className="card-craft flex items-center gap-4 px-4 py-3">
      <svg
        viewBox="0 0 300 140"
        className="h-[92px] w-auto max-w-[248px] shrink-0"
        role="img"
        aria-label={`Daily progress: ${done} of ${total} topics done, ${pct} percent`}
      >
        {/* hill */}
        <path
          d="M0 140 L0 122 L30 119 L62 110 L98 96 L136 78 L176 58 L214 42 L250 31 L272 38 L290 52 L300 60 L300 140 Z"
          fill={HILL_FILL}
        />
        <path
          d="M0 122 L30 119 L62 110 L98 96 L136 78 L176 58 L214 42 L250 31"
          fill="none"
          stroke={SLOPE_LINE}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* summit flag */}
        <line x1="250" y1="31" x2="250" y2="11" stroke={FIG} strokeWidth="1.5" />
        <path d="M250 11 L263 15 L250 19 Z" fill={FIG} />

        {/* climber group (figure + boulder), moves with progress */}
        <g
          className="sisyphus-anim"
          style={{ transform: climberTransform, transition: climberTransition, transformBox: "view-box", transformOrigin: "0 0" }}
        >
          {victory ? (
            // celebrating figure — arms up
            <g stroke={FIG} strokeWidth="6" strokeLinecap="round" fill="none">
              <circle cx="-18" cy="-30" r="5" fill={FIG} stroke="none" />
              <path d="M-18 -25 L-18 -10" />
              <path d="M-18 -22 L-26 -32" />
              <path d="M-18 -22 L-10 -32" />
              <path d="M-18 -10 L-24 -1" />
              <path d="M-18 -10 L-12 -1" />
            </g>
          ) : (
            // pushing figure — leaning into the boulder
            <g stroke={FIG} strokeWidth="6.5" strokeLinecap="round" fill="none">
              <circle cx="-26" cy="-26" r="5" fill={FIG} stroke="none" />
              <path d="M-26 -21 L-18 -10" />
              <path d="M-20 -16 L-6 -14" />
              <path d="M-18 -10 L-28 -1" />
              <path d="M-18 -10 L-10 -1" />
            </g>
          )}
          {/* boulder — rolls over the summit on victory */}
          <g className="sisyphus-anim" style={{ ...rollStyle, transformBox: "fill-box", transformOrigin: "center" }}>
            <circle cx="0" cy="-12" r="12" fill={ROCK} />
            <circle cx="-3" cy="-16" r="3.5" fill={ROCK_HI} opacity="0.7" />
          </g>
        </g>
      </svg>
      <div className="min-w-0">
        <p className="font-mono text-[13px] font-semibold text-[#1E2A24]">
          {done}/{total} <span className="text-[#8A867C]">· {pct}%</span>
        </p>
        <p className="mt-1 text-[12px] leading-snug text-[#6B6A60]">{status}</p>
      </div>
    </div>
  );
}
import { useEffect, useMemo, useState } from "react";

// Sisyphus silhouette styled after the reference: a terracotta sky, a solid
// black triangular mountain with a white meander along the slope, a black
// boulder, and a white outlined figure. The boulder climbs the slope with
// Must-Study progress and reaches the summit at 100%. Sisyphus keeps a
// looping push rhythm that eases as the day goes on. When all optional topics
// are done he sits down. If 11:59 PM local time passes with topics left, the
// boulder rolls back down for the day.

const INK = "#111111";

const BOTTOM = { x: 16, y: 156 };
const PEAK = { x: 150, y: 30 };
const SLOPE_DX = PEAK.x - BOTTOM.x; // 134
const slopeY = (x) => BOTTOM.y + ((x - BOTTOM.x) / SLOPE_DX) * (PEAK.y - BOTTOM.y);
const lerp = (a, b, t) => a + (b - a) * t;
const contact = (t) => ({ x: lerp(BOTTOM.x, PEAK.x, t), y: lerp(BOTTOM.y, PEAK.y, t) });

// A white limb with a black outline: a thick black stroke under a thinner
// white one.
function Limb({ d, w = 5 }) {
  return (
    <g fill="none" strokeLinecap="round">
      <path d={d} stroke={INK} strokeWidth={w} />
      <path d={d} stroke="#ffffff" strokeWidth={w - 2} />
    </g>
  );
}

function PushFig({ leanAnim, baseLean, reduced }) {
  return (
    <g>
      <Limb d="M-3 -14 L-8 -1" />
      <Limb d="M3 -14 L7 -1" />
      <g
        className="sisyphus-anim"
        style={{
          transformBox: "fill-box",
          transformOrigin: "50% 100%",
          transform: leanAnim ? undefined : `rotate(${baseLean}deg)`,
          "--baseLean": `${baseLean}deg`,
          animation: leanAnim,
        }}
      >
        <path d="M-6 -30 L6 -30 L8 -14 L-8 -14 Z" fill="#ffffff" stroke={INK} strokeWidth="1.4" />
        <Limb d="M4 -28 L15 -22" />
        <Limb d="M-1 -27 L11 -23" />
        <circle cx="1" cy="-36" r="4.5" fill="#ffffff" stroke={INK} strokeWidth="1.4" />
        <path d="M-3.5 -37.5 Q1 -42.5 5.5 -37.5 Z" fill={INK} />
      </g>
    </g>
  );
}

function SitFig() {
  return (
    <g>
      <Limb d="M0 -10 L17 -2" />
      <g fill="none" strokeLinecap="round">
        <path d="M2 -10 L-5 -26" stroke={INK} strokeWidth="6" />
        <path d="M2 -10 L-5 -26" stroke="#ffffff" strokeWidth="4" />
      </g>
      <circle cx="-6" cy="-28" r="4.5" fill="#ffffff" stroke={INK} strokeWidth="1.4" />
      <path d="M-10 -29 Q-6 -33 -2 -29 Z" fill={INK} />
      <Limb d="M-2 -22 L7 -10" />
    </g>
  );
}

function CelebrateFig() {
  return (
    <g>
      <Limb d="M0 -14 L-3 0" />
      <Limb d="M0 -14 L3 0" />
      <path d="M-6 -30 L6 -30 L7 -14 L-7 -14 Z" fill="#ffffff" stroke={INK} strokeWidth="1.4" />
      <Limb d="M5 -28 L11 -38" />
      <Limb d="M-5 -28 L-11 -38" />
      <circle cx="0" cy="-36" r="4.5" fill="#ffffff" stroke={INK} strokeWidth="1.4" />
      <path d="M-4 -37.5 Q0 -42.5 4 -37.5 Z" fill={INK} />
    </g>
  );
}

function SlumpedFig() {
  return (
    <g>
      <Limb d="M0 -8 L14 -1" />
      <g fill="none" strokeLinecap="round">
        <path d="M0 -8 L9 -22" stroke={INK} strokeWidth="6" />
        <path d="M0 -8 L9 -22" stroke="#ffffff" strokeWidth="4" />
      </g>
      <circle cx="11" cy="-24" r="4.5" fill="#ffffff" stroke={INK} strokeWidth="1.4" />
      <path d="M7 -27 Q11 -30 15 -27 Z" fill={INK} />
      <Limb d="M5 -16 L4 -6" />
    </g>
  );
}

export default function SisyphusProgress({ done, total, progress, optionalDone = 0, optionalTotal = 0 }) {
  const p = Math.max(0, Math.min(1, progress || 0));
  const pct = Math.round(p * 100);
  const [now, setNow] = useState(() => new Date());
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMq = () => setReduced(mq.matches);
    onMq();
    mq.addEventListener?.("change", onMq);
    const tick = setInterval(() => setNow(new Date()), 30000);
    return () => {
      clearInterval(tick);
      mq.removeEventListener?.("change", onMq);
    };
  }, []);

  const hour = now.getHours();
  const minute = now.getMinutes();
  const deadlined = hour === 23 && minute >= 59 && p < 1;
  const summit = p >= 1 && total > 0;
  const allOptionalsDone = optionalTotal > 0 && optionalDone >= optionalTotal;
  const sitting = !summit && !deadlined && allOptionalsDone;
  const pushing = !summit && !deadlined && !sitting;

  // The push leans harder as the day wears on (morning -> evening).
  const phase = Math.floor(hour / 6);
  const baseLean = phase === 3 ? 9 : phase === 2 ? 6 : 4;

  const t = deadlined ? 0 : p;
  const cp = contact(t);
  const bx = cp.x + 4;
  const by = cp.y - 12;
  const feetX = Math.max(BOTTOM.x + 6, cp.x - 18);
  const feetY = slopeY(feetX) - 1;

  const leanAnim = pushing && !reduced ? "sisyphus-lean 2.8s ease-in-out infinite" : undefined;
  const fallAnim = deadlined && !reduced ? "sisyphus-fall 0.9s ease-in forwards" : undefined;
  const moveTransition = reduced ? "none" : "transform 0.6s ease";

  const status = deadlined
    ? "The day ran out — the boulder rolled back. Try again tomorrow."
    : summit
    ? "Summit reached. The boulder stays — for now."
    : sitting
    ? "Optionals done. Sisyphus sits a while."
    : p === 0
    ? "The boulder awaits. The first push is the hardest."
    : "Up the hill. Keep pushing.";

  const meander = useMemo(() => {
    const arr = [];
    const n = 13;
    for (let i = 0; i < n; i++) {
      const tt = (i + 0.5) / n;
      const x = lerp(BOTTOM.x, PEAK.x, tt);
      arr.push({ x, y: slopeY(x) });
    }
    return arr;
  }, []);

  return (
    <div className="card-craft flex items-center gap-4 px-4 py-3">
      <svg
        viewBox="0 0 300 170"
        className="h-[108px] w-auto max-w-[264px] shrink-0"
        role="img"
        aria-label={`Daily progress: ${done} of ${total} must topics done, ${pct} percent`}
      >
        <defs>
          <linearGradient id="sisy-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#D17443" />
            <stop offset="100%" stopColor="#9E502B" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="300" height="170" fill="url(#sisy-sky)" />
        <text x="12" y="20" fontFamily="var(--font-heading)" fontWeight="700" fontSize="11" letterSpacing="2.5" fill="#1a1a1a" opacity="0.78">
          SISYPHOS
        </text>

        {/* mountain */}
        <path d={`M5 165 L ${PEAK.x} ${PEAK.y} L 295 165 Z`} fill={INK} />
        {/* meander along the left slope */}
        <path d={`M${BOTTOM.x} ${BOTTOM.y} L ${PEAK.x} ${PEAK.y}`} stroke="#ffffff" strokeOpacity="0.45" strokeWidth="1.5" fill="none" />
        {meander.map((m, i) => (
          <rect key={i} x={m.x - 1.6} y={m.y - 1.6} width="3.2" height="3.2" fill="#ffffff" opacity="0.8" transform={`rotate(-42 ${m.x} ${m.y})`} />
        ))}

        {/* boulder (falls in on deadline) */}
        <g className="sisyphus-anim" style={{ transform: `translate(${bx}px, ${by}px)`, transition: moveTransition }}>
          <g className="sisyphus-anim" style={fallAnim ? { animation: fallAnim, transformBox: "fill-box", transformOrigin: "center" } : undefined}>
            <circle cx="0" cy="0" r="13" fill={INK} />
          </g>
        </g>

        {/* figure */}
        <g className="sisyphus-anim" style={{ transform: `translate(${feetX}px, ${feetY}px)`, transition: moveTransition }}>
          {deadlined ? (
            <SlumpedFig />
          ) : summit ? (
            <CelebrateFig />
          ) : sitting ? (
            <SitFig />
          ) : (
            <PushFig leanAnim={leanAnim} baseLean={baseLean} reduced={reduced} />
          )}
        </g>
      </svg>
      <div className="min-w-0">
        <p className="font-mono text-[13px] font-semibold text-[#1E2A24]">
          {done}/{total} <span className="text-[#8A867C]">· {pct}%</span>
          {optionalTotal > 0 && <span className="text-[#8A867C]"> · opt {optionalDone}/{optionalTotal}</span>}
        </p>
        <p className="mt-1 text-[12px] leading-snug text-[#6B6A60]">{status}</p>
      </div>
    </div>
  );
}
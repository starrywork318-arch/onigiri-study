// Cute onigiri (rice ball) mascot for the study companion, replacing the old
// Pac-Man graphic. Pure SVG — no external images. Idle animation is a gentle
// bob plus an occasional blink; both are disabled under prefers-reduced-motion
// via the .onigiri-anim rule in index.css. Same props/size as the old component,
// so the Companion's state wiring (idle / focusing / alldone) is unchanged.
//
// The `bg` prop is accepted for signature compatibility with the old PacMan
// component but is not used — the onigiri has no background-coloured cutout.

export default function Onigiri({ state = "idle", size = 40, bg }) {
  const offline = state === "offline";
  const happy = state === "alldone" || state === "reward";
  const focusing = state === "focusing";
  const bob = offline ? null : focusing ? "onigiri-bob 1.3s ease-in-out infinite" : "onigiri-bob 2.4s ease-in-out infinite";
  const blink = offline ? null : "onigiri-blink 4.2s ease-in-out infinite";

  return (
    <div
      className="relative onigiri-anim"
      style={{ width: size, height: size, animation: bob || undefined }}
      role="img"
      aria-label="Onigiri study companion"
    >
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden="true">
        {/* rice body — rounded triangle */}
        <path
          d="M50 7 C 59 7 65 16 71 31 L 89 76 C 92 87 84 93 73 93 L 27 93 C 16 93 8 87 11 76 L 29 31 C 35 16 41 7 50 7 Z"
          fill="#FBF3E3"
          stroke="#E6D8B8"
          strokeWidth="2.5"
        />
        {/* nori (seaweed) strip wrapping the bottom */}
        <path d="M30 77 C 36 73 64 73 70 77 L 70 93 L 30 93 Z" fill="#2E4739" />
        <path d="M30 77 C 36 73 64 73 70 77" fill="none" stroke="#202E25" strokeWidth="1" />
        {/* blush */}
        <circle cx="33" cy="56" r="4.5" fill="#F4A6B8" opacity="0.65" />
        <circle cx="67" cy="56" r="4.5" fill="#F4A6B8" opacity="0.65" />
        {/* eyes (blink) */}
        <g
          className="onigiri-anim"
          style={{ animation: blink || undefined, transformBox: "fill-box", transformOrigin: "center" }}
        >
          {happy ? (
            <>
              <path d="M36 50 Q40 46 44 50" fill="none" stroke="#1E2A24" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M56 50 Q60 46 64 50" fill="none" stroke="#1E2A24" strokeWidth="2.4" strokeLinecap="round" />
            </>
          ) : (
            <>
              <ellipse cx="40" cy="50" rx="3.3" ry="5" fill="#1E2A24" />
              <ellipse cx="60" cy="50" rx="3.3" ry="5" fill="#1E2A24" />
              <circle cx="41.2" cy="48.5" r="1" fill="#FFFFFF" opacity="0.9" />
              <circle cx="61.2" cy="48.5" r="1" fill="#FFFFFF" opacity="0.9" />
            </>
          )}
        </g>
        {/* mouth */}
        {happy ? (
          <path d="M43 63 Q50 70 57 63" fill="none" stroke="#1E2A24" strokeWidth="2.2" strokeLinecap="round" />
        ) : focusing ? (
          <ellipse cx="50" cy="64" rx="2.6" ry="1.8" fill="#9a4a36" />
        ) : (
          <path d="M46 64 Q50 61.5 54 64" fill="none" stroke="#1E2A24" strokeWidth="2" strokeLinecap="round" />
        )}
      </svg>
    </div>
  );
}
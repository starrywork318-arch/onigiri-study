// Pixel-art onigiri mascot for the study companion, replacing the old Pac-Man
// graphic. Built from a 14x14 grid of 1px cells (shapeRendering="crispEdges"),
// echoing the app icon: a rice-ball triangle with a nori band, dark outline,
// two pixel eyes, cheeks in the brand terracotta, and a tiny mouth. Idle motion
// is a gentle bob plus an opacity blink; both are disabled under
// prefers-reduced-motion via the .onigiri-anim rule in index.css. Same
// props/size as the old component, so the Companion's idle/focusing/alldone
// state wiring is unchanged. The unused `bg` prop keeps signature compat.

const COLS = 14;
const ROWS = 14;
const RICE = "#FBF3E3";
const NORI = "#2E4739"; // also the outline colour, matching the app's green
const DARK = "#1E2A24";
const CHEEK = "#E2705A";

// Point-up triangle silhouette: 2-cell tip widening to full width by row 6,
// flat full base through row 13.
const SHAPE = (() => {
  const g = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  const widthAt = (r) => (r <= 5 ? 2 + r * 2 : 14);
  for (let r = 0; r < ROWS; r++) {
    const w = widthAt(r);
    const start = Math.floor((COLS - w) / 2);
    for (let c = 0; c < w; c++) g[r][start + c] = true;
  }
  return g;
})();

const isInterior = (r, c) =>
  SHAPE[r][c] &&
  [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].every(
    ([rr, cc]) => rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS && SHAPE[rr][cc]
  );

// Silhouette (outline) rects + interior fill rects (rice vs nori band).
const SILHOUETTE = [];
const FILL = [];
for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS; c++) {
    if (!SHAPE[r][c]) continue;
    SILHOUETTE.push({ x: c, y: r });
    if (isInterior(r, c)) {
      const nori = r >= 7 && r <= 8 && c >= 1 && c <= 12;
      FILL.push({ x: c, y: r, fill: nori ? NORI : RICE });
    }
  }
}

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
      <svg viewBox={`0 0 ${COLS} ${ROWS}`} className="absolute inset-0 h-full w-full" aria-hidden="true" shapeRendering="crispEdges">
        {SILHOUETTE.map((c, i) => (
          <rect key={`s${i}`} x={c.x} y={c.y} width={1} height={1} fill={NORI} />
        ))}
        {FILL.map((c, i) => (
          <rect key={`f${i}`} x={c.x} y={c.y} width={1} height={1} fill={c.fill} />
        ))}
        {/* cheeks */}
        <rect x={3} y={6} width={1} height={1} fill={CHEEK} />
        <rect x={10} y={6} width={1} height={1} fill={CHEEK} />
        {/* mouth */}
        {happy ? (
          <rect x={6} y={6} width={2} height={1} fill={DARK} />
        ) : (
          <rect x={6} y={6} width={1} height={1} fill={DARK} />
        )}
        {/* eyes (blink) */}
        <g className="onigiri-anim" style={{ animation: blink || undefined }}>
          {happy ? (
            <>
              <rect x={3} y={5} width={2} height={1} fill={DARK} />
              <rect x={9} y={5} width={2} height={1} fill={DARK} />
            </>
          ) : (
            <>
              <rect x={4} y={5} width={1} height={1} fill={DARK} />
              <rect x={9} y={5} width={1} height={1} fill={DARK} />
            </>
          )}
        </g>
      </svg>
    </div>
  );
}
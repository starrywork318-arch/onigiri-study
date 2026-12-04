// Tiny pixel-art Pac-Man for the study companion. Pure CSS shapes — no images.
// Animation is subtle (a gentle chomp + optional bob) and is disabled when the
// user prefers reduced motion (via the .pm-anim rule in index.css). The mouth
// wedge is filled with the surrounding card background so it blends on any
// surface (default white, matching the Onigiri card).

export default function PacMan({ state = "idle", size = 40, bg = "#FFFFFF" }) {
  const chompDur =
    state === "offline" ? null : state === "idle" ? "1.1s" : state === "reward" ? "0.28s" : "0.42s";
  const bob = state === "alldone" || state === "reward" ? "pm-bob 1.3s ease-in-out infinite" : null;
  const mw = size * 0.3; // mouth wedge size

  return (
    <div className="relative pm-anim" style={{ width: size, height: size, animation: bob || undefined }}>
      {/* body */}
      <div className="absolute inset-0 rounded-full bg-[#FFD43B]" />
      {/* mouth wedge (background-coloured triangle on the right, animated open/close) */}
      <div
        className="absolute pm-anim"
        style={{
          right: -1,
          top: "50%",
          transform: "translateY(-50%)",
          width: 0,
          height: 0,
          borderTop: `${mw}px solid ${bg}`,
          borderBottom: `${mw}px solid ${bg}`,
          borderLeft: `${mw}px solid transparent`,
          transformOrigin: "left center",
          animation: chompDur ? `pm-chomp ${chompDur} ease-in-out infinite` : undefined,
        }}
      />
      {/* eye */}
      <span
        className="absolute rounded-full bg-[#1E2A24]"
        style={{ width: size * 0.1, height: size * 0.1, top: size * 0.2, left: size * 0.48 }}
      />
      {/* pellet eaten on task complete */}
      {state === "done" && (
        <span
          className="absolute pm-anim rounded-full bg-[#FFD43B]"
          style={{
            right: -size * 0.25,
            top: "50%",
            transform: "translateY(-50%)",
            width: size * 0.18,
            height: size * 0.18,
            animation: "pm-dot 0.7s ease-out forwards",
          }}
        />
      )}
    </div>
  );
}
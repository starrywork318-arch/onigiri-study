import { useEffect, useRef, useState } from "react";
import { Pause, Play, Volume2, VolumeX, RotateCcw, ChevronUp, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { makeGame, step, repopIfReady } from "@/lib/arcade/arcade-engine";
import { draw, GAME_W, GAME_H } from "@/lib/arcade/arcade-render";
import { useArcadeState, levelFromXp, xpInLevel, XP_PER_LEVEL_VAL } from "@/lib/arcade/arcade-state";
import ProgressionPanel from "@/components/arcade/ProgressionPanel";

const ICON_BTN = "grid h-9 w-9 place-items-center rounded-full border border-[#E2D8C7] bg-white text-[#2E4739] transition-colors hover:bg-[#F1EADF]";
const DIR_BTN = "grid h-12 w-12 place-items-center rounded-xl border border-[#E2D8C7] bg-white text-[#2E4739] active:bg-[#F1EADF]";

export default function ArcadeGame() {
  const canvasRef = useRef(null);
  const game = useRef(makeGame());
  const audioRef = useRef(null);
  const cb = useRef({});
  const mutedRef = useRef(false);
  const arcadeRef = useRef(null);
  const arcade = useArcadeState();
  const [paused, setPaused] = useState(false);

  const playSound = (type) => {
    if (mutedRef.current) return;
    try {
      if (!audioRef.current) audioRef.current = new (window.AudioContext || window.webkitAudioContext)();
      const ac = audioRef.current;
      if (ac.state === "suspended") ac.resume();
      const o = ac.createOscillator();
      const gn = ac.createGain();
      o.connect(gn);
      gn.connect(ac.destination);
      const cfg = {
        pellet: { f: 880, d: 0.05, v: 0.04 },
        power: { f: 1320, d: 0.18, v: 0.06 },
        ghost: { f: 1760, d: 0.12, v: 0.06 },
        death: { f: 160, d: 0.45, v: 0.08 },
      }[type] || { f: 600, d: 0.05, v: 0.04 };
      o.type = "square";
      o.frequency.value = cfg.f;
      gn.gain.value = cfg.v;
      o.start();
      gn.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + cfg.d);
      o.stop(ac.currentTime + cfg.d);
    } catch {
      /* audio unavailable */
    }
  };

  cb.current = {
    eatPellet: arcade.eatPellet,
    eatPowerPellet: arcade.eatPowerPellet,
    eatGhost: arcade.eatGhost,
    clearMaze: arcade.clearMaze,
    sound: playSound,
  };
  mutedRef.current = arcade.state.muted;
  arcadeRef.current = arcade;

  const setDir = (dir) => {
    game.current.player.nextDir = dir;
    if (audioRef.current && audioRef.current.state === "suspended") audioRef.current.resume();
  };
  const togglePause = () => setPaused((p) => {
    const np = !p;
    game.current.paused = np;
    return np;
  });
  const toggleMute = () => arcade.setMuted(!arcade.state.muted);
  const restart = () => {
    game.current = makeGame();
    setPaused(false);
  };

  useEffect(() => {
    const onKey = (e) => {
      const k = e.key.toLowerCase();
      if (["arrowup", "w"].includes(k)) setDir("up");
      else if (["arrowdown", "s"].includes(k)) setDir("down");
      else if (["arrowleft", "a"].includes(k)) setDir("left");
      else if (["arrowright", "d"].includes(k)) setDir("right");
      else if (k === "p") togglePause();
      else if (k === "m") toggleMute();
      else if (k === " " || k === "enter") {
        if (game.current.gameOver) restart();
        else togglePause();
      }
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arcade]);

  useEffect(() => {
    let raf;
    let last = performance.now();
    const ctx = canvasRef.current.getContext("2d");
    const tick = (now) => {
      const dt = Math.min(33, now - last);
      last = now;
      const g = game.current;
      repopIfReady(g, now);
      if (!g.paused && !g.gameOver) step(g, dt, now, cb.current);
      draw(ctx, g, now, arcadeRef.current);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const lvl = levelFromXp(arcade.state.xp);
  const xpInLvl = xpInLevel(arcade.state.xp);

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8A867C]">Knowledge Maze · prototype</p>
          <h1 className="font-heading text-[24px] font-semibold text-[#1E2A24]">Dr. Pellet's Knowledge Maze</h1>
        </div>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={togglePause} className={ICON_BTN} title="Pause (P)">
            {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          </button>
          <button type="button" onClick={toggleMute} className={ICON_BTN} title="Mute (M)">
            {arcade.state.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button type="button" onClick={restart} className={ICON_BTN} title="Restart">
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mb-4 rounded-2xl border border-[#EFE7D9] bg-white px-4 py-3">
        <div className="flex items-center justify-between text-[12px]">
          <span className="font-mono text-[#8A867C]">LVL {lvl}</span>
          <span className="font-mono text-[#8A867C]">
            {xpInLvl}/{XP_PER_LEVEL_VAL} XP
          </span>
        </div>
        <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#F1EADF]">
          <div className="h-full bg-[#FFD43B]" style={{ width: `${(xpInLvl / XP_PER_LEVEL_VAL) * 100}%` }} />
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
        <div>
          <div className="overflow-hidden rounded-2xl border border-[#EFE7D9] bg-[#0E1A14] p-2 shadow-[0_18px_40px_-32px_rgba(31,42,36,0.5)]">
            <canvas ref={canvasRef} width={GAME_W} height={GAME_H} className="block w-full" style={{ imageRendering: "pixelated" }} />
          </div>
          <div className="mt-3 flex justify-center lg:hidden">
            <div className="grid grid-cols-3 grid-rows-3 gap-1.5">
              <span />
              <button type="button" className={DIR_BTN} onClick={() => setDir("up")}>
                <ChevronUp className="h-6 w-6" />
              </button>
              <span />
              <button type="button" className={DIR_BTN} onClick={() => setDir("left")}>
                <ChevronLeft className="h-6 w-6" />
              </button>
              <span />
              <button type="button" className={DIR_BTN} onClick={() => setDir("right")}>
                <ChevronRight className="h-6 w-6" />
              </button>
              <span />
              <button type="button" className={DIR_BTN} onClick={() => setDir("down")}>
                <ChevronDown className="h-6 w-6" />
              </button>
              <span />
            </div>
          </div>
          <p className="mt-2 text-[11px] text-[#8A867C]">
            Move with arrow keys / WASD. P = pause, M = mute. Eat pellets for XP, grab power-ups to defeat forgotten topics.
          </p>
        </div>
        <ProgressionPanel arcade={arcade} />
      </div>

      <p className="mt-6 rounded-2xl border border-dashed border-[#E2D8C7] bg-[#FFFDF9] px-4 py-3 text-[11.5px] text-[#8A867C]">
        Prototype: XP, levels, unlocks and achievements are stored locally in your browser and never affect your study data, topics or
        scheduling. The &ldquo;Study XP&rdquo; tasks are placeholder samples — they will connect to real completed MCQs, flashcards,
        revision and past papers once you approve the design.
      </p>
    </div>
  );
}
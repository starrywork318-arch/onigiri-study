import { useEffect, useRef, useState } from "react";
import { Pause, Play, Volume2, VolumeX, RotateCcw, ChevronUp, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { makeGame, step, repopIfReady } from "@/lib/arcade/arcade-engine";
import { draw, GAME_W, GAME_H } from "@/lib/arcade/arcade-render";
import { levelFromXp, xpInLevel, XP_PER_LEVEL_VAL } from "@/lib/arcade/arcade-state";

const ICON_BTN = "grid h-9 w-9 place-items-center rounded-full border border-yellow-500/40 bg-black text-yellow-300 transition-colors hover:bg-yellow-500/10";
const DIR_BTN = "grid h-12 w-12 place-items-center rounded-xl border border-yellow-500/40 bg-black text-yellow-300 active:bg-yellow-500/10";

export default function ArcadeGame({ arcade }) {
  const canvasRef = useRef(null);
  const game = useRef(makeGame());
  const audioRef = useRef(null);
  const cb = useRef({});
  const mutedRef = useRef(false);
  const arcadeRef = useRef(null);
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
  const togglePause = () =>
    setPaused((p) => {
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
    <div className="rounded-2xl border border-yellow-500/30 bg-black p-4 shadow-[0_0_24px_-10px_rgba(255,212,59,0.4)]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-yellow-400">Maze</p>
          <h2 className="font-heading text-[18px] font-bold text-yellow-300">Pixel Arcade</h2>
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

      <div className="mb-3 rounded-lg border border-yellow-500/20 bg-black px-3 py-2">
        <div className="flex items-center justify-between text-[12px]">
          <span className="font-mono text-yellow-400">LVL {lvl}</span>
          <span className="font-mono text-yellow-400">{xpInLvl}/{XP_PER_LEVEL_VAL} XP</span>
        </div>
        <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-white/10">
          <div className="h-full bg-yellow-400" style={{ width: `${(xpInLvl / XP_PER_LEVEL_VAL) * 100}%` }} />
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-blue-500/40 bg-black p-2">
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
      <p className="mt-2 font-mono text-[10.5px] text-gray-500">
        Arrows / WASD to move. P pause · M mute. Eat pellets, grab power pellets, chomp ghosts.
      </p>
    </div>
  );
}
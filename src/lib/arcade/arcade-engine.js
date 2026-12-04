// Lightweight grid-based game engine for the Knowledge Maze prototype. Pure
// logic only — no React. The component drives it with a requestAnimationFrame
// loop and passes an `cb` object { eatPellet, eatPowerPellet, eatGhost,
// clearMaze, sound } so XP/sound are wired from the outside.

import { CELL, COLS, ROWS, MAZE, isWall, isPath, PLAYER_START, GHOST_SPAWNS } from "@/lib/arcade/maze";

export const DIRS = ["up", "down", "left", "right"];
const DV = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
const OPP = { up: "down", down: "up", left: "right", right: "left" };

const SPEED = 2.1;
const GHOST_SPEED = 1.65;
const VULN_SPEED = 1.15;
const EATEN_SPEED = 3.7;
export const POWER_MS = 6000;
const RESPAWN_MS = 3000;

function center(col, row) {
  return { x: col * CELL + CELL / 2, y: row * CELL + CELL / 2 };
}
function isPathDir(col, row, dir) {
  const v = DV[dir];
  return isPath(col + v.x, row + v.y);
}
function pelletsFromMaze() {
  const pellets = new Set();
  const power = new Set();
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const ch = MAZE[r][c];
      if (ch === ".") pellets.add(`${c},${r}`);
      else if (ch === "o") power.add(`${c},${r}`);
    }
  }
  return { pellets, power };
}

export function makeGame() {
  const { pellets, power } = pelletsFromMaze();
  const ps = center(PLAYER_START.col, PLAYER_START.row);
  return {
    player: { x: ps.x, y: ps.y, dir: "right", nextDir: "right", mouthPhase: 0 },
    ghosts: GHOST_SPAWNS.map((g, i) => {
      const c = center(g.col, g.row);
      return { x: c.x, y: c.y, dir: DIRS[i % DIRS.length], type: g.type, color: g.color, state: "normal", respawnAt: 0, home: { col: g.col, row: g.row } };
    }),
    pellets,
    powerPellets: power,
    lives: 3,
    score: 0,
    powerUntil: 0,
    paused: false,
    gameOver: false,
    clearUntil: 0,
    pendingRepop: null,
    fruit: null,
    frame: 0,
  };
}

function resetPositions(g) {
  const ps = center(PLAYER_START.col, PLAYER_START.row);
  g.player.x = ps.x;
  g.player.y = ps.y;
  g.player.dir = "right";
  g.player.nextDir = "right";
  g.ghosts.forEach((gh, i) => {
    const c = center(gh.home.col, gh.home.row);
    gh.x = c.x;
    gh.y = c.y;
    gh.state = "normal";
    gh.dir = DIRS[i % DIRS.length];
  });
  g.powerUntil = 0;
}

function stepEntity(e, dist, isPlayer) {
  const cx = Math.floor(e.x / CELL) * CELL + CELL / 2;
  const cy = Math.floor(e.y / CELL) * CELL + CELL / 2;
  if (Math.abs(e.x - cx) < dist + 0.6 && Math.abs(e.y - cy) < dist + 0.6) {
    const col = Math.floor(e.x / CELL);
    const row = Math.floor(e.y / CELL);
    if (isPlayer && e.nextDir !== e.dir && isPathDir(col, row, e.nextDir)) {
      e.x = cx;
      e.y = cy;
      e.dir = e.nextDir;
    }
    if (!isPathDir(col, row, e.dir)) {
      e.x = cx;
      e.y = cy;
      return;
    }
  }
  const v = DV[e.dir];
  const nx = e.x + v.x * dist;
  const ny = e.y + v.y * dist;
  const ncol = Math.floor(nx / CELL);
  const nrow = Math.floor(ny / CELL);
  const ccol = Math.floor(e.x / CELL);
  const crow = Math.floor(e.y / CELL);
  if (isWall(ncol, nrow) && (ncol !== ccol || nrow !== crow)) {
    e.x = cx;
    e.y = cy;
  } else {
    e.x = nx;
    e.y = ny;
  }
}

function stepGhost(g, dist, game, now) {
  const cx = Math.floor(g.x / CELL) * CELL + CELL / 2;
  const cy = Math.floor(g.y / CELL) * CELL + CELL / 2;
  if (Math.abs(g.x - cx) < dist + 0.6 && Math.abs(g.y - cy) < dist + 0.6) {
    g.x = cx;
    g.y = cy;
    const col = Math.floor(g.x / CELL);
    const row = Math.floor(g.y / CELL);
    let opts = DIRS.filter((d) => isPathDir(col, row, d) && d !== OPP[g.dir]);
    if (!opts.length) opts = [OPP[g.dir]];
    const target = g.state === "eaten" ? center(g.home.col, g.home.row) : { x: game.player.x, y: game.player.y };
    let best = opts[0];
    let bestScore = Infinity;
    for (const d of opts) {
      const v = DV[d];
      const nx = g.x + v.x * CELL;
      const ny = g.y + v.y * CELL;
      const dd = Math.hypot(nx - target.x, ny - target.y);
      const score = (g.state === "vulnerable" ? -dd : dd) + Math.random() * 6;
      if (score < bestScore) {
        bestScore = score;
        best = d;
      }
    }
    g.dir = best;
  }
  const v = DV[g.dir];
  const nx = g.x + v.x * dist;
  const ny = g.y + v.y * dist;
  const ncol = Math.floor(nx / CELL);
  const nrow = Math.floor(ny / CELL);
  const ccol = Math.floor(g.x / CELL);
  const crow = Math.floor(g.y / CELL);
  if (isWall(ncol, nrow) && (ncol !== ccol || nrow !== crow)) {
    g.x = cx;
    g.y = cy;
  } else {
    g.x = nx;
    g.y = ny;
  }
  if (g.state === "eaten") {
    const h = center(g.home.col, g.home.row);
    if (Math.hypot(g.x - h.x, g.y - h.y) < 3) g.state = now < game.powerUntil ? "vulnerable" : "normal";
  }
}

export function step(g, dt, now, cb) {
  const dist = (SPEED * dt) / 16.67;
  g.frame++;
  g.player.mouthPhase += dt;
  stepEntity(g.player, dist, true);
  const pc = `${Math.floor(g.player.x / CELL)},${Math.floor(g.player.y / CELL)}`;
  if (g.pellets.has(pc)) {
    g.pellets.delete(pc);
    g.score += 10;
    cb.eatPellet();
    cb.sound("pellet");
  }
  if (g.powerPellets.has(pc)) {
    g.powerPellets.delete(pc);
    g.score += 30;
    g.powerUntil = now + POWER_MS;
    for (const gh of g.ghosts) if (gh.state === "normal") gh.state = "vulnerable";
    cb.eatPowerPellet();
    cb.sound("power");
  }
  const powerActive = now < g.powerUntil;
  if (!powerActive) for (const gh of g.ghosts) if (gh.state === "vulnerable") gh.state = "normal";
  for (const gh of g.ghosts) {
    const spd = gh.state === "eaten" ? EATEN_SPEED : gh.state === "vulnerable" ? VULN_SPEED : GHOST_SPEED;
    stepGhost(gh, (spd * dt) / 16.67, g, now);
  }
  for (const gh of g.ghosts) {
    if (gh.state === "eaten") continue;
    if (Math.hypot(gh.x - g.player.x, gh.y - g.player.y) < CELL * 0.55) {
      if (powerActive && gh.state === "vulnerable") {
        gh.state = "eaten";
        gh.respawnAt = now + RESPAWN_MS;
        g.score += 50;
        cb.eatGhost();
        cb.sound("ghost");
      } else if (gh.state === "normal") {
        g.lives -= 1;
        cb.sound("death");
        if (g.lives <= 0) g.gameOver = true;
        else resetPositions(g);
        break;
      }
    }
  }
  if (g.fruit && now < g.fruit.until) {
    if (Math.hypot(g.player.x - g.fruit.x, g.player.y - g.fruit.y) < CELL * 0.5) {
      g.score += 100;
      g.fruit = null;
      cb.eatFruit && cb.eatFruit();
      cb.sound("power");
    }
  } else if (g.fruit && now >= g.fruit.until) {
    g.fruit = null;
  }
  if (g.pellets.size === 0 && g.powerPellets.size === 0 && !g.pendingRepop) {
    cb.clearMaze();
    g.score += 100;
    g.clearUntil = now + 1200;
    g.pendingRepop = pelletsFromMaze();
    const fc = center(7, 7);
    g.fruit = { x: fc.x, y: fc.y, until: now + 5000 };
  }
}

export function repopIfReady(g, now) {
  if (g.pendingRepop && now > g.clearUntil) {
    g.pellets = g.pendingRepop.pellets;
    g.powerPellets = g.pendingRepop.power;
    g.pendingRepop = null;
    g.clearUntil = 0;
    resetPositions(g);
    return true;
  }
  return false;
}
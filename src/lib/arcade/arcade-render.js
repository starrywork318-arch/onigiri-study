// Canvas rendering for the Knowledge Maze prototype. All artwork is drawn from
// primitives (arcs, rects) — original arcade-inspired shapes, no external
// sprites. The yellow explorer is a round body with a medical cross; ghosts are
// rounded-top silhouettes with expressive eyes.

import { CELL, COLS, ROWS, MAZE, THEMES, OUTFITS, ACCESSORIES } from "@/lib/arcade/maze";
import { POWER_MS } from "@/lib/arcade/arcade-engine";
import { levelFromXp } from "@/lib/arcade/arcade-state";

export const HUD_H = 24;
export const GAME_W = COLS * CELL;
export const GAME_H = ROWS * CELL + HUD_H;

function drawEyes(ctx, x, y, r, dir, worried) {
  for (const s of [-1, 1]) {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(x + s * r * 0.38, y - r * 0.1, r * 0.27, 0, Math.PI * 2);
    ctx.fill();
    if (worried) {
      ctx.strokeStyle = "#1a1a2a";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x + s * r * 0.38 - r * 0.16, y - r * 0.22);
      ctx.lineTo(x + s * r * 0.38 + r * 0.16, y + r * 0.02);
      ctx.moveTo(x + s * r * 0.38 + r * 0.16, y - r * 0.22);
      ctx.lineTo(x + s * r * 0.38 - r * 0.16, y + r * 0.02);
      ctx.stroke();
    } else {
      const v = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } }[dir] || { x: 0, y: 0 };
      ctx.fillStyle = "#1a1a2a";
      ctx.beginPath();
      ctx.arc(x + s * r * 0.38 + v.x * r * 0.1, y - r * 0.1 + v.y * r * 0.1, r * 0.13, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPlayer(ctx, g, outfit, acc) {
  const { x, y, dir, mouthPhase } = g.player;
  const r = CELL * 0.42;
  ctx.save();
  ctx.translate(x, y);
  const rot = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[dir] || 0;
  ctx.rotate(rot);
  const open = ((Math.sin(mouthPhase * 0.02) + 1) / 2) * 0.5 + 0.05;
  ctx.fillStyle = outfit.color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, r, open, Math.PI * 2 - open);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(-r * 0.16, -r * 0.5, r * 0.32, r * 0.2);
  ctx.fillRect(-r * 0.5, -r * 0.16, r * 0.2, r * 0.32);
  if (acc === "hat") {
    ctx.fillStyle = "#C8923B";
    ctx.beginPath();
    ctx.arc(0, -r * 0.7, r * 0.5, Math.PI, 2 * Math.PI);
    ctx.fill();
    ctx.fillRect(-r * 0.62, -r * 0.78, r * 1.24, r * 0.12);
  }
  if (acc === "stethoscope") {
    ctx.strokeStyle = "#7AA6C2";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(-r * 0.3, -r * 0.05, r * 0.32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 0.3, r * 0.27);
    ctx.lineTo(-r * 0.55, r * 0.7);
    ctx.moveTo(0, r * 0.27);
    ctx.lineTo(r * 0.55, r * 0.7);
    ctx.stroke();
  }
  if (acc === "mirror") {
    ctx.fillStyle = "#F2E7C9";
    ctx.beginPath();
    ctx.arc(0, -r * 0.62, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#8A867C";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

function drawGhost(ctx, gh) {
  const { x, y, state, color } = gh;
  const r = CELL * 0.42;
  if (state === "eaten") {
    drawEyes(ctx, x, y, r, gh.dir, false);
    return;
  }
  const body = state === "vulnerable" ? "#2222FF" : color;
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(x, y - r * 0.05, r, Math.PI, 0);
  ctx.lineTo(x + r, y + r * 0.7);
  const teeth = 3;
  const tw = (2 * r) / teeth;
  for (let i = 0; i < teeth; i++) {
    ctx.lineTo(x + r - (i + 0.5) * tw, y + r);
    ctx.lineTo(x + r - (i + 1) * tw, y + r * 0.7);
  }
  ctx.closePath();
  ctx.fill();
  drawEyes(ctx, x, y, r, gh.dir, false);
}

function drawCherry(ctx, x, y) {
  ctx.fillStyle = "#FF2E2E";
  ctx.beginPath();
  ctx.arc(x - 3, y + 2, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + 3, y + 3, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#3BD23B";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x - 3, y + 2);
  ctx.quadraticCurveTo(x, y - 6, x + 3, y - 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + 3, y + 3);
  ctx.quadraticCurveTo(x + 1, y - 5, x + 3, y - 2);
  ctx.stroke();
}

function drawHud(ctx, g, now, theme) {
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, GAME_W, HUD_H);
  ctx.fillStyle = theme.pellet;
  ctx.font = "bold 11px ui-monospace, monospace";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText("SCORE " + g.score, 8, HUD_H / 2);
  for (let i = 0; i < g.lives; i++) {
    ctx.fillStyle = "#FFFF00";
    ctx.beginPath();
    ctx.arc(GAME_W - 12 - i * 14, HUD_H / 2, 5, 0.18, Math.PI * 2 - 0.18);
    ctx.lineTo(GAME_W - 12 - i * 14, HUD_H / 2);
    ctx.fill();
  }
  if (now < g.powerUntil) {
    const f = (g.powerUntil - now) / POWER_MS;
    ctx.fillStyle = "#3A3A3A";
    ctx.fillRect(GAME_W / 2 - 40, HUD_H / 2 - 3, 80, 6);
    ctx.fillStyle = "#7ADFE3";
    ctx.fillRect(GAME_W / 2 - 40, HUD_H / 2 - 3, 80 * f, 6);
  }
}

function overlay(ctx, title, sub) {
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(0, 0, GAME_W, GAME_H);
  ctx.textAlign = "center";
  ctx.fillStyle = "#FFFF00";
  ctx.font = "bold 20px ui-monospace, monospace";
  ctx.fillText(title, GAME_W / 2, GAME_H / 2 - 6);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 11px ui-monospace, monospace";
  ctx.fillText(sub, GAME_W / 2, GAME_H / 2 + 16);
  ctx.textAlign = "left";
}

function drawOverlays(ctx, g, now) {
  if (g.gameOver) overlay(ctx, "GAME OVER", "Press Space to play again");
  else if (g.paused) overlay(ctx, "PAUSED", "Press P to resume");
  else if (g.pendingRepop && now <= g.clearUntil) overlay(ctx, "MAZE CLEARED", "+100 XP bonus");
}

export function draw(ctx, g, now, arcade) {
  if (!arcade) return;
  const lvl = levelFromXp(arcade.state.xp);
  const theme = THEMES[arcade.state.maze] && lvl >= THEMES[arcade.state.maze].unlocked ? THEMES[arcade.state.maze] : THEMES.classic;
  const outfit = OUTFITS[arcade.state.outfit] && lvl >= OUTFITS[arcade.state.outfit].unlocked ? OUTFITS[arcade.state.outfit] : OUTFITS.classic;
  const acc = ACCESSORIES[arcade.state.accessory] && lvl >= ACCESSORIES[arcade.state.accessory].unlocked ? arcade.state.accessory : "none";

  ctx.fillStyle = theme.floor;
  ctx.fillRect(0, HUD_H, GAME_W, ROWS * CELL);
  ctx.save();
  ctx.translate(0, HUD_H);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (MAZE[r][c] === "#") {
        ctx.fillStyle = theme.wall;
        ctx.fillRect(c * CELL, r * CELL, CELL, CELL);
        ctx.fillStyle = theme.wallEdge;
        ctx.fillRect(c * CELL + 2, r * CELL + 2, CELL - 4, 3);
      }
    }
  }
  ctx.fillStyle = theme.pellet;
  for (const k of g.pellets) {
    const [c, r] = k.split(",").map(Number);
    ctx.beginPath();
    ctx.arc(c * CELL + CELL / 2, r * CELL + CELL / 2, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const k of g.powerPellets) {
    const [c, r] = k.split(",").map(Number);
    ctx.fillStyle = theme.power;
    ctx.beginPath();
    ctx.arc(c * CELL + CELL / 2, r * CELL + CELL / 2, 4 + Math.sin(now * 0.008) * 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  if (g.fruit && now < g.fruit.until) drawCherry(ctx, g.fruit.x, g.fruit.y);
  for (const gh of g.ghosts) drawGhost(ctx, gh);
  drawPlayer(ctx, g, outfit, acc);
  ctx.restore();
  drawHud(ctx, g, now, theme);
  drawOverlays(ctx, g, now);
}
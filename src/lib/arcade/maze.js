// Maze layout + cosmetic palettes for the Knowledge Maze arcade prototype.
// `#` wall, `.` knowledge pellet, `o` power-up pellet. Rows are normalised to a
// fixed width so a hand-typed layout can never go out of bounds.

export const CELL = 22;
export const COLS = 15;
export const ROWS = 15;

const RAW = [
  "###############",
  "#......#......#",
  "#.##.#.#.#.##.#",
  "#o....#.#....o#",
  "#.##.#####.##.#",
  "#....#...#....#",
  "####.#.#.#.####",
  "#.............#",
  "#..#.#####.#..#",
  "#....#...#....#",
  "#.##.#####.##.#",
  "#o....#.#....o#",
  "#.##.#.#.#.##.#",
  "#......#......#",
  "###############",
];

export const MAZE = RAW.map((r) => (r.length >= COLS ? r.slice(0, COLS) : r + "#".repeat(COLS - r.length)));

export const PLAYER_START = { col: 1, row: 1 };
export const GHOST_SPAWNS = [
  { col: 6, row: 7, type: "blinky", color: "#FF0000" },
  { col: 7, row: 7, type: "pinky", color: "#FFB8FF" },
  { col: 8, row: 7, type: "inky", color: "#00FFFF" },
  { col: 9, row: 7, type: "clyde", color: "#FFB852" },
];

export function isWall(col, row) {
  if (row < 0 || row >= ROWS || col < 0 || col >= COLS) return true;
  return MAZE[row][col] === "#";
}
export function isPath(col, row) {
  return !isWall(col, row);
}

// Maze themes, character outfits and accessories unlock at player levels.
export const THEMES = {
  classic: { name: "Classic Arcade", wall: "#1515FF", wallEdge: "#3A3AFF", floor: "#000000", pellet: "#FFB897", power: "#FFB897", unlocked: 1 },
  moonlit: { name: "Moonlit Ward", wall: "#1F6F7A", wallEdge: "#2E97A5", floor: "#0A1A1C", pellet: "#E8F4F2", power: "#7ADFE3", unlocked: 3 },
  sunset: { name: "Sunset Clinic", wall: "#C2533B", wallEdge: "#E2705A", floor: "#1A0E0A", pellet: "#FBE6D0", power: "#FFC85A", unlocked: 5 },
  midnight: { name: "Midnight Lab", wall: "#5B3F8E", wallEdge: "#7E5BC4", floor: "#0C0A1A", pellet: "#E8DEFB", power: "#B59CFF", unlocked: 8 },
};

export const OUTFITS = {
  classic: { name: "Classic Gold", color: "#FFD43B", unlocked: 1 },
  mint: { name: "Mint Scrubs", color: "#8FD9C5", unlocked: 2 },
  rose: { name: "Rose Care", color: "#F2A6B4", unlocked: 4 },
  lavender: { name: "Lavender Coat", color: "#C3B1F0", unlocked: 6 },
};

export const ACCESSORIES = {
  none: { name: "None", unlocked: 1 },
  hat: { name: "Explorer Pith Helmet", unlocked: 3 },
  stethoscope: { name: "Stethoscope", unlocked: 5 },
  mirror: { name: "Head Mirror", unlocked: 7 },
};
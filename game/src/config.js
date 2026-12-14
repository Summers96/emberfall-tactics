// Emberfall Tactics — shared constants, terrain table and class definitions.
// Everything in this module is plain data so the rules layer stays DOM-free
// and can be exercised from a headless test harness.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// Board geometry: a 14x10 grid of 56px tiles, leaving the right-hand
// column free for the initiative queue, unit card and combat log.
export const COLS = 14;
export const ROWS = 10;
export const TILE = 56;
export const BOARD_X = 18;
export const BOARD_Y = 74;
export const BOARD_W = COLS * TILE;
export const BOARD_H = ROWS * TILE;
export const SIDE_X = BOARD_X + BOARD_W + 16;
export const SIDE_W = VIEW_W - SIDE_X - 18;

// Terrain keyed by the single character used in the map strings.
//   cost   movement points to enter (Infinity = impassable)
//   def    flat damage reduction for a defender standing here
//   avoid  hit-chance penalty (percent) for attackers shooting into it
//   range  bonus maximum weapon range granted to ranged units here
export const TERRAIN = {
  '.': { name: 'Meadow', cost: 1, def: 0, avoid: 0, range: 0 },
  R: { name: 'Old Road', cost: 1, def: 0, avoid: 0, range: 0 },
  F: { name: 'Emberwood', cost: 2, def: 2, avoid: 20, range: 0 },
  H: { name: 'High Hill', cost: 2, def: 1, avoid: 10, range: 1 },
  S: { name: 'Shallows', cost: 2, def: 0, avoid: 5, range: 0 },
  '~': { name: 'River', cost: Infinity, def: 0, avoid: 0, range: 0 },
  '#': { name: 'Ruined Wall', cost: Infinity, def: 0, avoid: 0, range: 0 },
  T: { name: 'Watchtower Ruin', cost: 2, def: 3, avoid: 15, range: 1 },
  B: { name: 'Stone Bridge', cost: 1, def: 0, avoid: 0, range: 0 },
};

// Unit classes. `range` is [min, max] in Manhattan tiles; `heal` > 0 marks
// a support class whose action restores an ally instead of attacking.
export const CLASSES = {
  knight: {
    label: 'Knight', hp: 34, atk: 13, def: 7, spd: 5, move: 4,
    range: [1, 1], hit: 92, crit: 8, heal: 0, weapon: 'Oathblade',
    blurb: 'Armoured anchor of the line. Slow, but very hard to shift.',
  },
  spearman: {
    label: 'Spearman', hp: 28, atk: 12, def: 5, spd: 7, move: 5,
    range: [1, 1], hit: 94, crit: 10, heal: 0, weapon: 'Ash Spear',
    blurb: 'Reliable infantry with a keen eye for a finishing thrust.',
  },
  archer: {
    label: 'Archer', hp: 22, atk: 12, def: 3, spd: 9, move: 5,
    range: [2, 3], hit: 90, crit: 15, heal: 0, weapon: 'Yew Longbow',
    blurb: 'Strikes from afar; helpless if an enemy closes in.',
  },
  mage: {
    label: 'Pyromancer', hp: 21, atk: 15, def: 2, spd: 6, move: 4,
    range: [1, 2], hit: 88, crit: 12, heal: 0, weapon: 'Cinder Staff',
    blurb: 'Hurls living ember. Fragile, devastating, slightly smug.',
  },
  cleric: {
    label: 'Cleric', hp: 24, atk: 9, def: 4, spd: 8, move: 5,
    range: [1, 2], hit: 90, crit: 5, heal: 14, weapon: 'Dawn Mace',
    blurb: 'Mends wounds with dawn-light, or cracks skulls when needed.',
  },
  cavalry: {
    label: 'Cavalry', hp: 30, atk: 13, def: 5, spd: 11, move: 7,
    range: [1, 1], hit: 90, crit: 12, heal: 0, weapon: 'Lance of the Vale',
    blurb: 'First into the fray and furthest across the field.',
  },
};

// Faction presentation. The player's host wears teal and gold; the Ashen
// Covenant answers in ember red and iron.
export const FACTIONS = {
  player: {
    name: 'Emberfall Host', main: '#1f7a8c', dark: '#14505e',
    light: '#7fd1de', trim: '#f2c14e', cloth: '#2b9db3',
  },
  enemy: {
    name: 'Ashen Covenant', main: '#a83226', dark: '#6e1f16',
    light: '#e88a6d', trim: '#3a3a42', cloth: '#c04a32',
  },
};

export const key = (x, y) => `${x},${y}`;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

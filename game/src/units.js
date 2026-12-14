// Unit construction. A unit is a plain object; the renderer and the AI
// both read the same fields, and `px/py` hold the animated pixel position
// while `x/y` hold the logical tile.

import { CLASSES, BOARD_X, BOARD_Y, TILE } from './config.js';

let nextId = 1;

export function makeUnit(cls, name, faction, x, y, level = 0) {
  const base = CLASSES[cls];
  if (!base) throw new Error(`unknown class ${cls}`);
  // The host veterans grow between chapters; the Covenant's edge comes
  // from numbers and ground, with only a whisper of stat scaling.
  const bonus = faction === 'enemy' ? Math.floor(level / 2) : level;
  const maxHp = base.hp + bonus * 2;
  return {
    id: nextId++,
    cls,
    name,
    faction,
    x, y,
    px: BOARD_X + x * TILE + TILE / 2,
    py: BOARD_Y + y * TILE + TILE / 2,
    maxHp,
    hp: maxHp,
    atk: base.atk + bonus,
    def: base.def + Math.floor(bonus / 2),
    spd: base.spd,
    move: base.move,
    range: [...base.range],
    hit: base.hit,
    crit: base.crit,
    heal: base.heal,
    weapon: base.weapon,
    label: base.label,
    acted: false,     // has finished its activation this round
    moved: false,     // has spent its movement this activation
    alive: true,
    flash: 0,         // hit-flash timer for the renderer
    lunge: 0,         // attack-lunge timer
    lungeDir: { x: 1, y: 0 },
    bobSeed: (nextId * 7919) % 628 / 100,
  };
}

export function deployMap(map, chapter) {
  const units = [];
  for (const [cls, name, x, y] of map.player) {
    units.push(makeUnit(cls, name, 'player', x, y, chapter));
  }
  for (const [cls, name, x, y] of map.enemy) {
    units.push(makeUnit(cls, name, 'enemy', x, y, chapter));
  }
  return units;
}

export const living = (units, faction) =>
  units.filter((u) => u.alive && (!faction || u.faction === faction));

export function unitAt(units, x, y) {
  return units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

// Initiative order: fastest first; ties break toward the player, then by
// deployment order, so the queue is stable and readable.
export function initiativeOrder(units) {
  return living(units).slice().sort((a, b) =>
    b.spd - a.spd ||
    (a.faction === b.faction ? a.id - b.id : a.faction === 'player' ? -1 : 1));
}

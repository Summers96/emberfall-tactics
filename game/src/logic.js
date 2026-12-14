// Pure tactics rules: movement ranges, targeting, damage forecasts and
// strike resolution. No DOM, no canvas — the headless test imports this
// module directly, and the AI plans with the very same functions the
// player sees in the forecast panel.

import { COLS, ROWS, TERRAIN, key, inBounds, manhattan, clamp } from './config.js';
import { terrainAt } from './maps.js';
import { unitAt, living } from './units.js';

export const terrainInfo = (map, x, y) => TERRAIN[terrainAt(map, x, y)];

// Effective [min, max] weapon range, including the hill/tower bonus for
// units that can already shoot past arm's length.
export function effectiveRange(map, unit, from = unit) {
  const bonus = unit.range[1] > 1 ? terrainInfo(map, from.x, from.y).range : 0;
  return [unit.range[0], unit.range[1] + bonus];
}

export const inWeaponRange = (map, unit, target, from = unit) => {
  const [lo, hi] = effectiveRange(map, unit, from);
  const d = manhattan(from, target);
  return d >= lo && d <= hi;
};

// Dijkstra over terrain costs. Enemy-occupied tiles block passage entirely;
// allied tiles may be passed through but not stopped on. Returns a Map of
// "x,y" -> {x, y, cost, path:[{x,y}...]} for every tile the unit can end
// its move on (including its starting tile at cost 0).
export function reachableTiles(map, units, unit) {
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  best.set(key(unit.x, unit.y), start);
  const frontier = [start];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (cur.cost > best.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const step = terrainInfo(map, nx, ny).cost;
      if (!Number.isFinite(step)) continue;
      const occupant = unitAt(units, nx, ny);
      if (occupant && occupant.faction !== unit.faction) continue;
      const cost = cur.cost + step;
      if (cost > unit.move) continue;
      const prev = best.get(key(nx, ny));
      if (!prev || cost < prev.cost) {
        const node = { x: nx, y: ny, cost, path: [...cur.path, { x: nx, y: ny }] };
        best.set(key(nx, ny), node);
        frontier.push(node);
      }
    }
  }
  // Strip tiles occupied by allies (pass-through only), keep the start.
  for (const [k, node] of best) {
    const occupant = unitAt(units, node.x, node.y);
    if (occupant && occupant !== unit) best.delete(k);
  }
  return best;
}

// Tiles from which `unit`, standing at `from`, could strike something.
export function attackTiles(map, unit, from = unit) {
  const [lo, hi] = effectiveRange(map, unit, from);
  const tiles = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const d = Math.abs(x - from.x) + Math.abs(y - from.y);
      if (d >= lo && d <= hi) tiles.push({ x, y });
    }
  }
  return tiles;
}

// Enemies `unit` could attack if it stood at `from` (default: here).
export function attackTargets(map, units, unit, from = unit) {
  return living(units).filter((u) =>
    u.faction !== unit.faction && inWeaponRange(map, unit, u, from));
}

// Wounded allies a healer could mend from `from`.
export function healTargets(map, units, unit, from = unit) {
  if (!unit.heal) return [];
  return living(units, unit.faction).filter((u) =>
    u.hp < u.maxHp && manhattan(from, u) <= 2);
}

// The numbers shown in the forecast panel and used by the AI. Damage is
// attack minus defence minus terrain, with a floor of 1 so no strike is
// ever fully shrugged off; hit chance folds in terrain avoidance.
export function forecast(map, attacker, defender, from = attacker) {
  const ground = terrainInfo(map, defender.x, defender.y);
  const dmg = Math.max(1, attacker.atk - defender.def - ground.def);
  const hit = clamp(attacker.hit - ground.avoid, 5, 100);
  const crit = clamp(attacker.crit + (attacker.spd - defender.spd), 0, 60);
  const counter = defender.alive && inWeaponRange(map, defender, from, defender);
  let counterDmg = 0;
  let counterHit = 0;
  if (counter) {
    const atkGround = terrainInfo(map, from.x, from.y);
    counterDmg = Math.max(1, defender.atk - attacker.def - atkGround.def);
    counterHit = clamp(defender.hit - atkGround.avoid, 5, 100);
  }
  return {
    dmg, hit, crit, counter, counterDmg, counterHit,
    lethal: dmg >= defender.hp,
    expected: (dmg * hit) / 100 + (dmg * crit * hit) / 10000,
  };
}

// Resolve one strike against `defender`, mutating hp. Returns a report the
// caller turns into animation, log lines and floating numbers.
export function resolveStrike(map, rng, attacker, defender) {
  const f = forecast(map, attacker, defender);
  if (!rng.chance(f.hit)) {
    return { hit: false, crit: false, dmg: 0, killed: false, forecast: f };
  }
  const crit = rng.chance(f.crit);
  let dmg = f.dmg + rng.jitter(1);
  if (crit) dmg = Math.round(dmg * 1.8);
  dmg = Math.max(1, dmg);
  defender.hp = Math.max(0, defender.hp - dmg);
  const killed = defender.hp <= 0;
  if (killed) defender.alive = false;
  return { hit: true, crit, dmg, killed, forecast: f };
}

export function resolveHeal(rng, healer, target) {
  const amount = Math.min(target.maxHp - target.hp, healer.heal + rng.jitter(2));
  target.hp += amount;
  return amount;
}

// 'player' | 'enemy' | null once a side has been wiped out.
export function battleOutcome(units) {
  if (living(units, 'enemy').length === 0) return 'player';
  if (living(units, 'player').length === 0) return 'enemy';
  return null;
}

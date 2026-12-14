// Enemy planning. For the acting unit we score every reachable tile paired
// with every action available from it (attack, heal, or simply advance),
// using the same forecast maths shown to the player. The best plan wins;
// ties break toward defensive ground and then toward the nearest foe, so
// the Covenant feels deliberate rather than random.

import { manhattan } from './config.js';
import {
  reachableTiles, attackTargets, healTargets, forecast, terrainInfo,
} from './logic.js';
import { living } from './units.js';

// How dangerous a tile is: expected incoming damage from foes who could
// reach it next activation, approximated by range + movement.
function exposure(map, units, unit, tile) {
  let danger = 0;
  for (const foe of living(units)) {
    if (foe.faction === unit.faction) continue;
    const reach = foe.move + foe.range[1];
    if (manhattan(tile, foe) <= reach) {
      danger += Math.max(1, foe.atk - unit.def - terrainInfo(map, tile.x, tile.y).def) * 0.35;
    }
  }
  return danger;
}

function scoreAttack(map, units, unit, tile, target) {
  const f = forecast(map, unit, target, tile);
  let score = f.expected * 10;
  if (f.lethal) score += 90;                       // secure the kill
  if (target.heal) score += 18;                    // hunt the healer
  if (target.range[1] > 1) score += 10;            // and the artillery
  score += (1 - target.hp / target.maxHp) * 22;    // finish the wounded
  if (f.counter) score -= (f.counterDmg * f.counterHit) / 100 * 7;
  score -= exposure(map, units, unit, tile) * 2.2;
  score += terrainInfo(map, tile.x, tile.y).def * 4;
  score += terrainInfo(map, tile.x, tile.y).avoid * 0.15;
  return score;
}

// Returns { dest, path, kind: 'attack'|'heal'|'wait', target|null, score }.
export function planActivation(map, units, unit, rng) {
  const reach = reachableTiles(map, units, unit);
  const foes = living(units).filter((u) => u.faction !== unit.faction);
  let best = null;

  const consider = (plan) => {
    // A whisper of seeded noise keeps identical positions from always
    // producing identical turns, without ever overriding a clear win.
    plan.score += rng.next() * 1.5;
    if (!best || plan.score > best.score) best = plan;
  };

  for (const node of reach.values()) {
    const tile = { x: node.x, y: node.y };
    for (const target of attackTargets(map, units, unit, tile)) {
      consider({
        dest: tile, path: node.path, kind: 'attack', target,
        score: scoreAttack(map, units, unit, tile, target),
      });
    }
    for (const target of healTargets(map, units, unit, tile)) {
      const missing = target.maxHp - target.hp;
      consider({
        dest: tile, path: node.path, kind: 'heal', target,
        score: 40 + missing * 4 - exposure(map, units, unit, tile) * 2,
      });
    }
    // Advancing: value closing on the nearest foe, preferring cover and
    // not ending the move stranded far ahead of allies.
    const nearest = Math.min(...foes.map((f) => manhattan(tile, f)));
    const allies = living(units, unit.faction).filter((u) => u !== unit);
    const support = allies.length
      ? Math.min(...allies.map((a) => manhattan(tile, a))) : 0;
    consider({
      dest: tile, path: node.path, kind: 'wait', target: null,
      score: 30 - nearest * 4.5 - Math.max(0, support - 4) * 2
        + terrainInfo(map, tile.x, tile.y).def * 5
        + terrainInfo(map, tile.x, tile.y).avoid * 0.2
        - exposure(map, units, unit, tile) * 1.6,
    });
  }
  return best;
}

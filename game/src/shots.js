// Deterministic screenshot scenes, selected with ?shot=cover|move|combat|
// victory&seed=1. Each scene stages a rich mid-battle moment — units in
// contact, highlights lit, panels populated — so a still frame shows the
// game at its best. The parent process renders these; nothing here runs
// during normal play.

import { BOARD_X, BOARD_Y, TILE, key } from './config.js';
import { forecast } from './logic.js';

function place(state, faction, cls, x, y, hpFrac = 1) {
  const unit = state.units.find((u) => u.faction === faction && u.cls === cls && u.alive);
  if (!unit) return null;
  unit.x = x;
  unit.y = y;
  unit.px = BOARD_X + x * TILE + TILE / 2;
  unit.py = BOARD_Y + y * TILE + TILE / 2;
  unit.hp = Math.max(1, Math.round(unit.maxHp * hpFrac));
  return unit;
}

function kill(state, faction, cls, nth = 0) {
  const matches = state.units.filter((u) => u.faction === faction && u.cls === cls && u.alive);
  const unit = matches[nth];
  if (unit) { unit.hp = 0; unit.alive = false; }
  return unit;
}

function floater(state, unit, text, color, size = 24) {
  state.floaters.push({
    x: unit.px, y: unit.py - 46, text, color, size, life: 999, maxLife: 999,
  });
}

function sparks(state, unit, color, n = 16) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    state.particles.push({
      x: unit.px + Math.cos(a) * (10 + (i % 4) * 5),
      y: unit.py - 14 + Math.sin(a) * 12,
      vx: 0, vy: 0, r: 2 + (i % 3), color, life: 999, maxLife: 999,
    });
  }
}

// Stage the host and the Covenant in contact around the ruined keep.
function stageRuins(state) {
  place(state, 'player', 'knight', 5, 4, 0.82);
  place(state, 'player', 'cavalry', 4, 5, 1);
  place(state, 'player', 'spearman', 6, 5, 0.71);
  place(state, 'player', 'archer', 3, 3, 1);
  place(state, 'player', 'mage', 3, 6, 0.9);
  place(state, 'player', 'cleric', 3, 7, 1);
  place(state, 'enemy', 'knight', 8, 4, 0.64);
  place(state, 'enemy', 'spearman', 8, 3, 0.85);
  place(state, 'enemy', 'archer', 10, 2, 1);
  place(state, 'enemy', 'mage', 10, 5, 0.78);
  place(state, 'enemy', 'cavalry', 9, 6, 0.92);
  const secondSpear = state.units.filter((u) => u.faction === 'enemy' && u.cls === 'spearman')[1];
  if (secondSpear) {
    secondSpear.x = 7; secondSpear.y = 3;
    secondSpear.px = BOARD_X + 7 * TILE + TILE / 2;
    secondSpear.py = BOARD_Y + 3 * TILE + TILE / 2;
    secondSpear.hp = Math.round(secondSpear.maxHp * 0.55);
  }
  const secondArcher = state.units.filter((u) => u.faction === 'enemy' && u.cls === 'archer')[1];
  if (secondArcher) {
    secondArcher.x = 11; secondArcher.y = 7;
    secondArcher.px = BOARD_X + 11 * TILE + TILE / 2;
    secondArcher.py = BOARD_Y + 7 * TILE + TILE / 2;
  }
}

export function applyShot(state, kind, api) {
  state.shotMode = true;
  state.banner = null;

  if (kind === 'cover') {
    api.setupChapter(1);
    stageRuins(state);
    const cavalry = state.units.find((u) => u.faction === 'player' && u.cls === 'cavalry');
    const knight = state.units.find((u) => u.faction === 'enemy' && u.cls === 'knight');
    api.focusUnit(cavalry);
    api.beginPlayerMove(cavalry);
    floater(state, knight, '-9', '#ffd678', 26);
    sparks(state, knight, '#ffb347');
    state.log = [
      { text: 'Wren Halloway looses at Keep Warden — 9 damage!', color: '#a8e6c8' },
      { text: 'Cinder Acolyte scorches Tova Reed — 7 damage.', color: '#f0b8a0' },
      { text: 'Ser Alden to act. The keep is within reach.', color: '#f3e9d2' },
    ];
    state.overlay = 'title';
    return;
  }

  if (kind === 'move') {
    api.setupChapter(0);
    place(state, 'player', 'cavalry', 5, 4, 1);
    place(state, 'player', 'knight', 4, 5, 0.9);
    place(state, 'player', 'spearman', 4, 6, 1);
    place(state, 'player', 'archer', 3, 3, 1);
    place(state, 'player', 'mage', 3, 6, 0.85);
    place(state, 'player', 'cleric', 4, 7, 1);
    place(state, 'enemy', 'knight', 9, 5, 0.88);
    place(state, 'enemy', 'spearman', 10, 3, 1);
    const cavalry = state.units.find((u) => u.faction === 'player' && u.cls === 'cavalry');
    api.focusUnit(cavalry);
    api.beginPlayerMove(cavalry);
    const dest = state.reachable.get(key(8, 4)) || state.reachable.get(key(7, 4));
    if (dest) {
      state.pathPreview = dest.path;
      state.cursor = { x: dest.x, y: dest.y };
    }
    state.round = 2;
    state.log = [
      { text: 'Round 2 — the host presses toward the bridge.', color: '#f3e9d2' },
      { text: 'Sister Pyra singes Covenant Brute — 8 damage!', color: '#a8e6c8' },
      { text: 'Ser Alden to act: 7 movement, lance ready.', color: '#f3e9d2' },
    ];
    return;
  }

  if (kind === 'combat') {
    api.setupChapter(2);
    place(state, 'player', 'mage', 8, 4, 0.9);
    place(state, 'player', 'knight', 7, 5, 0.76);
    place(state, 'player', 'cavalry', 6, 3, 1);
    place(state, 'player', 'archer', 7, 3, 1);
    place(state, 'player', 'spearman', 7, 6, 0.68);
    place(state, 'player', 'cleric', 6, 6, 1);
    place(state, 'enemy', 'knight', 10, 4, 0.58);
    place(state, 'enemy', 'cavalry', 9, 3, 0.83);
    place(state, 'enemy', 'spearman', 9, 6, 0.9);
    place(state, 'enemy', 'archer', 11, 2, 1);
    place(state, 'enemy', 'mage', 11, 4, 0.8);
    place(state, 'enemy', 'cleric', 12, 4, 1);
    const mage = state.units.find((u) => u.faction === 'player' && u.cls === 'mage');
    const champion = state.units.find((u) => u.faction === 'enemy' && u.cls === 'knight');
    api.focusUnit(mage);
    api.beginPlayerMove(mage);
    mage.moved = true;
    api.enterAction(mage);
    state.forecast = { attacker: mage, defender: champion, f: forecast(state.map, mage, champion) };
    state.targetId = champion.id;
    state.cursor = { x: champion.x, y: champion.y };
    state.round = 4;
    floater(state, champion, 'CRIT -14!', '#ff9d6d', 27);
    sparks(state, champion, '#ff8c42', 20);
    state.log = [
      { text: 'Ser Alden lances Ash Rider — 10 damage!', color: '#a8e6c8' },
      { text: 'Gate Champion counters Bram Ironhold — 6 damage.', color: '#f0b8a0' },
      { text: 'Sister Pyra lines up a cinder bolt…', color: '#f3e9d2' },
    ];
    return;
  }

  if (kind === 'victory') {
    api.setupChapter(2);
    place(state, 'player', 'knight', 8, 4, 0.64);
    place(state, 'player', 'cavalry', 9, 3, 0.8);
    place(state, 'player', 'spearman', 8, 6, 0.72);
    place(state, 'player', 'archer', 7, 3, 1);
    place(state, 'player', 'mage', 7, 5, 0.85);
    place(state, 'player', 'cleric', 7, 6, 1);
    const champion = place(state, 'enemy', 'knight', 10, 4, 0.18);
    kill(state, 'enemy', 'cavalry');
    kill(state, 'enemy', 'archer', 0);
    kill(state, 'enemy', 'archer', 1);
    kill(state, 'enemy', 'mage');
    kill(state, 'enemy', 'cleric');
    kill(state, 'enemy', 'spearman', 0);
    kill(state, 'enemy', 'spearman', 1);
    if (champion) { champion.hp = 0; champion.alive = false; }
    const knight = state.units.find((u) => u.faction === 'player' && u.cls === 'knight');
    api.focusUnit(knight);
    state.active = knight;
    state.round = 6;
    state.overlay = 'victory';
    state.endText = 'The Ashen Gate stands open and the vale is free. ' +
      'The Emberfall Host has won the campaign — every banner still flying.';
    state.endButton = '⚔  Play the Campaign Again';
    floater(state, knight, 'VICTORY!', '#ffe9a8', 30);
    for (const u of state.units.filter((x) => x.alive && x.faction === 'player')) {
      sparks(state, u, '#ffd678', 10);
    }
    state.log = [
      { text: 'Bram Ironhold strikes down the Gate Champion!', color: '#a8e6c8' },
      { text: 'The Ashen Covenant breaks and flees the vale.', color: '#f3e9d2' },
      { text: 'Campaign complete in 6 rounds. ✦', color: '#ffe9a8' },
    ];
  }
}

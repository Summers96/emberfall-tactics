// Emberfall Tactics — game state machine, input and animation.
// Turn flow: an initiative queue (fastest first) drives single-unit
// activations. A player unit moves, then attacks / heals / waits; enemy
// units are planned by ai.js and animated through the same code paths.

import {
  VIEW_W, VIEW_H, TILE, BOARD_X, BOARD_Y, BOARD_W, BOARD_H,
  key, inBounds, clamp, manhattan,
} from './config.js';
import { MAPS } from './maps.js';
import { deployMap, initiativeOrder, living, unitAt } from './units.js';
import {
  reachableTiles, attackTargets, healTargets, forecast,
  resolveStrike, resolveHeal, battleOutcome,
} from './logic.js';
import { planActivation } from './ai.js';
import { makeRng } from './rng.js';
import { render } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';
import { applyShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = Number.parseInt(params.get('seed') || '1', 10) || 1;
const shot = params.get('shot');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const state = {
  seed,
  rng: makeRng(seed),
  chapter: 0,
  map: MAPS[0],
  units: [],
  round: 1,
  queue: [],          // units still to act this round, active first
  queueUnits: [],     // what the sidebar draws
  active: null,
  cardUnit: null,
  mode: 'idle',       // move | action | target | healTarget | busy
  busy: false,
  overlay: 'title',   // title | help | victory | defeat | null
  helpReturn: null,
  reachable: null,
  showMove: false,
  attackSet: null,
  healSet: null,
  showAttack: false,
  pathPreview: null,
  cursor: { x: 1, y: 4 },
  forecast: null,
  targetId: null,
  actionMenu: false,
  canAttack: false,
  canHeal: false,
  canUndo: false,
  hintLines: [],
  bottomHint: '',
  log: [],
  floaters: [],
  particles: [],
  projectiles: [],
  banner: null,
  bannerUntil: 0,
  buttons: [],
  time: 0,
  shake: 0,
  muted: false,
  endText: '',
  endButton: '',
  shotMode: false,
  moveOrigin: null,
};

const tileCenter = (x, y) => ({
  x: BOARD_X + x * TILE + TILE / 2,
  y: BOARD_Y + y * TILE + TILE / 2,
});
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function log(text, color) {
  state.log.push({ text, color });
  if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
}

function setHint(lines, bottom) {
  state.hintLines = lines;
  if (bottom) state.bottomHint = bottom;
}

function showBanner(title, sub, seconds = 2.4) {
  state.banner = { title, sub };
  state.bannerUntil = state.time + seconds;
}

// ------------------------------------------------------------- setup flow

function setupChapter(chapter) {
  state.chapter = chapter;
  state.map = MAPS[chapter];
  state.units = deployMap(state.map, chapter);
  state.round = 1;
  state.queue = initiativeOrder(state.units);
  state.queueUnits = state.queue;
  state.active = null;
  state.cardUnit = null;
  state.forecast = null;
  state.targetId = null;
  state.actionMenu = false;
  state.showMove = false;
  state.showAttack = false;
  state.pathPreview = null;
  state.floaters = [];
  state.particles = [];
  state.projectiles = [];
  state.log = [];
  setHint(
    [`${state.map.title}`, state.map.intro],
    'Click a blue tile to move · red target to strike · ? for help',
  );
}

function focusUnit(unit) {
  state.cardUnit = unit;
  state.cursor = { x: unit.x, y: unit.y };
  // Sidebar queue: active first, then the rest in initiative order.
  const rest = initiativeOrder(state.units).filter((u) => u !== unit);
  state.queueUnits = [unit, ...rest];
  state.queue = state.queueUnits;
}

function startCampaign() {
  state.rng = makeRng(seed);
  setupChapter(0);
  state.overlay = null;
  showBanner(state.map.title, state.map.intro, 3);
  log(`${state.map.title} — ${state.map.objective}.`, '#f3e9d2');
  sfx.confirm();
  advance();
}

function nextChapter() {
  if (state.chapter >= MAPS.length - 1) {
    startCampaign();
    return;
  }
  setupChapter(state.chapter + 1);
  state.overlay = null;
  showBanner(state.map.title, state.map.intro, 3);
  log(`${state.map.title} — ${state.map.objective}.`, '#f3e9d2');
  sfx.confirm();
  advance();
}

// ------------------------------------------------------------ activations

function beginPlayerMove(unit) {
  state.active = unit;
  state.cardUnit = unit;
  state.mode = 'move';
  state.busy = false;
  state.moveOrigin = { x: unit.x, y: unit.y };
  state.reachable = reachableTiles(state.map, state.units, unit);
  state.showMove = true;
  state.showAttack = false;
  state.actionMenu = false;
  state.forecast = null;
  state.targetId = null;
  state.pathPreview = null;
  state.cursor = { x: unit.x, y: unit.y };
  setHint(
    [`${unit.name} to act — move up to ${unit.move}.`,
      'Blue tiles are reachable. Click one (or stay put),',
      'then attack, heal or wait. Esc undoes a move.'],
    `${unit.name}: choose a destination · Enter confirms · E waits in place`,
  );
}

function enterAction(unit) {
  state.mode = 'action';
  state.showMove = false;
  state.pathPreview = null;
  const targets = attackTargets(state.map, state.units, unit);
  const heals = healTargets(state.map, state.units, unit);
  state.attackSet = new Set(targets.map((u) => key(u.x, u.y)));
  state.healSet = new Set(heals.map((u) => key(u.x, u.y)));
  state.showAttack = true;
  state.canAttack = targets.length > 0;
  state.canHeal = heals.length > 0;
  state.canUndo = Boolean(state.moveOrigin)
    && (state.moveOrigin.x !== unit.x || state.moveOrigin.y !== unit.y);
  state.actionMenu = true;
  setHint(
    [state.canAttack
      ? `Strike! ${targets.length} target${targets.length > 1 ? 's' : ''} in range.`
      : 'No enemy in weapon range.',
    state.canHeal ? 'A wounded ally can be healed (green).' : 'Hover a target for the forecast.',
    'Click a highlighted unit, or choose Wait.'],
    `${unit.name}: attack, heal or wait · Tab cycles targets · E waits`,
  );
}

async function animateMove(unit, path) {
  if (!path || path.length < 2) return;
  state.busy = true;
  for (let i = 1; i < path.length; i++) {
    const from = { x: unit.px, y: unit.py };
    const to = tileCenter(path[i].x, path[i].y);
    const steps = 9;
    for (let s = 1; s <= steps; s++) {
      unit.px = from.x + (to.x - from.x) * (s / steps);
      unit.py = from.y + (to.y - from.y) * (s / steps)
        - Math.sin((s / steps) * Math.PI) * 3;
      await sleep(16);
    }
    unit.x = path[i].x;
    unit.y = path[i].y;
    sfx.move();
  }
  const c = tileCenter(unit.x, unit.y);
  unit.px = c.x;
  unit.py = c.y;
  state.busy = false;
}

function spawnParticles(unit, color, n = 18, speed = 70) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.9);
    state.particles.push({
      x: unit.px, y: unit.py - 14,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40,
      r: 1.6 + Math.random() * 2.6, color,
      life: 0.55 + Math.random() * 0.4, maxLife: 0.9,
    });
  }
}

function addFloater(unit, text, color, size = 24) {
  state.floaters.push({
    x: unit.px, y: unit.py - 48, text, color, size, life: 1.15, maxLife: 1.15,
  });
}

async function strike(attacker, defender, isCounter = false) {
  const dist = manhattan(attacker, defender);
  attacker.lungeDir = {
    x: Math.sign(defender.x - attacker.x) || 0,
    y: Math.sign(defender.y - attacker.y) || 0,
  };
  if (dist > 1 || attacker.cls === 'archer' || attacker.cls === 'mage') {
    const kind = attacker.cls === 'mage' ? 'fire' : 'arrow';
    if (kind === 'fire') sfx.fire(); else sfx.bow();
    const p = {
      x0: attacker.px + 10, y0: attacker.py - 26,
      x1: defender.px, y1: defender.py - 16,
      arc: kind === 'fire' ? 26 : 44, kind, t: 0,
    };
    state.projectiles.push(p);
    while (p.t < 1) { p.t += 0.055; await sleep(16); }
    state.projectiles = state.projectiles.filter((q) => q !== p);
  } else {
    attacker.lunge = 1;
    sfx.sword();
    await sleep(190);
  }

  const result = resolveStrike(state.map, state.rng, attacker, defender);
  const verb = isCounter ? 'counters' : 'strikes';
  if (!result.hit) {
    addFloater(defender, 'MISS', '#cfd8e3', 20);
    sfx.miss();
    log(`${attacker.name} ${verb} ${defender.name} — missed!`,
      attacker.faction === 'player' ? '#f0b8a0' : '#a8e6c8');
    await sleep(320);
    return result;
  }
  defender.flash = 0.4;
  state.shake = result.crit ? 7 : 3.5;
  spawnParticles(defender, result.crit ? '#ffd678' : '#ff8c42', result.crit ? 30 : 18);
  addFloater(defender,
    result.crit ? `CRIT -${result.dmg}!` : `-${result.dmg}`,
    result.crit ? '#ffd678' : '#ffffff', result.crit ? 29 : 24);
  if (result.crit) sfx.crit(); else sfx.hurt();
  log(`${attacker.name} ${verb} ${defender.name} — ${result.dmg} damage${result.crit ? ' (critical!)' : ''}.`,
    attacker.faction === 'player' ? '#a8e6c8' : '#f0b8a0');
  await sleep(430);
  if (result.killed) {
    spawnParticles(defender, '#e8e3f5', 34, 90);
    addFloater(defender, 'FALLEN', '#e88a6d', 22);
    sfx.death();
    log(`${defender.name} has fallen!`, '#ffe9a8');
    state.queue = state.queue.filter((u) => u.alive);
    state.queueUnits = state.queue;
    await sleep(380);
  }
  return result;
}

async function performAttack(attacker, defender) {
  state.busy = true;
  state.mode = 'busy';
  state.actionMenu = false;
  state.showAttack = false;
  state.forecast = null;
  state.targetId = defender.id;
  await strike(attacker, defender);
  // Counterattack if the defender survived and can reach back.
  if (defender.alive && !battleOutcome(state.units)) {
    const f = forecast(state.map, attacker, defender);
    if (f.counter) {
      await sleep(240);
      await strike(defender, attacker, true);
      state.queue = state.queue.filter((u) => u.alive);
      state.queueUnits = state.queue;
    }
  }
  state.targetId = null;
  state.busy = false;
  endActivation(attacker);
}

async function performHeal(healer, target) {
  state.busy = true;
  state.mode = 'busy';
  state.actionMenu = false;
  state.showAttack = false;
  healer.lungeDir = { x: Math.sign(target.x - healer.x), y: 0 };
  healer.lunge = 1;
  sfx.heal();
  await sleep(260);
  const amount = resolveHeal(state.rng, healer, target);
  spawnParticles(target, '#8fe8b0', 24, 55);
  addFloater(target, `+${amount}`, '#8fe8b0', 25);
  log(`${healer.name} mends ${target.name} for ${amount} HP.`, '#a8e6c8');
  await sleep(430);
  state.busy = false;
  endActivation(healer);
}

function checkOutcome() {
  const outcome = battleOutcome(state.units);
  if (!outcome) return false;
  state.actionMenu = false;
  state.showMove = false;
  state.showAttack = false;
  state.forecast = null;
  if (outcome === 'player') {
    const final = state.chapter >= MAPS.length - 1;
    state.overlay = 'victory';
    state.endText = final
      ? 'The Ashen Gate stands open and the vale is free. The Emberfall ' +
        'Host has won the campaign — every banner still flying.'
      : `${state.map.title} is won. The host catches its breath, ` +
        'binds its wounds, and marches on.';
    state.endButton = final ? '⚔  Play the Campaign Again' : '⚔  March to the Next Battle';
    sfx.victory();
    log(final ? 'Campaign complete. The vale is free! ✦' : 'Victory! The field is ours.', '#ffe9a8');
  } else {
    state.overlay = 'defeat';
    state.endText = 'The Emberfall Host has fallen, but embers remember. ' +
      'Regroup, rethink the ground, and try the battle again.';
    state.endButton = '↩  Retry This Battle';
    sfx.defeat();
    log('The host has fallen…', '#e88a6d');
  }
  return true;
}

function endActivation(unit) {
  unit.acted = true;
  unit.moved = false;
  state.actionMenu = false;
  state.showMove = false;
  state.showAttack = false;
  state.forecast = null;
  state.pathPreview = null;
  if (checkOutcome()) return;
  advance();
}

// Pop the next living unit from the initiative queue, refilling it (and
// bumping the round) when everyone has acted.
function advance() {
  state.queue = state.queue.filter((u) => u.alive && !u.acted);
  if (state.queue.length === 0) {
    state.round++;
    for (const u of state.units) u.acted = false;
    state.queue = initiativeOrder(state.units);
    log(`— Round ${state.round} —`, '#f3e9d2');
    sfx.turn();
    showBanner(`Round ${state.round}`, state.map.objective, 1.5);
  }
  state.queueUnits = state.queue;
  const next = state.queue[0];
  if (!next) return;
  if (next.faction === 'player') {
    beginPlayerMove(next);
  } else {
    runEnemy(next);
  }
}

async function runEnemy(unit) {
  state.active = unit;
  state.cardUnit = unit;
  state.mode = 'busy';
  state.busy = true;
  state.cursor = { x: unit.x, y: unit.y };
  setHint([`${unit.name} is moving…`, 'The Covenant acts. Watch the queue.'],
    'Enemy phase — the Covenant is acting');
  await sleep(420);
  const plan = planActivation(state.map, state.units, unit, state.rng);
  if (plan && plan.path.length > 1) {
    state.pathPreview = plan.path;
    await sleep(260);
    state.pathPreview = null;
    await animateMove(unit, plan.path);
  }
  state.busy = false;
  if (!unit.alive || checkOutcome()) return;
  if (plan?.kind === 'attack' && plan.target.alive) {
    await performAttack(unit, plan.target);
  } else if (plan?.kind === 'heal' && plan.target.alive) {
    await performHeal(unit, plan.target);
  } else {
    log(`${unit.name} advances and holds position.`, '#c9b995');
    await sleep(300);
    endActivation(unit);
  }
}

// ------------------------------------------------------------------ input

function tileFromEvent(e) {
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) * (VIEW_W / rect.width);
  const y = (e.clientY - rect.top) * (VIEW_H / rect.height);
  return { x, y };
}

function boardTile(px, py) {
  const tx = Math.floor((px - BOARD_X) / TILE);
  const ty = Math.floor((py - BOARD_Y) / TILE);
  return inBounds(tx, ty) ? { x: tx, y: ty } : null;
}

function hoverTile(tile) {
  if (!tile) return;
  state.cursor = tile;
  const occupant = unitAt(state.units, tile.x, tile.y);
  if (occupant) state.cardUnit = occupant;
  else if (state.active) state.cardUnit = state.active;

  if (state.mode === 'move' && state.reachable) {
    const node = state.reachable.get(key(tile.x, tile.y));
    state.pathPreview = node && node.path.length > 1 ? node.path : null;
  }
  if ((state.mode === 'action' || state.mode === 'target') && state.active) {
    if (occupant && occupant.faction !== state.active.faction
      && state.attackSet?.has(key(tile.x, tile.y))) {
      state.forecast = {
        attacker: state.active, defender: occupant,
        f: forecast(state.map, state.active, occupant),
      };
      state.targetId = occupant.id;
    } else {
      state.forecast = null;
      state.targetId = null;
    }
  }
}

async function clickTile(tile) {
  if (state.busy || state.overlay || !state.active) return;
  const unit = state.active;
  if (unit.faction !== 'player') return;
  const occupant = unitAt(state.units, tile.x, tile.y);

  if (state.mode === 'move') {
    const node = state.reachable?.get(key(tile.x, tile.y));
    if (!node) {
      if (occupant) { state.cardUnit = occupant; sfx.select(); }
      return;
    }
    sfx.select();
    if (node.path.length > 1) {
      state.showMove = false;
      state.pathPreview = null;
      await animateMove(unit, node.path);
      unit.moved = true;
    }
    enterAction(unit);
    return;
  }

  if (state.mode === 'action' || state.mode === 'target') {
    if (occupant && occupant.faction !== unit.faction
      && state.attackSet?.has(key(tile.x, tile.y))) {
      await performAttack(unit, occupant);
      return;
    }
    if (occupant && occupant.faction === unit.faction
      && state.healSet?.has(key(tile.x, tile.y))) {
      await performHeal(unit, occupant);
      return;
    }
    if (occupant) state.cardUnit = occupant;
    return;
  }

  if (state.mode === 'healTarget') {
    if (occupant && state.healSet?.has(key(tile.x, tile.y))) {
      await performHeal(unit, occupant);
    }
  }
}

function undoMove() {
  const unit = state.active;
  if (!unit || !state.moveOrigin) return;
  unit.x = state.moveOrigin.x;
  unit.y = state.moveOrigin.y;
  const c = tileCenter(unit.x, unit.y);
  unit.px = c.x;
  unit.py = c.y;
  unit.moved = false;
  sfx.cancel();
  beginPlayerMove(unit);
}

function handleButton(id) {
  if (id === 'help') {
    state.helpReturn = state.overlay;
    state.overlay = 'help';
    sfx.select();
  } else if (id === 'help-close') {
    state.overlay = state.helpReturn;
    sfx.cancel();
  } else if (id === 'mute') {
    state.muted = !state.muted;
    setMuted(state.muted);
    if (!state.muted) sfx.select();
  } else if (id === 'start') {
    startCampaign();
  } else if (id === 'end-next') {
    if (state.overlay === 'defeat') {
      setupChapter(state.chapter);
      state.overlay = null;
      showBanner(state.map.title, state.map.intro, 2.6);
      log(`${state.map.title} — once more, with feeling.`, '#f3e9d2');
      advance();
    } else {
      nextChapter();
    }
  } else if (state.busy || state.overlay || !state.active) {
    return;
  } else if (id === 'attack') {
    state.mode = 'target';
    sfx.select();
    setHint(['Choose a target in red.', 'Hover to preview the forecast, click to strike.'],
      'Attack: click a highlighted enemy · Esc to step back');
  } else if (id === 'heal') {
    state.mode = 'healTarget';
    sfx.select();
    setHint(['Choose a wounded ally in green.', 'Dawn-light mends what steel has torn.'],
      'Heal: click a highlighted ally · Esc to step back');
  } else if (id === 'wait') {
    log(`${state.active.name} waits, watching the field.`, '#c9b995');
    sfx.confirm();
    endActivation(state.active);
  } else if (id === 'undo') {
    undoMove();
  }
}

canvas.addEventListener('pointermove', (e) => {
  const p = tileFromEvent(e);
  hoverTile(boardTile(p.x, p.y));
});

canvas.addEventListener('pointerdown', (e) => {
  const p = tileFromEvent(e);
  const button = state.buttons.find((b) =>
    p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  if (button) { handleButton(button.id); return; }
  const tile = boardTile(p.x, p.y);
  if (tile) { hoverTile(tile); clickTile(tile); }
});

function cycleTargets() {
  if (!state.active) return;
  let options = [];
  if (state.mode === 'action' || state.mode === 'target') {
    options = attackTargets(state.map, state.units, state.active);
  } else if (state.mode === 'healTarget') {
    options = healTargets(state.map, state.units, state.active);
  } else {
    options = living(state.units).filter((u) => u !== state.active);
  }
  if (!options.length) return;
  const idx = options.findIndex((u) => u.x === state.cursor.x && u.y === state.cursor.y);
  const next = options[(idx + 1) % options.length];
  hoverTile({ x: next.x, y: next.y });
  sfx.select();
}

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();

  if (k === '?' || (k === '/' && e.shiftKey)) {
    handleButton(state.overlay === 'help' ? 'help-close' : 'help');
    return;
  }
  if (k === 'm') { handleButton('mute'); return; }
  if (state.overlay === 'help') {
    if (k === 'escape' || k === 'enter') handleButton('help-close');
    return;
  }
  if (state.overlay === 'title') {
    if (k === 'enter' || k === ' ') startCampaign();
    return;
  }
  if (state.overlay === 'victory' || state.overlay === 'defeat') {
    if (k === 'enter' || k === ' ') handleButton('end-next');
    return;
  }
  if (state.busy) return;

  const moves = {
    arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
  };
  if (moves[k]) {
    const [dx, dy] = moves[k];
    hoverTile({
      x: clamp(state.cursor.x + dx, 0, 13),
      y: clamp(state.cursor.y + dy, 0, 9),
    });
    sfx.select();
  } else if (k === 'enter' || k === ' ') {
    clickTile({ ...state.cursor });
  } else if (k === 'escape') {
    if (state.mode === 'target' || state.mode === 'healTarget') {
      enterAction(state.active);
      sfx.cancel();
    } else if (state.mode === 'action' && state.canUndo) {
      undoMove();
    }
  } else if (k === 'tab') {
    e.preventDefault();
    cycleTargets();
  } else if (k === 'e') {
    if (state.active?.faction === 'player'
      && ['move', 'action', 'target', 'healTarget'].includes(state.mode)) {
      log(`${state.active.name} waits, watching the field.`, '#c9b995');
      sfx.confirm();
      endActivation(state.active);
    }
  }
});

// --------------------------------------------------------------- main loop

function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = VIEW_W * dpr;
  canvas.height = VIEW_H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  state.time += dt;
  if (state.banner && state.time > state.bannerUntil) state.banner = null;
  state.shake = Math.max(0, state.shake - dt * 26);
  for (const u of state.units) {
    u.flash = Math.max(0, u.flash - dt);
    u.lunge = Math.max(0, u.lunge - dt * 3.2);
  }
  for (const fl of state.floaters) {
    if (fl.life < 900) { fl.life -= dt; fl.y -= dt * 34; }
  }
  state.floaters = state.floaters.filter((fl) => fl.life > 0);
  for (const p of state.particles) {
    if (p.life < 900) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 130 * dt;
    }
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  render(ctx, state);
  requestAnimationFrame(frame);
}

// Boot: title over a staged first battle, or a screenshot scene.
setupChapter(0);
state.overlay = 'title';
const first = initiativeOrder(state.units)[0];
if (first) { state.active = first; state.cardUnit = first; }
log('The Ashen Covenant holds the ford. The host is ready.', '#f3e9d2');
if (shot && ['cover', 'move', 'combat', 'victory'].includes(shot)) {
  applyShot(state, shot, { setupChapter, focusUnit, beginPlayerMove, enterAction });
  if (shot !== 'cover' && shot !== 'victory') state.overlay = null;
}
requestAnimationFrame(frame);

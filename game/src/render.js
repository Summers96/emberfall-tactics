// Canvas renderer: a painted battlefield, procedurally drawn unit sprites
// (a distinct silhouette per class), and the full tactics HUD — top bar,
// initiative queue, unit card, damage forecast, action menu and combat log.
// No images, no fonts, no network: every pixel is drawn here.

import {
  VIEW_W, VIEW_H, COLS, ROWS, TILE, BOARD_X, BOARD_Y, BOARD_W, BOARD_H,
  SIDE_X, SIDE_W, TERRAIN, FACTIONS, key, clamp,
} from './config.js';
import { terrainAt } from './maps.js';
import { tileHash } from './rng.js';
import { living } from './units.js';

const INK = '#f3e9d2';
const INK_DIM = '#c9b995';
const PANEL = 'rgba(24,20,28,0.92)';
const PANEL_EDGE = '#8a6d3b';
const GOLD = '#f2c14e';

const tileCX = (x) => BOARD_X + x * TILE + TILE / 2;
const tileCY = (y) => BOARD_Y + y * TILE + TILE / 2;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function panel(ctx, x, y, w, h, title = null) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  rr(ctx, x, y, w, h, 10);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.restore();
  rr(ctx, x, y, w, h, 10);
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  rr(ctx, x + 3, y + 3, w - 6, h - 6, 8);
  ctx.strokeStyle = 'rgba(242,193,78,0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
  if (title) {
    ctx.fillStyle = GOLD;
    ctx.font = '700 12px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(title.toUpperCase(), x + 14, y + 16);
    ctx.fillStyle = 'rgba(242,193,78,0.35)';
    ctx.fillRect(x + 14, y + 26, w - 28, 1);
  }
}

function text(ctx, str, x, y, font, color = INK, align = 'left') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function wrap(ctx, str, x, y, maxW, lineH, font, color = INK_DIM, maxLines = 3) {
  ctx.font = font;
  const words = str.split(' ');
  let line = '';
  let lines = 0;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxW && line) {
      text(ctx, line, x, y + lines * lineH, font, color);
      lines++;
      if (lines >= maxLines) return lines;
      line = word;
    } else line = trial;
  }
  if (line && lines < maxLines) text(ctx, line, x, y + lines * lineH, font, color);
  return lines + 1;
}

// ---------------------------------------------------------------- terrain

function paintMeadow(ctx, x, y, px, py, warm) {
  const h = tileHash(x, y);
  const base = warm
    ? ['#7d9b4a', '#86a352', '#749344'][Math.floor(h * 3)]
    : ['#5f8f4e', '#679a54', '#578547'][Math.floor(h * 3)];
  const g = ctx.createLinearGradient(px, py, px + TILE, py + TILE);
  g.addColorStop(0, base);
  g.addColorStop(1, warm ? '#6d8a3e' : '#4e7a40');
  ctx.fillStyle = g;
  ctx.fillRect(px, py, TILE, TILE);
  // Grass tufts and the odd wildflower, placed by tile hash.
  for (let i = 0; i < 7; i++) {
    const gx = px + 5 + tileHash(x, y, i + 1) * (TILE - 10);
    const gy = py + 8 + tileHash(x, y, i + 21) * (TILE - 12);
    ctx.strokeStyle = i % 2 ? 'rgba(46,84,34,0.7)' : 'rgba(140,180,90,0.8)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.quadraticCurveTo(gx - 2, gy - 5, gx - 3.5, gy - 8);
    ctx.moveTo(gx, gy);
    ctx.quadraticCurveTo(gx + 1, gy - 6, gx + 3, gy - 9);
    ctx.stroke();
  }
  if (h > 0.72) {
    const fx = px + 10 + h * 34;
    const fy = py + 12 + tileHash(x, y, 99) * 30;
    ctx.fillStyle = h > 0.88 ? '#f2c14e' : '#e8e3f5';
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(fx + Math.cos(a) * 2.6, fy + Math.sin(a) * 2.6, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#c96a2c';
    ctx.beginPath(); ctx.arc(fx, fy, 1.6, 0, Math.PI * 2); ctx.fill();
  }
}

function paintTree(ctx, cx, cy, s, tone) {
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(cx + 3, cy + 12 * s, 13 * s, 5 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5a3d24';
  ctx.fillRect(cx - 2.2 * s, cy + 2 * s, 4.4 * s, 11 * s);
  const greens = tone > 0.5
    ? ['#2e5d33', '#39703d', '#47854a'] : ['#27512e', '#326239', '#3f7a45'];
  // Layered conifer-ish canopy with ember-lit tips.
  for (let layer = 0; layer < 3; layer++) {
    const w = (17 - layer * 4.5) * s;
    const top = cy - (22 - layer * 8) * s;
    const bot = cy + (6 - layer * 7) * s;
    ctx.fillStyle = greens[layer];
    ctx.beginPath();
    ctx.moveTo(cx, top);
    ctx.quadraticCurveTo(cx + w * 0.75, (top + bot) / 2, cx + w, bot);
    ctx.quadraticCurveTo(cx, bot + 4 * s, cx - w, bot);
    ctx.quadraticCurveTo(cx - w * 0.75, (top + bot) / 2, cx, top);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,170,80,0.5)';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(cx + (tileHash(cx, i) - 0.5) * 16 * s, cy - 8 * s + i * 6 * s, 1.4 * s, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintTerrain(ctx, state, x, y, time) {
  const px = BOARD_X + x * TILE;
  const py = BOARD_Y + y * TILE;
  const ch = terrainAt(state.map, x, y);
  const warm = state.chapter === 2;
  paintMeadow(ctx, x, y, px, py, warm);

  if (ch === 'R' || ch === 'B') {
    ctx.fillStyle = ch === 'B' ? '#8d8578' : '#b39b6d';
    ctx.fillRect(px, py + 8, TILE, TILE - 16);
    ctx.fillStyle = ch === 'B' ? '#7a7264' : '#a28a5e';
    for (let i = 0; i < 6; i++) {
      const sx = px + 4 + tileHash(x, y, i + 40) * (TILE - 14);
      const sy = py + 12 + tileHash(x, y, i + 60) * (TILE - 24);
      rr(ctx, sx, sy, 9, 6, 3); ctx.fill();
    }
    if (ch === 'B') {
      ctx.fillStyle = '#6b6355';
      ctx.fillRect(px, py + 4, TILE, 5);
      ctx.fillRect(px, py + TILE - 9, TILE, 5);
      ctx.fillStyle = '#9a917f';
      for (let i = 0; i < 4; i++) ctx.fillRect(px + 4 + i * 14, py + 2, 5, 9);
      for (let i = 0; i < 4; i++) ctx.fillRect(px + 4 + i * 14, py + TILE - 11, 5, 9);
    }
  }

  if (ch === '~' || ch === 'S') {
    const deep = ch === '~';
    const g = ctx.createLinearGradient(px, py, px, py + TILE);
    g.addColorStop(0, deep ? '#2a6d8f' : '#5d9db8');
    g.addColorStop(1, deep ? '#1d4f6e' : '#4787a3');
    ctx.fillStyle = g;
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(210,240,255,0.55)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      const wy = py + 12 + i * 16 + Math.sin(time * 1.6 + x * 1.3 + i * 2.1) * 2.5;
      ctx.beginPath();
      for (let s = 0; s <= 4; s++) {
        const wx = px + 4 + s * 12;
        const yy = wy + Math.sin(time * 2.2 + s * 1.4 + y) * 1.8;
        if (s === 0) ctx.moveTo(wx, yy); else ctx.lineTo(wx, yy);
      }
      ctx.stroke();
    }
    if (!deep) { // stepping stones in the shallows
      ctx.fillStyle = 'rgba(150,145,130,0.9)';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(px + 12 + i * 16, py + 18 + tileHash(x, y, i) * 20, 7, 4.5, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  if (ch === 'H') {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(px + TILE / 2 + 3, py + TILE - 8, 24, 7, 0, 0, Math.PI * 2); ctx.fill();
    const g = ctx.createLinearGradient(px, py + 6, px, py + TILE);
    g.addColorStop(0, '#a8a06b');
    g.addColorStop(0.55, '#8a9455');
    g.addColorStop(1, '#6d7f42');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(px + 3, py + TILE - 4);
    ctx.quadraticCurveTo(px + 12, py + 16, px + TILE / 2, py + 8);
    ctx.quadraticCurveTo(px + TILE - 12, py + 16, px + TILE - 3, py + TILE - 4);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,80,50,0.55)';
    ctx.lineWidth = 1.4;
    for (const t of [0.35, 0.6]) {
      ctx.beginPath();
      ctx.moveTo(px + 8 + t * 8, py + TILE - 6 - t * 26);
      ctx.quadraticCurveTo(px + TILE / 2, py + TILE - 14 - t * 26, px + TILE - 8 - t * 8, py + TILE - 6 - t * 26);
      ctx.stroke();
    }
    ctx.fillStyle = '#8d8578';
    ctx.beginPath(); ctx.ellipse(px + TILE / 2 - 8, py + 16, 6, 4, -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#a39a86';
    ctx.beginPath(); ctx.ellipse(px + TILE / 2 + 9, py + 20, 4.5, 3, 0.4, 0, Math.PI * 2); ctx.fill();
  }

  if (ch === 'F') {
    paintTree(ctx, px + 17, py + 30, 0.95, tileHash(x, y, 7));
    paintTree(ctx, px + 39, py + 36, 1.1, tileHash(x, y, 8));
    paintTree(ctx, px + 28, py + 20, 0.75, tileHash(x, y, 9));
  }

  if (ch === '#' || ch === 'T') {
    const tall = ch === 'T';
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(px + TILE / 2 + 3, py + TILE - 6, 24, 6, 0, 0, Math.PI * 2); ctx.fill();
    const top = py + (tall ? 2 : 14);
    const g = ctx.createLinearGradient(px, top, px, py + TILE);
    g.addColorStop(0, '#9a917f');
    g.addColorStop(1, '#6f675a');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(px + 5, py + TILE - 3);
    ctx.lineTo(px + 5, top + 10);
    ctx.lineTo(px + 16, top + 2);
    ctx.lineTo(px + 27, top + 9);
    ctx.lineTo(px + 38, top);
    ctx.lineTo(px + TILE - 5, top + 8);
    ctx.lineTo(px + TILE - 5, py + TILE - 3);
    ctx.closePath(); ctx.fill();
    // Stone courses and cracks.
    ctx.strokeStyle = 'rgba(52,46,38,0.6)';
    ctx.lineWidth = 1.2;
    for (let rI = 1; rI <= 3; rI++) {
      const ly = top + 10 + rI * ((TILE - 14) / 3.4);
      if (ly > py + TILE - 5) break;
      ctx.beginPath(); ctx.moveTo(px + 6, ly); ctx.lineTo(px + TILE - 6, ly); ctx.stroke();
      for (let cI = 0; cI < 3; cI++) {
        const lx = px + 14 + cI * 15 + (rI % 2) * 7;
        ctx.beginPath(); ctx.moveTo(lx, ly - 11); ctx.lineTo(lx, ly); ctx.stroke();
      }
    }
    ctx.strokeStyle = 'rgba(70,110,60,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px + 9, py + TILE - 4);
    ctx.quadraticCurveTo(px + 13, py + TILE - 20, px + 8, top + 16);
    ctx.stroke();
    if (tall) { // tattered banner on the tower ruin
      ctx.fillStyle = '#4a4238';
      ctx.fillRect(px + TILE / 2 - 1, py - 2, 2.5, 16);
      ctx.fillStyle = '#a83226';
      ctx.beginPath();
      ctx.moveTo(px + TILE / 2 + 1, py - 1);
      ctx.quadraticCurveTo(px + TILE / 2 + 13, py + 2 + Math.sin(time * 3 + x) * 1.5, px + TILE / 2 + 15, py + 6);
      ctx.lineTo(px + TILE / 2 + 1, py + 9);
      ctx.closePath(); ctx.fill();
    }
  }

  // Soft checker so the grid reads at a glance without hard lines.
  if ((x + y) % 2 === 0) {
    ctx.fillStyle = 'rgba(255,246,220,0.05)';
    ctx.fillRect(px, py, TILE, TILE);
  }
  ctx.strokeStyle = 'rgba(30,34,22,0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

// ---------------------------------------------------------------- sprites

// Procedural unit sprite centred on (cx, cy) with feet near cy + 20*s.
// Each class has its own silhouette and weapon; faction colours carry the
// allegiance. `ghost` renders the faded look of a unit that has acted.
export function drawSprite(ctx, unit, cx, cy, s = 1, time = 0, ghost = false) {
  const f = FACTIONS[unit.faction];
  const bob = Math.sin(time * 2.4 + unit.bobSeed) * 1.1 * s;
  const lunge = unit.lunge > 0 ? Math.sin((1 - unit.lunge) * Math.PI) * 9 * s : 0;
  const ox = cx + unit.lungeDir.x * lunge;
  const oy = cy + bob + unit.lungeDir.y * lunge * 0.6;
  ctx.save();
  if (ghost) ctx.globalAlpha = 0.55;

  // Ground shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(cx + 2 * s, cy + 21 * s, 15 * s, 5 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  const skin = unit.faction === 'player' ? '#e8b88a' : '#d9a37e';
  const steel = unit.faction === 'player' ? '#c7d2dc' : '#8b8f9a';
  const steelDark = unit.faction === 'player' ? '#8fa3b3' : '#5d6069';

  if (unit.cls === 'cavalry') {
    // Horse body, neck and head.
    ctx.fillStyle = unit.faction === 'player' ? '#7a5230' : '#4c3a34';
    ctx.beginPath(); ctx.ellipse(ox, oy + 10 * s, 17 * s, 8.5 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(ox + 10 * s, oy + 8 * s);
    ctx.quadraticCurveTo(ox + 17 * s, oy - 4 * s, ox + 21 * s, oy - 6 * s);
    ctx.lineTo(ox + 24 * s, oy - 1 * s);
    ctx.quadraticCurveTo(ox + 18 * s, oy + 3 * s, ox + 15 * s, oy + 11 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = unit.faction === 'player' ? '#54381f' : '#33261f';
    for (const lx of [-12, -6, 8, 13]) ctx.fillRect(ox + lx * s, oy + 14 * s, 3.4 * s, 9 * s);
    ctx.beginPath(); // tail
    ctx.moveTo(ox - 16 * s, oy + 5 * s);
    ctx.quadraticCurveTo(ox - 21 * s, oy + 13 * s, ox - 18 * s, oy + 20 * s);
    ctx.lineTo(ox - 13 * s, oy + 12 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = f.main; // caparison
    ctx.beginPath(); ctx.ellipse(ox - 1 * s, oy + 10 * s, 10 * s, 7.5 * s, 0, 0, Math.PI); ctx.fill();
    ctx.fillStyle = f.trim;
    ctx.fillRect(ox - 11 * s, oy + 15.5 * s, 20 * s, 2 * s);
  }

  const hipY = oy + (unit.cls === 'cavalry' ? 2 : 10) * s;
  // Cloak behind the body.
  ctx.fillStyle = f.dark;
  ctx.beginPath();
  ctx.moveTo(ox - 7 * s, hipY - 14 * s);
  ctx.quadraticCurveTo(ox - 12 * s, hipY + 4 * s, ox - 9 * s, hipY + 13 * s);
  ctx.lineTo(ox + 2 * s, hipY + 13 * s);
  ctx.quadraticCurveTo(ox - 2 * s, hipY, ox + 3 * s, hipY - 14 * s);
  ctx.closePath(); ctx.fill();

  // Legs (hidden in the saddle for cavalry).
  if (unit.cls !== 'cavalry') {
    ctx.fillStyle = unit.cls === 'mage' || unit.cls === 'cleric' ? f.dark : '#4a4038';
    ctx.fillRect(ox - 6 * s, hipY, 4.6 * s, 11 * s);
    ctx.fillRect(ox + 1.6 * s, hipY, 4.6 * s, 11 * s);
    ctx.fillStyle = '#33291f';
    ctx.fillRect(ox - 6.6 * s, hipY + 10 * s, 6 * s, 2.6 * s);
    ctx.fillRect(ox + 1 * s, hipY + 10 * s, 6 * s, 2.6 * s);
  }

  // Torso: robe for casters, cuirass for fighters.
  const caster = unit.cls === 'mage' || unit.cls === 'cleric';
  const torso = ctx.createLinearGradient(ox - 8 * s, 0, ox + 8 * s, 0);
  if (caster) { torso.addColorStop(0, f.dark); torso.addColorStop(0.5, f.cloth); torso.addColorStop(1, f.dark); }
  else { torso.addColorStop(0, steelDark); torso.addColorStop(0.5, steel); torso.addColorStop(1, steelDark); }
  ctx.fillStyle = torso;
  ctx.beginPath();
  ctx.moveTo(ox - 7.5 * s, hipY + 2 * s);
  ctx.quadraticCurveTo(ox - 8.5 * s, hipY - 12 * s, ox - 5 * s, hipY - 16 * s);
  ctx.lineTo(ox + 5 * s, hipY - 16 * s);
  ctx.quadraticCurveTo(ox + 8.5 * s, hipY - 12 * s, ox + 7.5 * s, hipY + 2 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = f.main; // tabard / sash
  ctx.fillRect(ox - 3 * s, hipY - 15 * s, 6 * s, 16 * s);
  ctx.fillStyle = f.trim;
  ctx.fillRect(ox - 3 * s, hipY - 3 * s, 6 * s, 2 * s);
  if (unit.cls === 'cleric') { // dawn sigil
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(ox - 0.9 * s, hipY - 13 * s, 1.8 * s, 7 * s);
    ctx.fillRect(ox - 2.8 * s, hipY - 11 * s, 5.6 * s, 1.8 * s);
  }

  // Pauldrons.
  ctx.fillStyle = caster ? f.main : steel;
  ctx.beginPath(); ctx.arc(ox - 7.5 * s, hipY - 14 * s, 4.2 * s, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ox + 7.5 * s, hipY - 14 * s, 4.2 * s, 0, Math.PI * 2); ctx.fill();

  // Head and headgear.
  const headY = hipY - 22 * s;
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(ox, headY, 5.6 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(40,26,18,0.85)';
  ctx.beginPath(); ctx.arc(ox - 1.9 * s, headY + 0.4 * s, 0.75 * s, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ox + 1.9 * s, headY + 0.4 * s, 0.75 * s, 0, Math.PI * 2); ctx.fill();
  if (unit.cls === 'knight' || unit.cls === 'cavalry') {
    ctx.fillStyle = steel;
    ctx.beginPath(); ctx.arc(ox, headY - 1.5 * s, 6.2 * s, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(ox - 6.2 * s, headY - 2 * s, 12.4 * s, 2.2 * s);
    ctx.fillStyle = f.main; // plume
    ctx.beginPath();
    ctx.moveTo(ox, headY - 7.5 * s);
    ctx.quadraticCurveTo(ox - 9 * s, headY - 9 * s, ox - 11 * s, headY - 3 * s);
    ctx.quadraticCurveTo(ox - 5 * s, headY - 5 * s, ox, headY - 4.5 * s);
    ctx.closePath(); ctx.fill();
  } else if (unit.cls === 'mage') {
    ctx.fillStyle = f.dark; // tall pointed hat
    ctx.beginPath();
    ctx.moveTo(ox - 7 * s, headY - 3 * s);
    ctx.quadraticCurveTo(ox + 1 * s, headY - 20 * s, ox + 7 * s, headY - 17 * s);
    ctx.quadraticCurveTo(ox + 4 * s, headY - 10 * s, ox + 7 * s, headY - 3 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = f.trim;
    ctx.fillRect(ox - 7 * s, headY - 4.4 * s, 14 * s, 2 * s);
    ctx.fillStyle = '#e8e3f5'; // beard
    ctx.beginPath();
    ctx.moveTo(ox - 3.4 * s, headY + 2 * s);
    ctx.quadraticCurveTo(ox, headY + 12 * s, ox + 3.4 * s, headY + 2 * s);
    ctx.closePath(); ctx.fill();
  } else if (unit.cls === 'cleric') {
    ctx.fillStyle = '#e9e2d0'; // hood
    ctx.beginPath(); ctx.arc(ox, headY - 1 * s, 7 * s, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.fillRect(ox - 7 * s, headY - 2 * s, 2.6 * s, 8 * s);
    ctx.fillRect(ox + 4.4 * s, headY - 2 * s, 2.6 * s, 8 * s);
    ctx.strokeStyle = GOLD; ctx.lineWidth = 1.4 * s;
    ctx.beginPath(); ctx.arc(ox, headY - 1 * s, 7 * s, Math.PI, Math.PI * 2); ctx.stroke();
  } else if (unit.cls === 'archer') {
    ctx.fillStyle = unit.faction === 'player' ? '#3d5a34' : '#4c3226'; // hood
    ctx.beginPath(); ctx.arc(ox, headY - 1 * s, 6.8 * s, Math.PI * 0.9, Math.PI * 2.1); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(ox - 6.8 * s, headY - 1 * s);
    ctx.lineTo(ox - 8.5 * s, headY + 6 * s);
    ctx.lineTo(ox - 4 * s, headY + 4 * s);
    ctx.closePath(); ctx.fill();
  } else { // spearman cap helm
    ctx.fillStyle = steelDark;
    ctx.beginPath(); ctx.arc(ox, headY - 1.6 * s, 6 * s, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillStyle = f.main;
    ctx.fillRect(ox - 6 * s, headY - 2.6 * s, 12 * s, 2 * s);
  }

  // Weapons, drawn last so they read over the body.
  const handX = ox + 8 * s;
  const handY = hipY - 8 * s;
  ctx.lineCap = 'round';
  if (unit.cls === 'knight') {
    // Kite shield with faction device.
    ctx.fillStyle = f.main;
    ctx.beginPath();
    ctx.moveTo(ox - 13 * s, hipY - 15 * s);
    ctx.lineTo(ox - 4 * s, hipY - 15 * s);
    ctx.lineTo(ox - 4 * s, hipY - 2 * s);
    ctx.quadraticCurveTo(ox - 8.5 * s, hipY + 5 * s, ox - 13 * s, hipY - 2 * s);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = f.trim; ctx.lineWidth = 1.4 * s; ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.arc(ox - 8.5 * s, hipY - 9 * s, 2.4 * s, 0, Math.PI * 2); ctx.fill();
    // Sword raised.
    ctx.strokeStyle = '#e8eef4'; ctx.lineWidth = 2.6 * s;
    ctx.beginPath(); ctx.moveTo(handX, handY); ctx.lineTo(handX + 9 * s, handY - 15 * s); ctx.stroke();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2 * s;
    ctx.beginPath(); ctx.moveTo(handX - 3 * s, handY - 2 * s); ctx.lineTo(handX + 3 * s, handY + 3 * s); ctx.stroke();
  } else if (unit.cls === 'spearman' || unit.cls === 'cavalry') {
    const tilt = unit.cls === 'cavalry' ? 10 : 3;
    ctx.strokeStyle = '#7a5a36'; ctx.lineWidth = 2.4 * s;
    ctx.beginPath();
    ctx.moveTo(handX - 2 * s, hipY + 8 * s);
    ctx.lineTo(handX + tilt * s, hipY - 30 * s);
    ctx.stroke();
    ctx.fillStyle = '#dfe7ee';
    ctx.beginPath();
    ctx.moveTo(handX + tilt * s, hipY - 37 * s);
    ctx.lineTo(handX + (tilt - 3) * s, hipY - 29 * s);
    ctx.lineTo(handX + (tilt + 3) * s, hipY - 29 * s);
    ctx.closePath(); ctx.fill();
    if (unit.cls === 'spearman') {
      ctx.fillStyle = f.main;
      ctx.beginPath(); ctx.arc(ox - 8 * s, hipY - 7 * s, 6.4 * s, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = f.trim; ctx.lineWidth = 1.4 * s; ctx.stroke();
    }
  } else if (unit.cls === 'archer') {
    ctx.strokeStyle = '#7a5a36'; ctx.lineWidth = 2.6 * s;
    ctx.beginPath();
    ctx.arc(handX + 2 * s, hipY - 10 * s, 13 * s, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,0.9)'; ctx.lineWidth = 1 * s;
    const bowTop = { x: handX + 2 * s + Math.cos(-Math.PI * 0.42) * 13 * s, y: hipY - 10 * s + Math.sin(-Math.PI * 0.42) * 13 * s };
    const bowBot = { x: handX + 2 * s + Math.cos(Math.PI * 0.42) * 13 * s, y: hipY - 10 * s + Math.sin(Math.PI * 0.42) * 13 * s };
    ctx.beginPath(); ctx.moveTo(bowTop.x, bowTop.y); ctx.lineTo(bowBot.x, bowBot.y); ctx.stroke();
    ctx.strokeStyle = '#d8c9a3'; ctx.lineWidth = 1.6 * s;
    ctx.beginPath(); ctx.moveTo(handX - 4 * s, hipY - 10 * s); ctx.lineTo(handX + 13 * s, hipY - 10 * s); ctx.stroke();
    ctx.fillStyle = '#e8eef4';
    ctx.beginPath();
    ctx.moveTo(handX + 16 * s, hipY - 10 * s);
    ctx.lineTo(handX + 12 * s, hipY - 12.4 * s);
    ctx.lineTo(handX + 12 * s, hipY - 7.6 * s);
    ctx.closePath(); ctx.fill();
  } else if (unit.cls === 'mage') {
    ctx.strokeStyle = '#5a3d24'; ctx.lineWidth = 2.6 * s;
    ctx.beginPath(); ctx.moveTo(handX, hipY + 9 * s); ctx.lineTo(handX + 3 * s, hipY - 24 * s); ctx.stroke();
    const pulse = 3.6 + Math.sin(time * 4 + unit.bobSeed) * 0.8;
    const glow = ctx.createRadialGradient(handX + 3 * s, hipY - 27 * s, 0, handX + 3 * s, hipY - 27 * s, 11 * s);
    glow.addColorStop(0, 'rgba(255,214,120,0.95)');
    glow.addColorStop(0.4, 'rgba(255,140,50,0.75)');
    glow.addColorStop(1, 'rgba(255,90,30,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(handX + 3 * s, hipY - 27 * s, 11 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd678';
    ctx.beginPath(); ctx.arc(handX + 3 * s, hipY - 27 * s, pulse * s, 0, Math.PI * 2); ctx.fill();
  } else if (unit.cls === 'cleric') {
    ctx.strokeStyle = '#7a5a36'; ctx.lineWidth = 2.4 * s;
    ctx.beginPath(); ctx.moveTo(handX, handY + 4 * s); ctx.lineTo(handX + 5 * s, handY - 11 * s); ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.arc(handX + 6 * s, handY - 13 * s, 4.4 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath(); ctx.arc(handX + 6 * s, handY - 13 * s, 2 * s, 0, Math.PI * 2); ctx.fill();
  }

  if (unit.flash > 0) {
    ctx.globalAlpha = Math.min(0.75, unit.flash * 2.2);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(ox, oy - 6 * s, 14 * s, 24 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawHpBar(ctx, unit) {
  const w = 40;
  const x = unit.px - w / 2;
  const y = unit.py + 24;
  ctx.fillStyle = 'rgba(12,10,14,0.78)';
  rr(ctx, x - 1, y - 1, w + 2, 7, 3); ctx.fill();
  const frac = clamp(unit.hp / unit.maxHp, 0, 1);
  const grad = ctx.createLinearGradient(x, y, x + w, y);
  if (unit.faction === 'player') { grad.addColorStop(0, '#2fae72'); grad.addColorStop(1, '#7fe0a8'); }
  else { grad.addColorStop(0, '#c0392b'); grad.addColorStop(1, '#f08a5d'); }
  ctx.fillStyle = grad;
  if (frac > 0) { rr(ctx, x, y, Math.max(4, w * frac), 5, 2.5); ctx.fill(); }
  text(ctx, `${unit.hp}`, unit.px, y + 2.6, '700 8.5px Verdana, sans-serif', '#ffffff', 'center');
}

// ------------------------------------------------------------------- HUD

function drawTopBar(ctx, state) {
  const g = ctx.createLinearGradient(0, 0, 0, 60);
  g.addColorStop(0, '#2b2135');
  g.addColorStop(1, '#1a1424');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, 60);
  ctx.fillStyle = PANEL_EDGE;
  ctx.fillRect(0, 59, VIEW_W, 1.5);

  // Ember sigil.
  const pulse = 0.8 + Math.sin(state.time * 3) * 0.2;
  const glow = ctx.createRadialGradient(34, 30, 0, 34, 30, 20);
  glow.addColorStop(0, `rgba(255,190,90,${0.9 * pulse})`);
  glow.addColorStop(1, 'rgba(255,90,30,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(34, 30, 20, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.moveTo(34, 14);
  ctx.quadraticCurveTo(44, 28, 38, 40);
  ctx.quadraticCurveTo(34, 45, 30, 40);
  ctx.quadraticCurveTo(24, 28, 34, 14);
  ctx.fill();

  text(ctx, 'EMBERFALL TACTICS', 58, 23, '700 21px Georgia, serif', INK);
  text(ctx, state.map.title, 59, 44, '13px Georgia, serif', INK_DIM);
  text(ctx, `Round ${state.round}`, 470, 23, '700 17px Georgia, serif', GOLD, 'center');
  const phase = state.overlay === 'victory' ? 'Victory'
    : state.busy ? (state.active?.faction === 'enemy' ? 'Enemy phase' : 'Resolving…')
    : state.active ? `${state.active.name} to act` : 'Your move';
  text(ctx, phase, 470, 44, '13px Verdana, sans-serif', INK_DIM, 'center');

  text(ctx, 'Objective', 640, 20, '700 11px Verdana, sans-serif', GOLD);
  wrap(ctx, state.map.objective, 640, 38, 330, 15, '13px Verdana, sans-serif', INK, 2);

  const foes = living(state.units, 'enemy').length;
  const allies = living(state.units, 'player').length;
  text(ctx, `Host ${allies}`, 1030, 23, '700 15px Verdana, sans-serif', '#7fd1de', 'center');
  text(ctx, `Covenant ${foes}`, 1030, 44, '700 15px Verdana, sans-serif', '#e88a6d', 'center');

  // Help + mute buttons (registered for clicks).
  for (const [id, label, bx] of [['help', '?  Help', 1112], ['mute', state.muted ? '♪  Off' : '♪  On', 1192]]) {
    rr(ctx, bx, 14, 72, 32, 8);
    ctx.fillStyle = 'rgba(242,193,78,0.12)';
    ctx.fill();
    ctx.strokeStyle = PANEL_EDGE;
    ctx.stroke();
    text(ctx, label, bx + 36, 30, '700 13px Verdana, sans-serif', INK, 'center');
    state.buttons.push({ id, x: bx, y: 14, w: 72, h: 32 });
  }
}

function drawQueue(ctx, state) {
  const x = SIDE_X;
  const y = BOARD_Y;
  const h = 118;
  panel(ctx, x, y, SIDE_W, h, 'Turn order — initiative');
  const order = state.queueUnits;
  const slotW = Math.min(44, (SIDE_W - 24) / Math.max(1, order.length));
  order.slice(0, 10).forEach((unit, i) => {
    const sx = x + 12 + i * slotW;
    const isActive = state.active && unit.id === state.active.id;
    rr(ctx, sx, y + 36, slotW - 5, 62, 8);
    ctx.fillStyle = isActive ? 'rgba(242,193,78,0.28)'
      : unit.faction === 'player' ? 'rgba(31,122,140,0.35)' : 'rgba(168,50,38,0.35)';
    ctx.fill();
    ctx.strokeStyle = isActive ? GOLD : 'rgba(255,255,255,0.16)';
    ctx.lineWidth = isActive ? 2 : 1;
    ctx.stroke();
    drawSprite(ctx, unit, sx + (slotW - 5) / 2, y + 66, 0.62, state.time, unit.acted);
    text(ctx, `SPD ${unit.spd}`, sx + (slotW - 5) / 2, y + 92, '700 8.5px Verdana, sans-serif',
      isActive ? GOLD : INK_DIM, 'center');
    if (i === 0) text(ctx, 'NOW', sx + (slotW - 5) / 2, y + 30, '700 8px Verdana, sans-serif', GOLD, 'center');
  });
  if (order.length > 10) {
    text(ctx, `+${order.length - 10} more`, x + SIDE_W - 12, y + h - 12,
      '11px Verdana, sans-serif', INK_DIM, 'right');
  }
}

function statChip(ctx, x, y, label, value, color = INK) {
  rr(ctx, x, y, 62, 34, 7);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.stroke();
  text(ctx, label, x + 31, y + 10, '700 8.5px Verdana, sans-serif', INK_DIM, 'center');
  text(ctx, value, x + 31, y + 24, '700 14px Verdana, sans-serif', color, 'center');
}

function drawUnitCard(ctx, state) {
  const x = SIDE_X;
  const y = BOARD_Y + 128;
  const h = 172;
  const unit = state.cardUnit || state.active;
  panel(ctx, x, y, SIDE_W, h, unit ? (unit.faction === 'player' ? 'Emberfall Host' : 'Ashen Covenant') : 'Unit');
  if (!unit) {
    wrap(ctx, 'Select a unit to inspect it. The highlighted host member acts next.',
      x + 14, y + 52, SIDE_W - 28, 17, '13px Verdana, sans-serif');
    return;
  }
  const f = FACTIONS[unit.faction];
  // Portrait medallion.
  const pg = ctx.createRadialGradient(x + 52, y + 82, 6, x + 52, y + 82, 46);
  pg.addColorStop(0, f.main);
  pg.addColorStop(1, '#17121f');
  ctx.fillStyle = pg;
  ctx.beginPath(); ctx.arc(x + 52, y + 82, 44, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
  drawSprite(ctx, unit, x + 52, y + 88, 1.25, state.time);

  text(ctx, unit.name, x + 108, y + 48, '700 19px Georgia, serif', INK);
  text(ctx, `${unit.label} · ${unit.weapon}`, x + 108, y + 68, '12.5px Verdana, sans-serif', INK_DIM);
  // HP bar.
  const bw = SIDE_W - 122;
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  rr(ctx, x + 108, y + 80, bw, 13, 6); ctx.fill();
  const frac = clamp(unit.hp / unit.maxHp, 0, 1);
  const hg = ctx.createLinearGradient(x + 108, 0, x + 108 + bw, 0);
  if (unit.faction === 'player') { hg.addColorStop(0, '#2fae72'); hg.addColorStop(1, '#7fe0a8'); }
  else { hg.addColorStop(0, '#c0392b'); hg.addColorStop(1, '#f08a5d'); }
  ctx.fillStyle = hg;
  if (frac > 0) { rr(ctx, x + 108, y + 80, Math.max(8, bw * frac), 13, 6); ctx.fill(); }
  text(ctx, `HP ${unit.hp} / ${unit.maxHp}`, x + 108 + bw / 2, y + 86.5,
    '700 11px Verdana, sans-serif', '#ffffff', 'center');

  const chips = [
    ['ATK', unit.atk], ['DEF', unit.def], ['SPD', unit.spd],
    ['MOVE', unit.move], ['RANGE', `${unit.range[0]}–${unit.range[1]}`],
    ['CRIT', `${unit.crit}%`],
  ];
  chips.forEach(([label, value], i) => {
    statChip(ctx, x + 14 + (i % 6) * 69, y + 122, label, String(value));
  });
  const ground = TERRAIN[terrainAt(state.map, unit.x, unit.y)];
  text(ctx, `Ground: ${ground.name}  (+${ground.def} DEF, ${ground.avoid}% avoid)`,
    x + 14, y + h - 12, '11.5px Verdana, sans-serif', INK_DIM);
}

function drawForecast(ctx, state) {
  const x = SIDE_X;
  const y = BOARD_Y + 310;
  const h = 150;
  const fc = state.forecast;
  panel(ctx, x, y, SIDE_W, h, fc ? 'Damage forecast' : 'Orders');
  if (!fc) {
    const lines = state.hintLines;
    lines.forEach((line, i) => {
      text(ctx, line, x + 14, y + 48 + i * 21, '13px Verdana, sans-serif',
        i === 0 ? INK : INK_DIM);
    });
    return;
  }
  const { attacker, defender, f } = fc;
  drawSprite(ctx, attacker, x + 44, y + 78, 0.95, state.time);
  text(ctx, attacker.name.split(' ').slice(-1)[0], x + 44, y + 116,
    '700 11px Verdana, sans-serif', '#7fd1de', 'center');
  text(ctx, 'VS', x + SIDE_W / 2, y + 66, '700 20px Georgia, serif', GOLD, 'center');
  drawSprite(ctx, defender, x + SIDE_W - 44, y + 78, 0.95, state.time);
  text(ctx, defender.name.split(' ').slice(-1)[0], x + SIDE_W - 44, y + 116,
    '700 11px Verdana, sans-serif', '#e88a6d', 'center');

  const rows = [
    ['Damage', `${f.dmg}${f.lethal ? '  — lethal!' : ''}`, f.lethal ? '#ff9d6d' : INK],
    ['Hit chance', `${f.hit}%`, INK],
    ['Critical', `${f.crit}%`, INK],
    ['Counter', f.counter ? `${f.counterDmg} dmg · ${f.counterHit}%` : 'none', f.counter ? '#ffb3a0' : INK_DIM],
  ];
  rows.forEach(([label, value, color], i) => {
    const ry = y + 44 + i * 24;
    text(ctx, label, x + 96, ry, '12.5px Verdana, sans-serif', INK_DIM);
    text(ctx, value, x + SIDE_W - 96, ry, '700 13px Verdana, sans-serif', color, 'right');
  });
  text(ctx, 'Click the target to strike · Esc to step back', x + SIDE_W / 2, y + h - 13,
    '11px Verdana, sans-serif', INK_DIM, 'center');
}

function drawActions(ctx, state) {
  if (!state.actionMenu) return;
  const x = SIDE_X;
  const y = BOARD_Y + 470;
  const defs = [
    ['attack', '⚔  Attack', state.canAttack],
    ['heal', '✚  Heal', state.canHeal],
    ['wait', '◷  Wait  (E)', true],
    ['undo', '↩  Undo move', state.canUndo],
  ];
  defs.forEach(([id, label, enabled], i) => {
    const bx = x + (i % 2) * (SIDE_W / 2 + 4);
    const by = y + Math.floor(i / 2) * 46;
    const bw = SIDE_W / 2 - 4;
    rr(ctx, bx, by, bw, 40, 9);
    ctx.fillStyle = enabled ? 'rgba(242,193,78,0.2)' : 'rgba(255,255,255,0.05)';
    ctx.fill();
    ctx.strokeStyle = enabled ? GOLD : 'rgba(255,255,255,0.14)';
    ctx.lineWidth = enabled ? 1.6 : 1;
    ctx.stroke();
    text(ctx, label, bx + bw / 2, by + 20, '700 15px Verdana, sans-serif',
      enabled ? INK : 'rgba(220,210,190,0.4)', 'center');
    if (enabled) state.buttons.push({ id, x: bx, y: by, w: bw, h: 40 });
  });
}

// The battle log lives in the strip under the board, so it stays visible
// whether or not the action menu is open in the sidebar.
function drawLog(ctx, state) {
  const x = BOARD_X;
  const y = BOARD_Y + BOARD_H + 16;
  const h = VIEW_H - y - 12;
  panel(ctx, x, y, BOARD_W, h);
  text(ctx, 'BATTLE LOG', x + 14, y + 15, '700 11px Georgia, serif', GOLD);
  text(ctx, state.bottomHint, x + BOARD_W - 14, y + 15,
    '11.5px Verdana, sans-serif', INK_DIM, 'right');
  ctx.fillStyle = 'rgba(242,193,78,0.35)';
  ctx.fillRect(x + 14, y + 25, BOARD_W - 28, 1);
  const lines = state.log.slice(-2);
  lines.forEach((entry, i) => {
    text(ctx, entry.text, x + 14, y + 40 + i * 18, '12.5px Verdana, sans-serif',
      entry.color || INK_DIM);
  });
  // Sidebar foot: seed + controls reminder under the action menu.
  text(ctx, `Seed ${state.seed} · Arrows/WASD + Enter · Tab targets · E wait`,
    SIDE_X + SIDE_W / 2, BOARD_Y + BOARD_H + 30,
    '11.5px Verdana, sans-serif', 'rgba(201,185,149,0.75)', 'center');
}

// ---------------------------------------------------------------- overlays

function drawBanner(ctx, state) {
  if (!state.banner) return;
  const { title, sub } = state.banner;
  const w = 560;
  const x = BOARD_X + (BOARD_W - w) / 2;
  const y = BOARD_Y + 120;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 18;
  rr(ctx, x, y, w, 104, 14);
  ctx.fillStyle = 'rgba(22,16,30,0.94)';
  ctx.fill();
  ctx.restore();
  rr(ctx, x, y, w, 104, 14);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, title, x + w / 2, y + 38, '700 30px Georgia, serif', GOLD, 'center');
  wrap(ctx, sub, x + 40, y + 70, w - 80, 17, '13.5px Verdana, sans-serif', INK, 2);
  // Centre the wrapped subtitle roughly by re-drawing is overkill; the
  // left-aligned block inside a centred banner reads fine.
}

function drawTitle(ctx, state) {
  // Translucent veil over the board only: the battle stays visible behind
  // the title, and the sidebar HUD remains fully readable.
  ctx.fillStyle = 'rgba(14,10,22,0.58)';
  ctx.fillRect(BOARD_X, BOARD_Y, BOARD_W, BOARD_H);
  const cx = BOARD_X + BOARD_W / 2;
  text(ctx, 'EMBERFALL', cx, BOARD_Y + 150, '700 76px Georgia, serif', '#ffe9a8', 'center');
  text(ctx, 'T A C T I C S', cx, BOARD_Y + 208, '700 34px Georgia, serif', GOLD, 'center');
  ctx.fillStyle = GOLD;
  ctx.fillRect(cx - 150, BOARD_Y + 236, 300, 2);
  wrap(ctx, 'Command the Emberfall Host across three battles. ' +
    'Outmanoeuvre the Ashen Covenant — every hill, wood and bridge matters.',
    cx - 250, BOARD_Y + 268, 500, 22, '15px Verdana, sans-serif', INK, 3);
  const bx = cx - 130;
  const by = BOARD_Y + 350;
  rr(ctx, bx, by, 260, 56, 12);
  const g = ctx.createLinearGradient(bx, by, bx, by + 56);
  g.addColorStop(0, '#c96a2c');
  g.addColorStop(1, '#a83226');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, '⚔  Begin the Campaign', cx, by + 28, '700 19px Georgia, serif', '#ffffff', 'center');
  state.buttons.push({ id: 'start', x: bx, y: by, w: 260, h: 56 });
  text(ctx, 'Mouse or keyboard · Arrows/WASD + Enter · ? for help',
    cx, by + 86, '12.5px Verdana, sans-serif', INK_DIM, 'center');
}

function drawEndPanel(ctx, state) {
  const victory = state.overlay === 'victory';
  ctx.fillStyle = 'rgba(14,10,22,0.45)';
  ctx.fillRect(BOARD_X, BOARD_Y, BOARD_W, BOARD_H);
  const w = 560;
  const h = 300;
  const x = BOARD_X + (BOARD_W - w) / 2;
  const y = BOARD_Y + (BOARD_H - h) / 2 - 10;
  panel(ctx, x, y, w, h);
  text(ctx, victory ? '✦  VICTORY  ✦' : 'THE HOST HAS FALLEN', x + w / 2, y + 62,
    '700 40px Georgia, serif', victory ? GOLD : '#e88a6d', 'center');
  wrap(ctx, state.endText, x + 50, y + 112, w - 100, 21, '14.5px Verdana, sans-serif', INK, 3);
  const stats = `Rounds fought: ${state.round}    ·    Host standing: ${living(state.units, 'player').length}    ·    Covenant left: ${living(state.units, 'enemy').length}`;
  text(ctx, stats, x + w / 2, y + 186, '13px Verdana, sans-serif', INK_DIM, 'center');
  const bx = x + w / 2 - 140;
  const by = y + 216;
  rr(ctx, bx, by, 280, 52, 12);
  const g = ctx.createLinearGradient(bx, by, bx, by + 52);
  g.addColorStop(0, '#c96a2c'); g.addColorStop(1, '#a83226');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, state.endButton, x + w / 2, by + 26, '700 18px Georgia, serif', '#ffffff', 'center');
  state.buttons.push({ id: 'end-next', x: bx, y: by, w: 280, h: 52 });
}

function drawHelp(ctx, state) {
  ctx.fillStyle = 'rgba(10,8,16,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 760;
  const h = 560;
  const x = (VIEW_W - w) / 2;
  const y = (VIEW_H - h) / 2;
  panel(ctx, x, y, w, h, 'How to play');
  const rows = [
    ['Goal', 'Defeat every Ashen Covenant unit on each of the three maps.'],
    ['Turn order', 'Units act one at a time, fastest first — watch the queue.'],
    ['Move + act', 'Each activation: move up to your MOVE, then attack, heal or wait.'],
    ['Terrain', 'Forest and ruins grant DEF and evasion; hills extend ranged reach.'],
    ['Counter', 'A defender in weapon range strikes back after your attack.'],
    ['Criticals', 'Faster units crit more often; crits deal 1.8× damage.'],
    ['Mouse', 'Click a blue tile to move, a red target to strike, buttons to order.'],
    ['Keyboard', 'Arrows / WASD move the cursor · Enter or Space confirm · Esc cancel.'],
    ['', 'Tab cycles targets · E waits / ends activation · M mutes · ? help.'],
  ];
  rows.forEach(([label, body], i) => {
    const ry = y + 64 + i * 42;
    text(ctx, label, x + 36, ry, '700 14px Verdana, sans-serif', GOLD);
    wrap(ctx, body, x + 170, ry, w - 210, 18, '14px Verdana, sans-serif', INK, 2);
  });
  const bx = x + w / 2 - 90;
  const by = y + h - 66;
  rr(ctx, bx, by, 180, 44, 10);
  ctx.fillStyle = 'rgba(242,193,78,0.2)'; ctx.fill();
  ctx.strokeStyle = GOLD; ctx.stroke();
  text(ctx, 'Close  (Esc)', x + w / 2, by + 22, '700 15px Verdana, sans-serif', INK, 'center');
  state.buttons.push({ id: 'help-close', x: bx, y: by, w: 180, h: 44 });
}

// ------------------------------------------------------------------- main

export function render(ctx, state) {
  state.buttons = [];
  // Backdrop: deep dusk gradient with a warm glow behind the board.
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  bg.addColorStop(0, '#241a33');
  bg.addColorStop(0.6, '#1a1426');
  bg.addColorStop(1, '#120e1a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const glow = ctx.createRadialGradient(410, 360, 60, 410, 360, 560);
  glow.addColorStop(0, 'rgba(255,150,70,0.16)');
  glow.addColorStop(1, 'rgba(255,150,70,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  drawTopBar(ctx, state);

  ctx.save();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  // Board frame.
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = '#3a2c1c';
  rr(ctx, BOARD_X - 7, BOARD_Y - 7, BOARD_W + 14, BOARD_H + 14, 12);
  ctx.fill();
  ctx.restore();
  rr(ctx, BOARD_X - 7, BOARD_Y - 7, BOARD_W + 14, BOARD_H + 14, 12);
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 2; ctx.stroke();

  ctx.save();
  rr(ctx, BOARD_X, BOARD_Y, BOARD_W, BOARD_H, 6);
  ctx.clip();
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) paintTerrain(ctx, state, x, y, state.time);
  }

  // Movement range (blue) and attack range (red) washes.
  if (state.reachable && state.showMove) {
    for (const node of state.reachable.values()) {
      ctx.fillStyle = 'rgba(64,156,255,0.34)';
      ctx.fillRect(BOARD_X + node.x * TILE + 1, BOARD_Y + node.y * TILE + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = 'rgba(140,200,255,0.5)';
      ctx.strokeRect(BOARD_X + node.x * TILE + 1.5, BOARD_Y + node.y * TILE + 1.5, TILE - 3, TILE - 3);
    }
  }
  if (state.attackSet && state.showAttack) {
    for (const k of state.attackSet) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillStyle = 'rgba(255,84,60,0.30)';
      ctx.fillRect(BOARD_X + x * TILE + 1, BOARD_Y + y * TILE + 1, TILE - 2, TILE - 2);
    }
  }
  if (state.healSet && state.showAttack) {
    for (const k of state.healSet) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillStyle = 'rgba(90,230,160,0.32)';
      ctx.fillRect(BOARD_X + x * TILE + 1, BOARD_Y + y * TILE + 1, TILE - 2, TILE - 2);
    }
  }

  // Path preview: dotted golden trail with a destination ring.
  if (state.pathPreview && state.pathPreview.length > 1) {
    ctx.strokeStyle = 'rgba(255,220,130,0.95)';
    ctx.fillStyle = 'rgba(255,220,130,0.95)';
    ctx.lineWidth = 3;
    ctx.setLineDash([2, 7]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    state.pathPreview.forEach((p, i) => {
      const cx = tileCX(p.x);
      const cy = tileCY(p.y);
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    const dest = state.pathPreview[state.pathPreview.length - 1];
    ctx.beginPath();
    ctx.arc(tileCX(dest.x), tileCY(dest.y), 15 + Math.sin(state.time * 5) * 2, 0, Math.PI * 2);
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.5; ctx.stroke();
  }

  // Cursor.
  if (state.cursor && !state.overlay) {
    const cx = BOARD_X + state.cursor.x * TILE;
    const cy = BOARD_Y + state.cursor.y * TILE;
    ctx.strokeStyle = 'rgba(255,240,190,0.95)';
    ctx.lineWidth = 2.4;
    const c = 13;
    for (const [ox, oy, dx, dy] of [[0, 0, 1, 1], [TILE, 0, -1, 1], [0, TILE, 1, -1], [TILE, TILE, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + ox + dx * c, cy + oy);
      ctx.lineTo(cx + ox, cy + oy);
      ctx.lineTo(cx + ox, cy + oy + dy * c);
      ctx.stroke();
    }
  }

  // Units, back row first so front units overlap naturally.
  const sorted = living(state.units).slice().sort((a, b) => a.py - b.py);
  for (const unit of sorted) {
    if (state.active && unit.id === state.active.id && !state.overlay) {
      const pulse = 1 + Math.sin(state.time * 4.5) * 0.08;
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(unit.px, unit.py + 20, 21 * pulse, 8 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = GOLD; // bobbing chevron
      const cy = unit.py - 52 + Math.sin(state.time * 4.5) * 3;
      ctx.beginPath();
      ctx.moveTo(unit.px - 7, cy);
      ctx.lineTo(unit.px + 7, cy);
      ctx.lineTo(unit.px, cy + 8);
      ctx.closePath(); ctx.fill();
    }
    if (state.targetId === unit.id) {
      ctx.strokeStyle = '#ff6b4a';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(unit.px, unit.py + 20, 21, 8, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    drawSprite(ctx, unit, unit.px, unit.py, 1, state.time,
      unit.acted && (!state.active || unit.id !== state.active.id));
    drawHpBar(ctx, unit);
  }

  // Projectiles (arrows and ember bolts).
  for (const p of state.projectiles) {
    const t = clamp(p.t, 0, 1);
    const x = p.x0 + (p.x1 - p.x0) * t;
    const y = p.y0 + (p.y1 - p.y0) * t - Math.sin(t * Math.PI) * p.arc;
    if (p.kind === 'fire') {
      const g = ctx.createRadialGradient(x, y, 0, x, y, 16);
      g.addColorStop(0, 'rgba(255,220,140,1)');
      g.addColorStop(0.45, 'rgba(255,130,45,0.85)');
      g.addColorStop(1, 'rgba(255,80,25,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, 16, 0, Math.PI * 2); ctx.fill();
    } else {
      const ang = Math.atan2(p.y1 - p.y0 - Math.cos(t * Math.PI) * p.arc * 0.4, p.x1 - p.x0);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(9, 0); ctx.stroke();
      ctx.fillStyle = '#f4f7fa';
      ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(7, -3); ctx.lineTo(7, 3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c96a2c';
      ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(-16, -4); ctx.lineTo(-15, 0); ctx.lineTo(-16, 4); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  // Particles.
  for (const p of state.particles) {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Floating combat numbers.
  for (const fl of state.floaters) {
    const a = clamp(fl.life / fl.maxLife, 0, 1);
    ctx.globalAlpha = a;
    ctx.font = `700 ${fl.size}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(20,12,8,0.85)';
    ctx.strokeText(fl.text, fl.x, fl.y);
    ctx.fillStyle = fl.color;
    ctx.fillText(fl.text, fl.x, fl.y);
  }
  ctx.globalAlpha = 1;

  // Drifting embers over the whole battlefield.
  for (let i = 0; i < 26; i++) {
    const ex = BOARD_X + ((tileHash(i, 3) * BOARD_W + state.time * (6 + i % 5)) % BOARD_W);
    const ey = BOARD_Y + ((tileHash(i, 7) * BOARD_H - state.time * (9 + i % 7)) % BOARD_H + BOARD_H) % BOARD_H;
    ctx.globalAlpha = 0.25 + 0.35 * Math.abs(Math.sin(state.time * 2 + i));
    ctx.fillStyle = '#ffb347';
    ctx.beginPath(); ctx.arc(ex, ey, 1.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Vignette.
  const vg = ctx.createRadialGradient(410, 354, 300, 410, 354, 620);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(10,6,16,0.42)');
  ctx.fillStyle = vg;
  ctx.fillRect(BOARD_X, BOARD_Y, BOARD_W, BOARD_H);
  ctx.restore(); // unclip
  ctx.restore(); // unshake

  drawQueue(ctx, state);
  drawUnitCard(ctx, state);
  drawForecast(ctx, state);
  drawActions(ctx, state);
  drawLog(ctx, state);

  drawBanner(ctx, state);
  if (state.overlay === 'title') drawTitle(ctx, state);
  if (state.overlay === 'victory' || state.overlay === 'defeat') drawEndPanel(ctx, state);
  if (state.overlay === 'help') drawHelp(ctx, state);
}

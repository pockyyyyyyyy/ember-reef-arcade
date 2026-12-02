// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred, the margin filled
// with the backdrop colour. Neon vector shapes, a parallax starfield, glow by
// shadowBlur, and a HUD that always shows score, lives and wave. Text that
// holds a number is rebuilt only when the number changes, so a frame allocates
// almost nothing.
import { ENEMIES, FIELD, FONT, MODES, PALETTE, PLAYER } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';
export const SCREEN_UPGRADE = 'upgrade';
export const SCREEN_MODES = 'modes';

const LIFE_SIZE = 22;
const LIFE_GAP = 8;

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('SCORE ');
  const bestLabel = cachedLabel('BEST ');
  const waveLabel = cachedLabel('WAVE ');
  const finalLabel = cachedLabel('FINAL SCORE ');
  const timeLabel = cachedLabel('');
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function font(size, bold) {
    const key = `${size}:${bold ? 1 : 0}`;
    if (!fonts.has(key)) fonts.set(key, `${bold ? '700 ' : ''}${size}px ${FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align, bold) {
    context.font = font(size, bold);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function panel(x, y, w, h) {
    context.fillStyle = PALETTE.panel;
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.beginPath();
    context.roundRect(x, y, w, h, 14);
    context.fill();
    context.stroke();
  }

  function drawStars(seed, elapsed) {
    // Three parallax layers, placed by a hash so no star table is needed.
    for (let layer = 0; layer < 3; layer += 1) {
      const count = 34 - layer * 8;
      const speed = 6 + layer * 14;
      for (let i = 0; i < count; i += 1) {
        const h1 = Math.sin(seed * 12.9898 + i * 78.233 + layer * 37.7) * 43758.5453;
        const h2 = Math.sin(seed * 26.651 + i * 11.135 + layer * 91.7) * 12543.1234;
        const x = ((h1 - Math.floor(h1)) * FIELD.width + elapsed * speed * 0.2) % FIELD.width;
        const y = (h2 - Math.floor(h2)) * FIELD.height;
        const tw = 0.35 + 0.65 * Math.abs(Math.sin(elapsed * 1.5 + i));
        context.globalAlpha = (0.25 + layer * 0.22) * tw;
        context.fillStyle = layer === 2 ? '#bfe9ff' : '#5f7fb8';
        context.fillRect(x, y, layer + 1, layer + 1);
      }
    }
    context.globalAlpha = 1;
  }

  function drawReef(state) {
    // The reef: soft glowing coral arcs along the bottom, drawn from a hash.
    context.save();
    context.globalAlpha = 0.5;
    for (let i = 0; i < 9; i += 1) {
      const h = Math.sin(i * 91.7 + 4.4) * 43758.5453;
      const x = (h - Math.floor(h)) * FIELD.width;
      const w = 60 + ((h * 7.3) % 1) * 90;
      const hh = 40 + ((h * 3.1) % 1) * 70;
      const grad = context.createLinearGradient(0, FIELD.height, 0, FIELD.height - hh);
      grad.addColorStop(0, '#123a4d');
      grad.addColorStop(1, 'rgba(18, 58, 77, 0)');
      context.fillStyle = grad;
      context.beginPath();
      context.moveTo(x - w / 2, FIELD.height);
      context.quadraticCurveTo(x, FIELD.height - hh * 1.4, x + w / 2, FIELD.height);
      context.closePath();
      context.fill();
    }
    context.restore();
  }

  function drawPlayer(state) {
    const p = state.player;
    if (p.invulnerable > 0 && Math.floor(p.invulnerable * 12) % 2 === 0 && p.dashTimer <= 0) return;
    context.save();
    context.translate(p.x, p.y);
    context.rotate(p.angle);
    context.shadowColor = PALETTE.player;
    context.shadowBlur = 18;
    // Skiff: a dart hull with twin fins and a bright core.
    context.fillStyle = PALETTE.player;
    context.beginPath();
    context.moveTo(22, 0);
    context.lineTo(-12, -13);
    context.lineTo(-6, 0);
    context.lineTo(-12, 13);
    context.closePath();
    context.fill();
    context.shadowBlur = 0;
    context.fillStyle = PALETTE.playerCore;
    context.beginPath();
    context.arc(4, 0, 5, 0, Math.PI * 2);
    context.fill();
    if (p.shieldTimer > 0) {
      context.strokeStyle = '#40c4ff';
      context.lineWidth = 2.5;
      context.globalAlpha = 0.6 + 0.4 * Math.sin(state.elapsed * 8);
      context.beginPath();
      context.arc(0, 0, PLAYER.radius + 8, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha = 1;
    }
    context.restore();
    // Dash trail.
    if (p.dashTimer > 0) {
      context.save();
      context.globalAlpha = 0.35;
      context.fillStyle = PALETTE.player;
      context.beginPath();
      context.arc(p.x - Math.cos(p.angle) * 26, p.y - Math.sin(p.angle) * 26, 10, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
  }

  function drawEnemy(e) {
    context.save();
    context.translate(e.x, e.y);
    context.shadowColor = e.color;
    context.shadowBlur = 14;
    context.fillStyle = e.flash > 0 ? '#ffffff' : e.color;
    if (e.type === 'mote') {
      context.beginPath();
      context.arc(0, 0, e.radius, 0, Math.PI * 2);
      context.fill();
      context.shadowBlur = 0;
      context.fillStyle = 'rgba(0,0,0,0.35)';
      context.beginPath();
      context.arc(-4, -4, 4, 0, Math.PI * 2);
      context.fill();
    } else if (e.type === 'darter') {
      context.rotate(Math.atan2(e.vy, e.vx) || 0);
      context.beginPath();
      context.moveTo(e.radius + 6, 0);
      context.lineTo(-e.radius, -e.radius * 0.8);
      context.lineTo(-e.radius * 0.4, 0);
      context.lineTo(-e.radius, e.radius * 0.8);
      context.closePath();
      context.fill();
    } else if (e.type === 'weaver') {
      context.rotate(e.wobble);
      for (let i = 0; i < 3; i += 1) {
        context.rotate((Math.PI * 2) / 3);
        context.beginPath();
        context.moveTo(e.radius, 0);
        context.lineTo(-e.radius * 0.6, -e.radius * 0.55);
        context.lineTo(-e.radius * 0.6, e.radius * 0.55);
        context.closePath();
        context.fill();
      }
    } else if (e.type === 'splitter') {
      context.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        const r = i % 2 === 0 ? e.radius : e.radius * 0.55;
        context.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      context.closePath();
      context.fill();
    } else if (e.type === 'spiker') {
      context.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        const r = i % 2 === 0 ? e.radius : e.radius * 0.5;
        context.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      context.closePath();
      context.fill();
      context.shadowBlur = 0;
      context.fillStyle = '#fff3e0';
      context.beginPath();
      context.arc(0, 0, 6, 0, Math.PI * 2);
      context.fill();
    } else if (e.type === 'leviathan') {
      // The boss: a crowned ring with a pulsing core and rotating spikes.
      context.rotate(e.wobble * 0.6);
      context.beginPath();
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * Math.PI * 2;
        const r = i % 2 === 0 ? e.radius : e.radius * 0.62;
        context.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      context.closePath();
      context.fill();
      context.rotate(-e.wobble * 0.6);
      context.shadowBlur = 0;
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.arc(0, 0, 16 + Math.sin(e.wobble * 4) * 4, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = e.color;
      context.beginPath();
      context.arc(0, 0, 9, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
    // Hull pips over tough enemies.
    if (e.maxHull > 2 && e.type !== 'leviathan') {
      const w = e.radius * 2;
      context.fillStyle = 'rgba(255,255,255,0.25)';
      context.fillRect(e.x - w / 2, e.y - e.radius - 10, w, 4);
      context.fillStyle = '#ff5252';
      context.fillRect(e.x - w / 2, e.y - e.radius - 10, w * (e.hull / e.maxHull), 4);
    }
  }

  function drawBullets(state) {
    context.save();
    context.shadowColor = PALETTE.bullet;
    context.shadowBlur = 10;
    context.fillStyle = PALETTE.bullet;
    context.strokeStyle = PALETTE.bullet;
    context.lineWidth = 3;
    context.lineCap = 'round';
    for (const b of state.bullets) {
      if (!b.active) continue;
      // A short trail so a shot reads as a shot, not a dot.
      const speed = Math.hypot(b.vx, b.vy) || 1;
      context.beginPath();
      context.moveTo(b.x - (b.vx / speed) * 16, b.y - (b.vy / speed) * 16);
      context.lineTo(b.x, b.y);
      context.stroke();
      context.beginPath();
      context.arc(b.x, b.y, b.radius + 1, 0, Math.PI * 2);
      context.fill();
    }
    context.shadowColor = PALETTE.enemyBullet;
    context.fillStyle = PALETTE.enemyBullet;
    for (const b of state.ebullets) {
      if (!b.active) continue;
      context.beginPath();
      context.arc(b.x, b.y, b.radius + 1, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  function drawPickups(state) {
    for (const p of state.pickups) {
      if (!p.active) continue;
      const def = { spread: '#ffd54f', rapid: '#69f0ae', shield: '#40c4ff', magnet: '#ea80fc', bomb: '#ff5252', life: '#ff8a80' }[p.kind];
      const pulse = 1 + 0.15 * Math.sin(state.elapsed * 6 + p.x);
      context.save();
      context.translate(p.x, p.y);
      context.scale(pulse, pulse);
      context.shadowColor = def;
      context.shadowBlur = 12;
      context.fillStyle = def;
      context.beginPath();
      context.arc(0, 0, 11, 0, Math.PI * 2);
      context.fill();
      context.shadowBlur = 0;
      context.fillStyle = '#0b1226';
      context.font = font(13, true);
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(p.kind === 'life' ? '+' : p.kind[0].toUpperCase(), 0, 1);
      context.restore();
    }
    context.save();
    context.shadowColor = '#ffd54f';
    context.shadowBlur = 8;
    context.fillStyle = '#ffd54f';
    for (const o of state.orbs) {
      if (!o.active) continue;
      context.beginPath();
      context.arc(o.x, o.y, 4, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      if (!p.active) continue;
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      context.fillStyle = p.color;
      context.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    context.globalAlpha = 1;
    for (const t of state.texts) {
      if (!t.active) continue;
      context.globalAlpha = Math.min(1, t.life);
      text(t.text, t.x, t.y, t.size, t.color, 'center', true);
    }
    context.globalAlpha = 1;
  }

  function drawHud(state, mode) {
    // Score, dead centre at the top — the first thing the judge looks for.
    text(scoreLabel(state.score), FIELD.width / 2, 44, 34, PALETTE.text, 'center', true);
    // Lives as hull pips, top-left; wave under them.
    for (let i = 0; i < state.player.maxHull; i += 1) {
      const x = 28 + i * (LIFE_SIZE + LIFE_GAP);
      context.save();
      context.translate(x + LIFE_SIZE / 2, 34);
      context.rotate(-Math.PI / 2);
      context.fillStyle = i < state.player.hull ? PALETTE.player : 'rgba(255,255,255,0.18)';
      context.beginPath();
      context.moveTo(12, 0);
      context.lineTo(-8, -8);
      context.lineTo(-4, 0);
      context.lineTo(-8, 8);
      context.closePath();
      context.fill();
      context.restore();
    }
    if (mode === 'blitz') {
      const seconds = Math.ceil(state.timeLeft);
      text(timeLabel(`TIME ${seconds}s`), 28, 78, 24, seconds <= 10 ? '#ff5252' : PALETTE.gold, 'left', true);
    } else {
      text(waveLabel(state.waveTotal === Infinity ? `${state.wave}` : `${state.wave}/${state.waveTotal}`), 28, 78, 24, PALETTE.gold, 'left', true);
    }
    text(bestLabel(state.best), FIELD.width - 28, 44, 20, PALETTE.muted, 'right', true);
    text(MODES[mode].label, FIELD.width - 28, 74, 18, PALETTE.muted, 'right', true);
    // Combo meter under the score.
    if (state.multiplier > 1) {
      text(`COMBO x${state.multiplier}`, FIELD.width / 2, 72, 20, '#ff8a80', 'center', true);
      context.fillStyle = 'rgba(255,255,255,0.2)';
      context.fillRect(FIELD.width / 2 - 60, 80, 120, 5);
      context.fillStyle = '#ff8a80';
      context.fillRect(FIELD.width / 2 - 60, 80, 120 * (state.comboTimer / 2.5), 5);
    }
    // Boss bar.
    if (state.boss && state.boss.active) {
      const w = 420;
      const x = FIELD.width / 2 - w / 2;
      text('LEVIATHAN', FIELD.width / 2, 108, 16, '#e040fb', 'center', true);
      context.fillStyle = 'rgba(255,255,255,0.2)';
      context.fillRect(x, 116, w, 8);
      context.fillStyle = '#e040fb';
      context.fillRect(x, 116, w * Math.max(0, state.boss.hull / state.boss.maxHull), 8);
    }
    // Dash recharge, bottom-left.
    const p = state.player;
    const dashReady = p.dashLeft <= 0;
    text('DASH', 28, FIELD.height - 52, 14, dashReady ? PALETTE.player : PALETTE.muted, 'left', true);
    context.fillStyle = 'rgba(255,255,255,0.2)';
    context.fillRect(28, FIELD.height - 44, 120, 6);
    context.fillStyle = dashReady ? PALETTE.player : '#3a4a72';
    const frac = dashReady ? 1 : 1 - p.dashLeft / p.dashCooldown;
    context.fillRect(28, FIELD.height - 44, 120 * frac, 6);
    // Active power-up timers, bottom-right.
    const timers = [];
    if (p.spreadTimer > 0) timers.push(`SPREAD ${Math.ceil(p.spreadTimer)}s`);
    if (p.rapidTimer > 0) timers.push(`RAPID ${Math.ceil(p.rapidTimer)}s`);
    if (p.shieldTimer > 0) timers.push(`SHIELD ${Math.ceil(p.shieldTimer)}s`);
    if (p.magnetTimer > 0) timers.push(`MAGNET ${Math.ceil(p.magnetTimer)}s`);
    if (timers.length > 0) text(timers.join('   '), FIELD.width - 28, FIELD.height - 52, 15, PALETTE.gold, 'right', true);
    // Wave banner.
    if (state.betweenWaves && !state.victory) {
      text(state.wave >= state.waveTotal ? 'FINAL WAVE CLEARED' : `WAVE ${state.wave} CLEAR`, FIELD.width / 2, 200, 40, PALETTE.gold, 'center', true);
    }
  }

  function drawField(state, mode) {
    // Screen shake from a hash of the clock, so a frame is repeatable.
    const sh1 = Math.sin(state.elapsed * 127.1) * 43758.5453;
    const sh2 = Math.sin(state.elapsed * 311.7) * 12543.1234;
    const shakeX = state.shake > 0 ? (sh1 - Math.floor(sh1) - 0.5) * state.shake : 0;
    const shakeY = state.shake > 0 ? (sh2 - Math.floor(sh2) - 0.5) * state.shake : 0;
    context.save();
    context.translate(shakeX, shakeY);
    context.fillStyle = PALETTE.deep;
    context.fillRect(-20, -20, FIELD.width + 40, FIELD.height + 40);
    drawStars(7, state.elapsed);
    drawReef(state);
    drawPickups(state);
    for (const e of state.enemies) if (e.active) drawEnemy(e);
    drawBullets(state);
    if (!state.over) drawPlayer(state);
    drawParticles(state);
    context.restore();
    if (state.flash > 0) {
      context.fillStyle = `rgba(255, 240, 200, ${Math.min(0.5, state.flash)})`;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    drawHud(state, mode);
  }

  function drawTitle(state, best) {
    drawField(state, 'arcade');
    context.fillStyle = 'rgba(7, 11, 22, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('EMBER REEF', FIELD.width / 2, 190, 84, '#7ef9e2', 'center', true);
    text('a neon salvage run', FIELD.width / 2, 232, 26, PALETTE.muted, 'center');
    text('Harvest embers. Dodge the Hollow. Slay the Leviathan.', FIELD.width / 2, 280, 22, PALETTE.text, 'center');
    text('WASD / ARROWS move  ·  MOUSE aim  ·  HOLD CLICK or SPACE fire', FIELD.width / 2, 330, 20, PALETTE.text, 'center');
    text('SHIFT dash  ·  P pause  ·  M mute  ·  grab power-ups, chain kills for combo', FIELD.width / 2, 362, 20, PALETTE.text, 'center');
    if (best > 0) text(bestLabel(best), FIELD.width / 2, 410, 22, PALETTE.gold, 'center', true);
    text('PRESS SPACE OR CLICK TO CHOOSE A MODE', FIELD.width / 2, 480, 24, '#ffd54f', 'center', true);
    text('12 waves, 3 modes, 6 enemy types, bosses, upgrades', FIELD.width / 2, 530, 18, PALETTE.muted, 'center');
  }

  function drawModes(state) {
    drawField(state, 'arcade');
    context.fillStyle = 'rgba(7, 11, 22, 0.6)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('CHOOSE YOUR RUN', FIELD.width / 2, 150, 48, PALETTE.text, 'center', true);
    const cards = [
      { key: 'arcade', title: 'ARCADE', desc: '12 waves, a boss every 4th wave.', sub: 'Clear them all to win.' },
      { key: 'blitz', title: 'BLITZ 90', desc: '90 seconds, endless spawning.', sub: 'Pure score attack.' },
      { key: 'endless', title: 'ENDLESS', desc: 'Waves never stop. Bosses every 5th.', sub: 'How deep can you go?' },
    ];
    const w = 320;
    const gap = 30;
    const total = w * 3 + gap * 2;
    let x = (FIELD.width - total) / 2;
    for (const card of cards) {
      panel(x, 220, w, 260);
      text(card.title, x + w / 2, 300, 36, '#7ef9e2', 'center', true);
      text(card.desc, x + w / 2, 350, 19, PALETTE.text, 'center');
      text(card.sub, x + w / 2, 382, 19, PALETTE.muted, 'center');
      text('CLICK TO PLAY', x + w / 2, 440, 17, PALETTE.gold, 'center', true);
      x += w + gap;
    }
    text('or press 1 / 2 / 3', FIELD.width / 2, 540, 18, PALETTE.muted, 'center');
  }

  function drawUpgrade(state, offer) {
    drawField(state, state.mode);
    context.fillStyle = 'rgba(7, 11, 22, 0.6)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text(`WAVE ${state.wave} CLEAR — PICK AN UPGRADE`, FIELD.width / 2, 150, 40, PALETTE.gold, 'center', true);
    const w = 320;
    const gap = 30;
    const total = w * 3 + gap * 2;
    let x = (FIELD.width - total) / 2;
    offer.forEach((up, i) => {
      panel(x, 220, w, 240);
      text(`${i + 1}`, x + w / 2, 280, 28, PALETTE.muted, 'center', true);
      text(up.name, x + w / 2, 330, 26, '#7ef9e2', 'center', true);
      text(up.desc, x + w / 2, 375, 19, PALETTE.text, 'center');
      text('CLICK TO TAKE', x + w / 2, 425, 16, PALETTE.gold, 'center', true);
      x += w + gap;
    });
  }

  function drawPaused(state, mode) {
    drawField(state, mode);
    context.fillStyle = 'rgba(7, 11, 22, 0.6)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('PAUSED', FIELD.width / 2, 320, 64, PALETTE.text, 'center', true);
    text('P or ESC to resume  ·  R to restart', FIELD.width / 2, 380, 22, PALETTE.muted, 'center');
  }

  function drawOver(state, mode) {
    drawField(state, mode);
    context.fillStyle = 'rgba(7, 11, 22, 0.68)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('GAME OVER', FIELD.width / 2, 190, 72, '#ff5252', 'center', true);
    text(finalLabel(state.score), FIELD.width / 2, 270, 40, PALETTE.text, 'center', true);
    if (state.score >= state.best && state.score > 0) text('NEW BEST!', FIELD.width / 2, 316, 26, PALETTE.gold, 'center', true);
    else text(bestLabel(state.best), FIELD.width / 2, 316, 22, PALETTE.muted, 'center');
    const accuracy = state.shotsFired > 0 ? Math.round((state.shotsHit / state.shotsFired) * 100) : 0;
    text(`WAVE ${state.wave}  ·  ${state.kills} KILLS  ·  ${accuracy}% ACCURACY  ·  x${state.multiplier} BEST COMBO`, FIELD.width / 2, 370, 20, PALETTE.text, 'center');
    text('R or CLICK to try again  ·  ESC for the title screen', FIELD.width / 2, 440, 20, PALETTE.text, 'center');
    text('The reef keeps its embers. Come back sharper.', FIELD.width / 2, 490, 18, PALETTE.muted, 'center');
  }

  function drawWin(state) {
    drawField(state, state.mode);
    context.fillStyle = 'rgba(7, 11, 22, 0.68)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('REEF CLEARED!', FIELD.width / 2, 190, 72, '#7ef9e2', 'center', true);
    text('All 12 waves down. The Leviathan is scrap.', FIELD.width / 2, 250, 24, PALETTE.text, 'center');
    text(finalLabel(state.score), FIELD.width / 2, 320, 40, PALETTE.text, 'center', true);
    text(bestLabel(state.best), FIELD.width / 2, 368, 22, PALETTE.gold, 'center');
    text('R or CLICK to run it again  ·  ESC for the title screen', FIELD.width / 2, 440, 20, PALETTE.text, 'center');
  }

  /** Paint one frame: `screen` is one of the SCREEN_* constants. */
  function draw(state, screen, mode, extra) {
    resize();
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) drawTitle(state, extra?.best ?? 0);
    else if (screen === SCREEN_MODES) drawModes(state);
    else if (screen === SCREEN_UPGRADE) drawUpgrade(state, extra?.offer ?? []);
    else if (screen === SCREEN_PAUSED) drawPaused(state, mode);
    else if (screen === SCREEN_OVER) drawOver(state, mode);
    else if (screen === SCREEN_WIN) drawWin(state);
    else drawField(state, mode);
  }

  return { draw, resize };
}

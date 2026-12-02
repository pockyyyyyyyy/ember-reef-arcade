// Ember Reef's rules and state, with no drawing and no browser in it: the skiff,
// bullets, enemies, pickups, waves, bosses, combo and score. step() advances one
// fixed step and returns what happened as bit flags, so the caller can react
// (sounds, announcements) without the world knowing about screens or audio.
// Nothing here allocates after createWorld returns.
import { COMBO_MAX, COMBO_WINDOW, ENEMIES, FIELD, MODES, PLAYER, POWERUPS, RISK_RANGE, STEP, UPGRADES, WAVES } from './config.js';
import { edgePoint, pickWeighted } from './random.js';
import { steerBoss, steerCharge, steerDrift, steerSiege, steerStrafe } from './enemies.js';

export const EVENT_HIT = 1;
export const EVENT_KILL = 2;
export const EVENT_OVER = 4;
export const EVENT_WAVE_CLEAR = 8;
export const EVENT_BOSS = 16;
export const EVENT_VICTORY = 32;
export const EVENT_PICKUP = 64;
export const EVENT_POWERUP = 128;
export const EVENT_UPGRADE = 256;

const MAX_ENEMIES = 48;
const MAX_BULLETS = 160;
const MAX_EBULLETS = 220;
const MAX_PICKUPS = 24;
const MAX_ORBS = 90;
const MAX_PARTICLES = 320;
const MAX_TEXTS = 24;

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function createWorld(random) {
  const player = {
    x: FIELD.width / 2, y: FIELD.height - 120, vx: 0, vy: 0, angle: -Math.PI / 2,
    hull: PLAYER.maxHull, maxHull: PLAYER.maxHull,
    damage: PLAYER.bulletDamage, fireInterval: PLAYER.fireInterval, shots: 1, pierce: 0,
    speed: PLAYER.speed, dashCooldown: PLAYER.dashCooldown, magnetRadius: PLAYER.magnetRadius,
    fireTimer: 0, dashTimer: 0, dashLeft: 0, invulnerable: 0,
    spreadTimer: 0, rapidTimer: 0, shieldTimer: 0, magnetTimer: 0,
  };
  const enemies = [];
  const bullets = [];
  const ebullets = [];
  const pickups = [];
  const orbs = [];
  const particles = [];
  const texts = [];
  for (let i = 0; i < MAX_ENEMIES; i += 1) enemies.push({ active: false });
  for (let i = 0; i < MAX_BULLETS; i += 1) bullets.push({ active: false });
  for (let i = 0; i < MAX_EBULLETS; i += 1) ebullets.push({ active: false });
  for (let i = 0; i < MAX_PICKUPS; i += 1) pickups.push({ active: false });
  for (let i = 0; i < MAX_ORBS; i += 1) orbs.push({ active: false });
  for (let i = 0; i < MAX_PARTICLES; i += 1) particles.push({ active: false });
  for (let i = 0; i < MAX_TEXTS; i += 1) texts.push({ active: false });

  const state = {
    player, enemies, bullets, ebullets, pickups, orbs, particles, texts,
    mode: 'arcade', score: 0, best: 0, wave: 1, kills: 0, shotsFired: 0, shotsHit: 0,
    combo: 0, comboTimer: 0, multiplier: 1, timeLeft: 0, elapsed: 0,
    spawnQueue: [], spawnTimer: 0, betweenWaves: false, betweenTimer: 0,
    boss: null, shake: 0, flash: 0, over: false, victory: false, waveTotal: MODES.arcade.waves,
    // The seeded RNG lives on the state so every steer function draws from it:
    // the same seed then gives the same game, screenshots included.
    random,
  };

  function free(list) {
    for (let i = 0; i < list.length; i += 1) if (!list[i].active) return list[i];
    return null;
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const p = free(particles);
      if (!p) return;
      const a = random() * Math.PI * 2;
      const s = speed * (0.3 + random() * 0.7);
      p.active = true;
      p.x = x; p.y = y;
      p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s;
      p.life = 0.4 + random() * 0.5; p.maxLife = p.life;
      p.color = color; p.size = 2 + random() * 3;
    }
  }

  function floatText(x, y, text, color, size) {
    const t = free(texts);
    if (!t) return;
    t.active = true;
    t.x = x; t.y = y; t.vy = -42;
    t.life = 1.1; t.text = text; t.color = color; t.size = size || 16;
  }

  function addScore(base, x, y, risk) {
    const gained = base * state.multiplier * (risk ? 2 : 1);
    state.score += gained;
    floatText(x, y, `+${gained}`, risk ? '#ffd54f' : '#eef4ff', risk ? 20 : 15);
    return gained;
  }

  function spawnEnemy(type, x, y) {
    const def = ENEMIES[type];
    const e = free(enemies);
    if (!e) return null;
    e.active = true;
    e.type = type;
    e.x = x !== undefined ? x : 0;
    e.y = y !== undefined ? y : 0;
    if (x === undefined) {
      const p = edgePoint(random, FIELD.width, FIELD.height, 40);
      e.x = p.x; e.y = p.y;
    }
    e.hull = def.hull; e.maxHull = def.hull;
    e.speed = def.speed; e.radius = def.radius; e.color = def.color;
    e.behavior = def.behavior; e.points = def.points;
    e.timer = 0.8 + random() * 1.2; e.mode = 0; e.wobble = random() * Math.PI * 2;
    e.vx = 0; e.vy = 0; e.spawnTimer = 4; e.flash = 0;
    return e;
  }

  function fireEnemyBullet(x, y, tx, ty, speed) {
    const b = free(ebullets);
    if (!b) return;
    const dx = tx - x;
    const dy = ty - y;
    const d = Math.hypot(dx, dy) || 1;
    b.active = true;
    b.x = x; b.y = y;
    b.vx = (dx / d) * speed; b.vy = (dy / d) * speed;
    b.radius = 5;
  }

  function dropPickup(x, y) {
    if (random() > 0.16) return;
    const p = free(pickups);
    if (!p) return;
    const table = Object.entries(POWERUPS).map(([key, def]) => ({ key, weight: def.weight }));
    p.active = true;
    p.kind = pickWeighted(random, table);
    p.x = x; p.y = y;
    p.vx = (random() - 0.5) * 60; p.vy = (random() - 0.5) * 60;
    p.life = 9;
  }

  function dropOrbs(x, y, count, value) {
    for (let i = 0; i < count; i += 1) {
      const o = free(orbs);
      if (!o) return;
      const a = random() * Math.PI * 2;
      o.active = true;
      o.x = x; o.y = y;
      o.vx = Math.cos(a) * 140; o.vy = Math.sin(a) * 140;
      o.value = value; o.life = 6;
    }
  }

  function buildWaveQueue(wave) {
    const plan = WAVES[(wave - 1) % WAVES.length];
    const scale = 1 + Math.floor((wave - 1) / WAVES.length) * 0.5;
    const queue = [];
    for (const [key, count] of [['motes', 'mote'], ['darters', 'darter'], ['weavers', 'weaver'], ['splitters', 'splitter'], ['spikers', 'spiker']]) {
      const n = Math.round((plan[key] || 0) * scale);
      for (let i = 0; i < n; i += 1) queue.push(count);
    }
    // Shuffle so the wave never arrives in one boring block.
    for (let i = queue.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      const tmp = queue[i]; queue[i] = queue[j]; queue[j] = tmp;
    }
    return { queue, interval: plan.interval, boss: !!plan.boss };
  }

  function startWave(wave) {
    const plan = buildWaveQueue(wave);
    state.spawnQueue = plan.queue;
    state.spawnTimer = 0.8;
    state.betweenWaves = false;
    if (plan.boss) {
      const boss = spawnEnemy('leviathan', FIELD.width / 2, -70);
      state.boss = boss;
      return EVENT_BOSS;
    }
    return 0;
  }

  function reset(mode) {
    player.x = FIELD.width / 2;
    player.y = FIELD.height - 120;
    player.vx = 0; player.vy = 0;
    player.hull = PLAYER.maxHull; player.maxHull = PLAYER.maxHull;
    player.damage = PLAYER.bulletDamage; player.fireInterval = PLAYER.fireInterval;
    player.shots = 1; player.pierce = 0; player.speed = PLAYER.speed;
    player.dashCooldown = PLAYER.dashCooldown; player.magnetRadius = PLAYER.magnetRadius;
    player.fireTimer = 0; player.dashTimer = 0; player.dashLeft = 0; player.invulnerable = 0;
    player.spreadTimer = 0; player.rapidTimer = 0; player.shieldTimer = 0; player.magnetTimer = 0;
    for (const list of [enemies, bullets, ebullets, pickups, orbs, particles, texts]) {
      for (const item of list) item.active = false;
    }
    state.mode = mode;
    state.score = 0; state.wave = 1; state.kills = 0; state.shotsFired = 0; state.shotsHit = 0;
    state.combo = 0; state.comboTimer = 0; state.multiplier = 1;
    state.elapsed = 0; state.boss = null; state.shake = 0; state.flash = 0;
    state.over = false; state.victory = false;
    state.waveTotal = MODES[mode].waves === Infinity ? Infinity : MODES[mode].waves;
    if (mode === 'blitz') {
      state.timeLeft = MODES.blitz.seconds;
      state.spawnQueue = [];
      state.spawnTimer = 1;
    } else {
      state.timeLeft = 0;
      startWave(1);
    }
    return 0;
  }

  /** Apply one of the three between-wave upgrade cards. */
  function applyUpgrade(id) {
    const upgrade = UPGRADES.find((u) => u.id === id);
    if (!upgrade) return;
    upgrade.apply(player);
    floatText(player.x, player.y - 40, upgrade.name, '#69f0ae', 20);
  }

  function hurtPlayer() {
    if (player.invulnerable > 0 || player.dashTimer > 0) return 0;
    if (player.shieldTimer > 0) {
      player.shieldTimer = 0;
      player.invulnerable = 1;
      burst(player.x, player.y, '#40c4ff', 18, 260);
      return EVENT_HIT;
    }
    player.hull -= 1;
    player.invulnerable = PLAYER.invulnerable;
    state.combo = 0; state.multiplier = 1; state.comboTimer = 0;
    state.shake = 14;
    burst(player.x, player.y, '#ff5252', 26, 320);
    if (player.hull <= 0) {
      state.over = true;
      burst(player.x, player.y, '#7ef9e2', 60, 420);
      return EVENT_HIT | EVENT_OVER;
    }
    return EVENT_HIT;
  }

  function killEnemy(e) {
    e.active = false;
    state.kills += 1;
    state.combo += 1;
    state.comboTimer = COMBO_WINDOW;
    state.multiplier = Math.min(COMBO_MAX, 1 + Math.floor(state.combo / 4));
    const risk = dist2(e.x, e.y, player.x, player.y) < RISK_RANGE * RISK_RANGE;
    addScore(e.points, e.x, e.y, risk);
    burst(e.x, e.y, e.color, e.type === 'leviathan' ? 70 : 16, e.type === 'leviathan' ? 480 : 300);
    if (e.type === 'splitter') {
      for (let i = 0; i < 3; i += 1) {
        const m = spawnEnemy('mote', e.x + (random() - 0.5) * 40, e.y + (random() - 0.5) * 40);
        if (m) { m.vx = (random() - 0.5) * 200; m.vy = (random() - 0.5) * 200; }
      }
    }
    if (e.type === 'leviathan') {
      state.boss = null;
      state.shake = 22;
      dropOrbs(e.x, e.y, 12, 10);
      floatText(e.x, e.y - 70, 'LEVIATHAN DOWN  +500', '#ffd54f', 24);
    }
    dropOrbs(e.x, e.y, 2, 5);
    dropPickup(e.x, e.y);
  }

  function firePlayerBullet(angle) {
    const b = free(bullets);
    if (!b) return;
    const px = player.x + Math.cos(angle) * (PLAYER.radius + 6);
    const py = player.y + Math.sin(angle) * (PLAYER.radius + 6);
    b.active = true;
    b.x = px; b.y = py;
    b.vx = Math.cos(angle) * PLAYER.bulletSpeed;
    b.vy = Math.sin(angle) * PLAYER.bulletSpeed;
    b.damage = player.damage;
    b.pierce = player.pierce;
    b.radius = 4;
    state.shotsFired += 1;
  }

  function step(dt, move, aim, firing, dashing) {
    if (state.over || state.victory) return 0;
    let events = 0;
    state.elapsed += dt;

    // Combo decay.
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.combo = 0;
        state.multiplier = 1;
      }
    }

    // Blitz clock.
    if (state.mode === 'blitz') {
      state.timeLeft -= dt;
      if (state.timeLeft <= 0) {
        state.timeLeft = 0;
        state.over = true;
        return EVENT_OVER;
      }
    }

    // --- Player movement: acceleration, then drag; dash overrides. ---
    player.angle = Math.atan2(aim.y - player.y, aim.x - player.x);
    player.fireTimer -= dt;
    player.dashLeft -= dt;
    player.dashTimer -= dt;
    player.invulnerable -= dt;
    player.spreadTimer -= dt;
    player.rapidTimer -= dt;
    player.shieldTimer -= dt;
    player.magnetTimer -= dt;
    if (dashing && player.dashLeft <= 0 && (move.x !== 0 || move.y !== 0)) {
      player.dashLeft = player.dashCooldown;
      player.dashTimer = PLAYER.dashTime;
      player.invulnerable = Math.max(player.invulnerable, PLAYER.dashTime + 0.05);
      burst(player.x, player.y, '#7ef9e2', 10, 180);
    }
    if (player.dashTimer > 0) {
      player.vx = move.x * PLAYER.dashSpeed;
      player.vy = move.y * PLAYER.dashSpeed;
    } else {
      player.vx += move.x * PLAYER.accel * dt;
      player.vy += move.y * PLAYER.accel * dt;
      const drag = Math.exp(-6 * dt);
      player.vx *= drag;
      player.vy *= drag;
      const speed = Math.hypot(player.vx, player.vy);
      if (speed > player.speed) {
        player.vx = (player.vx / speed) * player.speed;
        player.vy = (player.vy / speed) * player.speed;
      }
    }
    player.x = Math.max(PLAYER.radius, Math.min(FIELD.width - PLAYER.radius, player.x + player.vx * dt));
    player.y = Math.max(PLAYER.radius, Math.min(FIELD.height - PLAYER.radius, player.y + player.vy * dt));

    // --- Player fire: spread grows with the spread power-up and twin cannons. ---
    if (firing && player.fireTimer <= 0) {
      const interval = player.rapidTimer > 0 ? player.fireInterval * 0.55 : player.fireInterval;
      player.fireTimer = interval;
      const shots = player.shots + (player.spreadTimer > 0 ? 2 : 0);
      const spread = 0.16;
      for (let i = 0; i < shots; i += 1) {
        const offset = (i - (shots - 1) / 2) * spread;
        firePlayerBullet(player.angle + offset);
      }
    }

    // --- Spawning. ---
    if (state.mode === 'blitz') {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        const scale = 1 + state.elapsed / 60;
        state.spawnTimer = Math.max(0.35, 0.9 - state.elapsed * 0.004);
        const roll = random();
        const type = roll < 0.4 ? 'mote' : roll < 0.65 ? 'darter' : roll < 0.82 ? 'weaver' : roll < 0.93 ? 'splitter' : 'spiker';
        spawnEnemy(type);
        if (scale > 1.6 && random() < 0.3) spawnEnemy('mote');
      }
    } else if (!state.betweenWaves) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0 && state.spawnQueue.length > 0) {
        const plan = WAVES[(state.wave - 1) % WAVES.length];
        state.spawnTimer = plan.interval * (0.85 + random() * 0.3);
        spawnEnemy(state.spawnQueue.shift());
      }
    }

    // --- Enemies steer. ---
    for (const e of enemies) {
      if (!e.active) continue;
      e.flash -= dt;
      if (e.behavior === 'drift') steerDrift(e, player, state, dt);
      else if (e.behavior === 'charge') steerCharge(e, player, state, dt);
      else if (e.behavior === 'strafe') steerStrafe(e, player, state, dt, fireEnemyBullet);
      else if (e.behavior === 'siege') steerSiege(e, player, state, dt, fireEnemyBullet);
      else if (e.behavior === 'boss') {
        steerBoss(e, player, state, dt, fireEnemyBullet, (x, y) => spawnEnemy('mote', x, y));
      }
      // Contact damage.
      if (dist2(e.x, e.y, player.x, player.y) < (e.radius + PLAYER.radius) * (e.radius + PLAYER.radius)) {
        events |= hurtPlayer();
        if (e.type !== 'leviathan') {
          e.hull -= 2;
          if (e.hull <= 0) {
            events |= EVENT_KILL;
            killEnemy(e);
          }
        }
        if (state.over) return events;
      }
    }

    // --- Player bullets. ---
    for (const b of bullets) {
      if (!b.active) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) {
        b.active = false;
        continue;
      }
      for (const e of enemies) {
        if (!e.active) continue;
        const rr = e.radius + b.radius;
        if (dist2(b.x, b.y, e.x, e.y) < rr * rr) {
          e.hull -= b.damage;
          e.flash = 0.08;
          state.shotsHit += 1;
          burst(b.x, b.y, '#ffe082', 4, 160);
          if (e.hull <= 0) {
            events |= EVENT_KILL;
            killEnemy(e);
          }
          if (b.pierce > 0) {
            b.pierce -= 1;
          } else {
            b.active = false;
          }
          break;
        }
      }
    }

    // --- Enemy bullets. ---
    for (const b of ebullets) {
      if (!b.active) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) {
        b.active = false;
        continue;
      }
      const rr = PLAYER.radius + b.radius;
      if (dist2(b.x, b.y, player.x, player.y) < rr * rr) {
        b.active = false;
        events |= hurtPlayer();
        if (state.over) return events;
      }
    }

    // --- Pickups and embers drift toward the player when close. ---
    const magnetR = player.magnetTimer > 0 ? player.magnetRadius * 2.2 : player.magnetRadius;
    for (const p of pickups) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      const d = Math.hypot(player.x - p.x, player.y - p.y) || 1;
      if (d < magnetR) {
        p.x += ((player.x - p.x) / d) * 320 * dt;
        p.y += ((player.y - p.y) / d) * 320 * dt;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      if (d < PLAYER.pickupRadius + 12) {
        p.active = false;
        events |= EVENT_PICKUP;
        applyPickup(p.kind);
      }
    }
    for (const o of orbs) {
      if (!o.active) continue;
      o.life -= dt;
      if (o.life <= 0) { o.active = false; continue; }
      const d = Math.hypot(player.x - o.x, player.y - o.y) || 1;
      if (d < magnetR) {
        o.x += ((player.x - o.x) / d) * 380 * dt;
        o.y += ((player.y - o.y) / d) * 380 * dt;
      } else {
        o.vx *= Math.exp(-2 * dt);
        o.vy *= Math.exp(-2 * dt);
        o.x += o.vx * dt;
        o.y += o.vy * dt;
      }
      if (d < PLAYER.pickupRadius) {
        o.active = false;
        state.score += o.value;
      }
    }

    // --- Particles and floating text age out. ---
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-3 * dt);
      p.vy *= Math.exp(-3 * dt);
    }
    for (const t of texts) {
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) { t.active = false; continue; }
      t.y += t.vy * dt;
    }
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 40);

    // --- Wave cleared? ---
    if (state.mode !== 'blitz' && !state.betweenWaves && state.spawnQueue.length === 0) {
      let alive = false;
      for (const e of enemies) if (e.active) { alive = true; break; }
      if (!alive) {
        events |= EVENT_WAVE_CLEAR;
        state.betweenWaves = true;
        state.betweenTimer = 2.4;
        if (state.wave >= state.waveTotal) {
          state.victory = true;
          return events | EVENT_VICTORY;
        }
      }
    }
    if (state.betweenWaves) {
      state.betweenTimer -= dt;
      if (state.betweenTimer <= 0) {
        state.wave += 1;
        events |= startWave(state.wave);
        if (state.mode !== 'blitz' && state.waveTotal !== Infinity) events |= EVENT_UPGRADE;
      }
    }
    return events;
  }

  function applyPickup(kind) {
    if (kind === 'spread') player.spreadTimer = 10;
    else if (kind === 'rapid') player.rapidTimer = 10;
    else if (kind === 'shield') player.shieldTimer = 12;
    else if (kind === 'magnet') player.magnetTimer = 12;
    else if (kind === 'life') player.hull = Math.min(player.maxHull, player.hull + 1);
    else if (kind === 'bomb') {
      for (const e of enemies) {
        if (!e.active) continue;
        e.hull -= 10;
        if (e.hull <= 0) killEnemy(e);
      }
      for (const b of ebullets) b.active = false;
      state.shake = 18;
      state.flash = 0.25;
    }
    const def = POWERUPS[kind];
    if (def) floatText(player.x, player.y - 34, def.label, def.color, 18);
  }

  return { state, reset, step, applyUpgrade, startWave };
}

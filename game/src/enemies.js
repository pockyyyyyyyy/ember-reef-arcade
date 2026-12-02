// One steering function per enemy behaviour. Each takes the enemy, the player,
// the world state and the step, and moves the enemy (and, for shooters, asks the
// world to fire). Behaviour is pure movement: spawning, damage and death live
// in world.js.
import { FIELD } from './config.js';

function toward(e, tx, ty, speed, dt) {
  const dx = tx - e.x;
  const dy = ty - e.y;
  const d = Math.hypot(dx, dy) || 1;
  e.x += (dx / d) * speed * dt;
  e.y += (dy / d) * speed * dt;
}

/** Motes and splitters drift at the player, wobbling as they go. */
export function steerDrift(e, player, state, dt) {
  e.wobble += dt * 3;
  const speed = e.speed * (1 + 0.15 * Math.sin(e.wobble));
  toward(e, player.x + Math.sin(e.wobble) * 60, player.y + Math.cos(e.wobble * 0.7) * 60, speed, dt);
}

/** Darters hold still, telegraph, then charge in a straight line. */
export function steerCharge(e, player, state, dt) {
  e.timer -= dt;
  if (e.mode === 0) {
    // Aim: hover, tracking the player slowly.
    toward(e, player.x, player.y, e.speed * 0.35, dt);
    if (e.timer <= 0) {
      e.mode = 1;
      e.timer = 0.45;
      const dx = player.x - e.x;
      const dy = player.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      e.vx = (dx / d) * e.speed * 4.2;
      e.vy = (dy / d) * e.speed * 4.2;
    }
  } else if (e.mode === 1) {
    // Telegraph: shake in place.
    e.x += (state.random() - 0.5) * 3;
    e.y += (state.random() - 0.5) * 3;
    if (e.timer <= 0) {
      e.mode = 2;
      e.timer = 0.7;
    }
  } else {
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    if (e.timer <= 0) {
      e.mode = 0;
      e.timer = 0.9 + state.random() * 0.8;
    }
  }
  e.x = Math.max(20, Math.min(FIELD.width - 20, e.x));
  e.y = Math.max(20, Math.min(FIELD.height - 20, e.y));
}

/** Weavers strafe in a sine wave and shoot aimed bolts on a timer. */
export function steerStrafe(e, player, state, dt, fire) {
  e.wobble += dt * 2.2;
  const dir = e.x < FIELD.width / 2 ? 1 : -1;
  e.x += dir * e.speed * 0.6 * dt;
  e.y += Math.sin(e.wobble) * e.speed * 0.9 * dt;
  toward(e, player.x, player.y, e.speed * 0.25, dt);
  e.x = Math.max(24, Math.min(FIELD.width - 24, e.x));
  e.y = Math.max(24, Math.min(FIELD.height - 24, e.y));
  e.timer -= dt;
  if (e.timer <= 0) {
    e.timer = 2.4 + state.random() * 0.8;
    fire(e.x, e.y, player.x, player.y, 260);
  }
}

/** Spikers crawl toward mid-field and fire radial bursts. */
export function steerSiege(e, player, state, dt, fire) {
  const cx = FIELD.width / 2;
  const cy = FIELD.height / 2;
  const d = Math.hypot(cx - e.x, cy - e.y);
  if (d > 160) toward(e, cx, cy, e.speed, dt);
  e.timer -= dt;
  if (e.timer <= 0) {
    e.timer = 3.2;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + e.wobble;
      fire(e.x, e.y, e.x + Math.cos(a) * 100, e.y + Math.sin(a) * 100, 170);
    }
    e.wobble += 0.4;
  }
}

/** The Leviathan: slow pursuit, spiral bullet fans, and it spawns motes. */
export function steerBoss(e, player, state, dt, fire, spawnMote) {
  toward(e, player.x, player.y, e.speed, dt);
  e.wobble += dt;
  e.timer -= dt;
  if (e.timer <= 0) {
    e.timer = 1.6;
    const base = e.wobble * 1.3;
    for (let i = 0; i < 10; i += 1) {
      const a = base + (i / 10) * Math.PI * 2;
      fire(e.x, e.y, e.x + Math.cos(a) * 100, e.y + Math.sin(a) * 100, 200);
    }
  }
  e.spawnTimer -= dt;
  if (e.spawnTimer <= 0) {
    e.spawnTimer = 4;
    spawnMote(e.x + (state.random() - 0.5) * 120, e.y + (state.random() - 0.5) * 120);
  }
  e.x = Math.max(80, Math.min(FIELD.width - 80, e.x));
  e.y = Math.max(80, Math.min(FIELD.height - 80, e.y));
}

// The screenshot scenes behind ?shot=action|title|upgrade|over. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered by a
// simple autopilot (aim at the nearest enemy and fire; drift away from whatever
// is closest while chasing the nearest pickup), so the frame is what a real game
// looks like and the same seed always gives the same frame.
import { FIELD, STEP } from './config.js';
import { EVENT_OVER, EVENT_UPGRADE, EVENT_VICTORY } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_UPGRADE } from './render.js';
import { drawUpgradeOffer } from './upgrades.js';
import { createRandom } from './random.js';

const START_SECONDS = 4;
const ACTION_SECONDS = 10;
const BOSS_SECONDS = 46;
const UPGRADE_LIMIT_SECONDS = 180;
const OVER_LIMIT_SECONDS = 600;
const SAMPLE = STEP;

/** Where the autopilot wants to move: away from the nearest threat, toward pickups. */
function autopilotMove(state, skillful) {
  const p = state.player;
  let mx = 0;
  let my = 0;
  // Flee the nearest enemy or bullet inside the danger radius.
  let nearest = null;
  let nearestD = skillful ? 170 : 90;
  for (const e of state.enemies) {
    if (!e.active) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < nearestD) {
      nearestD = d;
      nearest = e;
    }
  }
  for (const b of state.ebullets) {
    if (!b.active) continue;
    const d = Math.hypot(b.x - p.x, b.y - p.y);
    if (d < nearestD) {
      nearestD = d;
      nearest = b;
    }
  }
  if (nearest) {
    const dx = p.x - nearest.x;
    const dy = p.y - nearest.y;
    const d = Math.hypot(dx, dy) || 1;
    mx += (dx / d) * 1.4;
    my += (dy / d) * 1.4;
  }
  // Chase the nearest pickup or ember.
  let target = null;
  let targetD = 260;
  for (const item of [...state.pickups, ...state.orbs]) {
    if (!item.active) continue;
    const d = Math.hypot(item.x - p.x, item.y - p.y);
    if (d < targetD) {
      targetD = d;
      target = item;
    }
  }
  if (target) {
    mx += ((target.x - p.x) / (targetD || 1)) * 0.7;
    my += ((target.y - p.y) / (targetD || 1)) * 0.7;
  }
  // Drift back toward the centre so the ship never camps a corner.
  mx += ((FIELD.width / 2 - p.x) / FIELD.width) * 0.5;
  my += ((FIELD.height / 2 - p.y) / FIELD.height) * 0.5;
  const len = Math.hypot(mx, my) || 1;
  return { x: mx / len, y: my / len };
}

/** Aim at the nearest enemy, so the ship is always shooting at something. */
function autopilotAim(state) {
  let target = null;
  let best = Infinity;
  for (const e of state.enemies) {
    if (!e.active) continue;
    const d = Math.hypot(e.x - state.player.x, e.y - state.player.y);
    if (d < best) {
      best = d;
      target = e;
    }
  }
  if (!target) return { x: FIELD.width / 2, y: 120 };
  return { x: target.x, y: target.y };
}

/** Play forward for `seconds`, steering with the autopilot; returns the events. */
function playForward(world, seconds, skillful) {
  const state = world.state;
  let events = 0;
  for (let i = 0; i < seconds / SAMPLE; i += 1) {
    const move = autopilotMove(state, skillful);
    const aim = autopilotAim(state);
    // Dash when something is very close and the dash is ready.
    const dashing = skillful && state.player.dashLeft <= 0 && (() => {
      for (const e of state.enemies) {
        if (!e.active) continue;
        if (Math.hypot(e.x - state.player.x, e.y - state.player.y) < 80) return true;
      }
      return false;
    })();
    events |= world.step(SAMPLE, move, aim, true, dashing);
    if (events & EVENT_OVER || events & EVENT_VICTORY) break;
  }
  return events;
}

/**
 * Set `world` to the named scene (action, title, boss or over; any other name is
 * title) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  const state = world.state;
  if (name === 'title') {
    world.reset('arcade');
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, { x: 0, y: 0 }, { x: 640, y: 200 }, false, false);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'boss') {
    // Jump straight to wave 4 (the first boss wave) and fight it out, stopping
    // while the Leviathan is still alive and hurt so the frame shows the boss.
    world.reset('arcade');
    state.wave = 4;
    world.startWave(4);
    for (let second = 0; second < BOSS_SECONDS; second += 1) {
      playForward(world, 1, true);
      const boss = world.state.boss;
      if (!boss || !boss.active || boss.hull <= boss.maxHull * 0.55) break;
      if (world.state.over) break;
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'upgrade') {
    // Play until the first wave clears and the upgrade offer appears.
    world.reset('arcade');
    for (let second = 0; second < UPGRADE_LIMIT_SECONDS; second += 1) {
      const events = playForward(world, 1, true);
      if (events & EVENT_UPGRADE) break;
      if (world.state.over) break;
    }
    const offer = drawUpgradeOffer(createRandom(99));
    return { screen: SCREEN_UPGRADE, best: world.state.score, offer };
  }
  if (name === 'over') {
    // A careless pilot: never dashes, hugs the danger, so the reef catches it.
    world.reset('arcade');
    playForward(world, OVER_LIMIT_SECONDS, false);
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  // action: the busiest frame the scan found (seed 23, wave 8, 10 s in): the
  // Leviathan boss fight with its spiral bullets and a full field of adds.
  world.reset('arcade');
  state.wave = 8;
  world.startWave(8);
  playForward(world, ACTION_SECONDS, true);
  return { screen: SCREEN_PLAY, best: world.state.score };
}

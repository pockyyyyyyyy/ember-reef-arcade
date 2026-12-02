// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between screens: title, mode select,
// play, upgrade, paused, game over and victory. The player picks a mode, clears
// waves, takes one upgrade between waves, and the run ends on victory or death.
//
// ?seed=N fixes the spawn pattern. ?shot=action|title|boss|over (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, MODES, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BOSS, EVENT_HIT, EVENT_KILL, EVENT_OVER, EVENT_PICKUP, EVENT_POWERUP, EVENT_UPGRADE, EVENT_VICTORY, EVENT_WAVE_CLEAR } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { drawUpgradeOffer } from './upgrades.js';
import { createRenderer, SCREEN_MODES, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_UPGRADE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  world.state.best = Math.max(scene.best, readBest());
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, world.state.mode, { best: world.state.best, offer: scene.offer ?? [] });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const random = createRandom(seed ^ 0x9e3779b9);
  let screen = SCREEN_TITLE;
  let mode = 'arcade';
  let best = readBest();
  let offer = [];
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startRun(nextMode) {
    mode = nextMode;
    world.reset(mode);
    offer = [];
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce(`Playing ${MODES[mode].label}. ${world.state.player.hull} hull.`);
  }

  function endRun(won) {
    const state = world.state;
    state.best = best;
    if (state.score > best) {
      best = state.score;
      saveBest(best);
      state.best = best;
    }
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    audio.gameOver();
    announce(won ? `Victory. Score ${state.score}.` : `Game over. Score ${state.score}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      audio.setMuted(!audio.isMuted());
      announce(audio.isMuted() ? 'Muted.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) {
        screen = SCREEN_MODES;
        announce('Choose a mode.');
      }
      return;
    }
    if (screen === SCREEN_MODES) {
      const digit = input.takeDigit();
      const modes = ['arcade', 'blitz', 'endless'];
      if (digit >= 1 && digit <= 3) startRun(modes[digit - 1]);
      else if (actions & ACTION_CONFIRM) {
        // A click on the mode screen: pick by where the mouse is.
        const mx = input.mouse.x;
        startRun(mx < 480 ? 'arcade' : mx < 800 ? 'blitz' : 'endless');
      }
      return;
    }
    if (screen === SCREEN_UPGRADE) {
      const digit = input.takeDigit();
      if (digit >= 1 && digit <= 3 && offer[digit - 1]) {
        world.applyUpgrade(offer[digit - 1].id);
        offer = [];
        screen = SCREEN_PLAY;
        announce('Upgrade taken.');
      } else if (actions & ACTION_CONFIRM) {
        const mx = input.mouse.x;
        const index = mx < 480 ? 0 : mx < 800 ? 1 : 2;
        if (offer[index]) {
          world.applyUpgrade(offer[index].id);
          offer = [];
          screen = SCREEN_PLAY;
          announce('Upgrade taken.');
        }
      }
      return;
    }
    if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      }
      return;
    }
    if (screen === SCREEN_PAUSED) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      } else if (actions & ACTION_RESTART) {
        startRun(mode);
      }
      return;
    }
    if (screen === SCREEN_OVER || screen === SCREEN_WIN) {
      if (actions & ACTION_RESTART) startRun(mode);
      else if (actions & ACTION_CONFIRM) startRun(mode);
      else if (actions & ACTION_PAUSE) {
        screen = SCREEN_TITLE;
        world.reset('arcade');
        announce('Ember Reef. Press Space or click to start.');
      }
    }
  }

  function playSounds(events) {
    if (events & EVENT_KILL) audio.hit();
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_POWERUP) audio.pickup();
    if (events & EVENT_HIT) audio.hurt();
    if (events & EVENT_WAVE_CLEAR) audio.waveClear();
    if (events & EVENT_BOSS) audio.boss();
  }

  function step() {
    if (screen !== SCREEN_PLAY) return;
    const events = world.step(STEP, input.direction(), input.mouse, input.firing(), input.dashing());
    playSounds(events);
    if (events & EVENT_OVER) endRun(false);
    else if (events & EVENT_VICTORY) endRun(true);
    else if (events & EVENT_UPGRADE) {
      offer = drawUpgradeOffer(random);
      screen = SCREEN_UPGRADE;
      announce('Wave clear. Pick an upgrade.');
    } else if (events & EVENT_HIT) {
      const lives = world.state.player.hull;
      announce(lives === 1 ? 'Hit. 1 hull left.' : `Hit. ${lives} hull left.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY || screen === SCREEN_TITLE) {
      while (accumulator >= STEP && (screen === SCREEN_PLAY || screen === SCREEN_TITLE)) {
        if (screen === SCREEN_TITLE) world.step(STEP, { x: 0, y: 0 }, { x: 640, y: 200 }, false, false);
        else step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    world.state.best = best;
    renderer.draw(world.state, screen, mode, { best, offer });
  }

  // Leaving the tab pauses a running game rather than letting enemies close in unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  world.reset('arcade');
  announce('Ember Reef. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

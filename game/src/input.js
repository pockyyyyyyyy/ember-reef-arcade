// Keyboard and mouse, read as state: the world asks what is held each step, and
// the screens take one-shot actions (confirm, pause, restart, mute, upgrade pick).
// Mouse position is reported in playfield coordinates, so aiming never depends on
// the window size.
import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;
export const ACTION_DASH = 16;

const KEY_ACTIONS = {
  Enter: ACTION_CONFIRM,
  Space: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  KeyR: ACTION_RESTART,
  KeyM: ACTION_MUTE,
  ShiftLeft: ACTION_DASH,
  ShiftRight: ACTION_DASH,
};

export function createInput(canvas) {
  const keys = new Set();
  const queue = [];
  const mouse = { x: FIELD.width / 2, y: FIELD.height / 2 - 120, down: false };

  function toField(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const ox = (rect.width - FIELD.width * scale) / 2;
    const oy = (rect.height - FIELD.height * scale) / 2;
    return { x: (clientX - rect.left - ox) / scale, y: (clientY - rect.top - oy) / scale };
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keys.add(event.code);
    const action = KEY_ACTIONS[event.code];
    if (action !== undefined) {
      queue.push(action);
      if (event.code === 'Space') event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (event) => {
    const p = toField(event.clientX, event.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = toField(event.clientX, event.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.down = true;
    queue.push(ACTION_CONFIRM);
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  /** Held movement as a unit vector (-1..1 on each axis). */
  function direction() {
    let x = 0;
    let y = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) {
      const inv = 1 / Math.SQRT2;
      x *= inv;
      y *= inv;
    }
    return { x, y };
  }

  /** One-shot actions since the last call, as a bit mask. */
  function takeActions() {
    let mask = 0;
    while (queue.length > 0) mask |= queue.shift();
    return mask;
  }

  function firing() {
    return mouse.down || keys.has('Space');
  }

  function dashing() {
    return keys.has('ShiftLeft') || keys.has('ShiftRight');
  }

  /** Number keys 1-3, for picking an upgrade card. */
  function takeDigit() {
    if (keys.has('Digit1')) return 1;
    if (keys.has('Digit2')) return 2;
    if (keys.has('Digit3')) return 3;
    return 0;
  }

  return { direction, takeActions, firing, dashing, takeDigit, mouse };
}

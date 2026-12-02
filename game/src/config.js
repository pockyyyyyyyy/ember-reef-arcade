// Ember Reef — every tuning number, colour and wave in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 16,
  speed: 340,
  accel: 2600,
  fireInterval: 0.16,
  bulletSpeed: 720,
  bulletDamage: 1,
  maxHull: 3,
  dashSpeed: 900,
  dashTime: 0.16,
  dashCooldown: 1.1,
  invulnerable: 1.6,
  magnetRadius: 90,
  pickupRadius: 26,
};

export const MODES = {
  arcade: { label: 'ARCADE', waves: 12, bossEvery: 4 },
  blitz: { label: 'BLITZ 90', seconds: 90 },
  endless: { label: 'ENDLESS', waves: Infinity, bossEvery: 5 },
};

/** Enemy types: points, hull, speed, radius, colour, behaviour. */
export const ENEMIES = {
  mote:     { points: 10, hull: 1, speed: 95,  radius: 14, color: '#ff5d8f', behavior: 'drift' },
  darter:   { points: 20, hull: 1, speed: 130, radius: 13, color: '#ffb020', behavior: 'charge' },
  weaver:   { points: 30, hull: 2, speed: 110, radius: 15, color: '#b388ff', behavior: 'strafe' },
  splitter: { points: 25, hull: 2, speed: 80,  radius: 20, color: '#4dd0e1', behavior: 'drift' },
  spiker:   { points: 50, hull: 5, speed: 55,  radius: 24, color: '#ff7043', behavior: 'siege' },
  leviathan:{ points: 500, hull: 80, speed: 42, radius: 64, color: '#e040fb', behavior: 'boss' },
};

/**
 * Arcade wave table: what each wave throws at the player. A wave is done when
 * everything it planned has spawned and been cleared. Boss waves add a Leviathan.
 */
export const WAVES = [
  { motes: 8,  darters: 0, weavers: 0, splitters: 0, spikers: 0, interval: 1.1 },
  { motes: 10, darters: 4, weavers: 0, splitters: 0, spikers: 0, interval: 1.0 },
  { motes: 10, darters: 6, weavers: 3, splitters: 0, spikers: 0, interval: 0.95 },
  { motes: 6,  darters: 6, weavers: 4, splitters: 2, spikers: 0, interval: 0.9, boss: true },
  { motes: 12, darters: 8, weavers: 5, splitters: 3, spikers: 1, interval: 0.85 },
  { motes: 12, darters: 8, weavers: 7, splitters: 4, spikers: 2, interval: 0.8 },
  { motes: 10, darters: 10, weavers: 8, splitters: 5, spikers: 2, interval: 0.75 },
  { motes: 8,  darters: 10, weavers: 9, splitters: 6, spikers: 3, interval: 0.7, boss: true },
  { motes: 14, darters: 12, weavers: 10, splitters: 6, spikers: 3, interval: 0.65 },
  { motes: 14, darters: 12, weavers: 12, splitters: 7, spikers: 4, interval: 0.6 },
  { motes: 12, darters: 14, weavers: 12, splitters: 8, spikers: 4, interval: 0.55 },
  { motes: 10, darters: 14, weavers: 14, splitters: 8, spikers: 5, interval: 0.5, boss: true },
];

/** Power-ups: drop weight, colour, what they do. */
export const POWERUPS = {
  spread: { weight: 3, color: '#ffd54f', label: 'SPREAD SHOT' },
  rapid:  { weight: 3, color: '#69f0ae', label: 'RAPID FIRE' },
  shield: { weight: 2, color: '#40c4ff', label: 'SHIELD' },
  magnet: { weight: 2, color: '#ea80fc', label: 'MAGNET' },
  bomb:   { weight: 1, color: '#ff5252', label: 'NOVA BOMB' },
  life:   { weight: 1, color: '#ff8a80', label: '+1 HULL' },
};

/** Upgrades offered between waves: pick one of three. */
export const UPGRADES = [
  { id: 'damage',  name: 'HEAVY ROUNDS',  desc: '+1 bullet damage',        apply: (p) => { p.damage += 1; } },
  { id: 'rapid',   name: 'OVERCLOCK',     desc: 'Fire 18% faster',         apply: (p) => { p.fireInterval *= 0.82; } },
  { id: 'speed',   name: 'ION THRUSTERS', desc: '+12% move speed',         apply: (p) => { p.speed *= 1.12; } },
  { id: 'hull',    name: 'REINFORCE',     desc: '+1 max hull, repair 1',   apply: (p) => { p.maxHull += 1; p.hull = Math.min(p.maxHull, p.hull + 1); } },
  { id: 'pierce',  name: 'LANCE ROUNDS',  desc: 'Bullets pierce +1 enemy', apply: (p) => { p.pierce += 1; } },
  { id: 'twin',    name: 'TWIN CANNONS',  desc: '+1 bullet per shot',      apply: (p) => { p.shots += 1; } },
  { id: 'magnet',  name: 'TRACTOR WEB',   desc: 'Pickup radius +70%',      apply: (p) => { p.magnetRadius *= 1.7; } },
  { id: 'dash',    name: 'PHASE DASH',    desc: 'Dash recharges 35% faster', apply: (p) => { p.dashCooldown *= 0.65; } },
];

export const COMBO_WINDOW = 2.5;
export const COMBO_MAX = 8;
export const RISK_RANGE = 130;

export const PALETTE = {
  backdrop: '#070b16',
  deep: '#0b1226',
  reef: '#101a33',
  player: '#7ef9e2',
  playerCore: '#e8fff9',
  bullet: '#ffe082',
  enemyBullet: '#ff6e9a',
  text: '#eef4ff',
  muted: '#8b98b8',
  gold: '#ffd54f',
  panel: 'rgba(10, 16, 34, 0.92)',
  panelEdge: '#2a3a63',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'ember-reef.best';

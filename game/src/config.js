// Tumbleforge — every tuning number, colour and material in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Build grid: beams snap to these points; node parts snap to half-cells. */
export const GRID = 40;

/** Gravity, px/s^2, and the verlet damping (1 = no air drag). */
export const GRAVITY = 1400;
export const DAMPING = 0.999;

/** Constraint relaxation passes per step; more passes = stiffer structures. */
export const ITERATIONS = 32;

/** A link snaps when its strain passes its material's breakStrain. */
export const MATERIALS = {
  wood: {
    label: 'Wood Beam', key: '1', cost: 10, mass: 1.0, breakStrain: 0.20,
    color: '#b07a3e', dark: '#7d5426', light: '#d9a05b',
    description: 'Light and cheap. Bends before it breaks.',
  },
  steel: {
    label: 'Steel Beam', key: '2', cost: 25, mass: 1.6, breakStrain: 0.30,
    color: '#8d9aa8', dark: '#5d6b7a', light: '#c3d0dd',
    description: 'Heavy and strong. The backbone of big builds.',
  },
  stone: {
    label: 'Stone Beam', key: '3', cost: 20, mass: 2.6, breakStrain: 0.09,
    color: '#9a938a', dark: '#6e6862', light: '#c4beb4',
    description: 'Very heavy, very stiff — snaps suddenly, no warning.',
  },
  rope: {
    label: 'Rope', key: '4', cost: 8, mass: 0.25, breakStrain: 0.35, tensileOnly: true,
    color: '#c8a25e', dark: '#96742f', light: '#e6c98a',
    description: 'Pulls but never pushes. Great for suspension bridges.',
  },
};

/** Node parts: placed with one click on a grid point or an existing node. */
export const NODE_PARTS = {
  wheel: {
    label: 'Wheel', key: '5', cost: 15, mass: 1.2, radius: 17,
    color: '#2c2f36', dark: '#17191d', light: '#565d68',
    description: 'Rolls along the ground. Two wheels + a beam = a cart.',
  },
  thruster: {
    label: 'Thruster', key: '6', cost: 30, mass: 0.8, radius: 12,
    color: '#e0642f', dark: '#9c3f16', light: '#ff9a5c',
    description: 'Fires upward while testing. Strap it on and fly.',
  },
  balloon: {
    label: 'Balloon', key: '7', cost: 20, mass: 0.2, radius: 15,
    color: '#e5484d', dark: '#a92c31', light: '#ff8a8e',
    description: 'Lifts its node gently. Enough balloons float anything.',
  },
  weight: {
    label: 'Weight', key: '8', cost: 0, mass: 6.0, radius: 16,
    color: '#3d4450', dark: '#23272f', light: '#6b7686',
    description: 'A 200 kg iron block. Drop it on your build to prove it.',
  },
  pin: {
    label: 'Anchor', key: '9', cost: 0, mass: 0, radius: 9,
    color: '#f2c94c', dark: '#a8862a', light: '#ffe08a',
    description: 'Bolts a node to the sky. It cannot move, ever.',
  },
};

/** Toolbar order: beams first, then node parts, then the eraser. */
export const TOOLBAR = [
  { kind: 'beam', material: 'wood' },
  { kind: 'beam', material: 'steel' },
  { kind: 'beam', material: 'stone' },
  { kind: 'beam', material: 'rope' },
  { kind: 'node', part: 'wheel' },
  { kind: 'node', part: 'thruster' },
  { kind: 'node', part: 'balloon' },
  { kind: 'node', part: 'weight' },
  { kind: 'node', part: 'pin' },
  { kind: 'erase' },
];

/** Longest beam the editor allows, in grid cells. */
export const MAX_BEAM_CELLS = 4;

/** The test cart: two motor wheels joined by a steel beam, spawned by the Gap challenge. */
export const CART = { wheelGap: 64, drive: 620, topSpeed: 320 };

/** Thrust and lift accelerations, px/s^2, applied while testing. */
export const THRUST = 2600;
export const LIFT = 1750;

/** How far a node may be dragged off its grid point before the editor snaps it back. */
export const SNAP_RADIUS = 26;

export const PALETTE = {
  skyTop: '#2b3a55',
  skyMid: '#4a5d7e',
  skyLow: '#8a7a5e',
  sun: '#ffd98a',
  ground: '#5d4a33',
  groundTop: '#7d9b57',
  groundDark: '#3e2f1f',
  panel: '#20242e',
  panelEdge: '#3a4152',
  text: '#f2ede3',
  muted: '#a8a294',
  accent: '#f2c94c',
  danger: '#e5534b',
  ok: '#7dc383',
  toolbar: '#232833',
  ghost: '#ffffff',
};

/** System font stack only — no webfont is ever fetched. */
export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export const BEST_KEY = 'tumbleforge.best';

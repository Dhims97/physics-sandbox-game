// Tumbleforge screenshot scenes behind ?shot=cover|build|flight|result|title.
// Each one builds with the same parts.js placements a player uses, then plays the
// real physics forward a fixed number of steps, so the frame is what a real game
// looks like — and the same seed always gives the same frame. The renderer draws
// the full game (toolbar, goal card, score) over every scene.
import { STEP } from './config.js';
import { stepPhysics, spawnParticles } from './physics.js';
import { buildCost, buildPartCount, placeBeamPart, placeNodePart } from './parts.js';
import {
  CHALLENGES, createGoalTracker, setupChallengeTerrain,
  spawnLoadWeight, spawnTestCart, celebrate, scoreForResult, starsForWin,
} from './goals.js';

function clearScene(world) {
  world.nodes.length = 0;
  world.links.length = 0;
  world.particles.length = 0;
  world.breaks = 0;
  world.time = 0;
  world.testing = false;
  world.shake = 0;
  world.maxStrain = 0;
}

function stepN(world, seconds) {
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i += 1) stepPhysics(world);
}

/**
 * A truss bridge over the canyon. The steel deck sits one grid line above the
 * ground (y=600) with gentle ramps up from both cliffs, so the test cart can
 * roll on — and the steel truss HANGS BELOW the deck, out of the cart's way:
 * a post or diagonal standing in the road stops the cart cold, so the road
 * itself is nothing but deck beams. Deck nodes sit on the 40 px grid.
 */
function buildTrussBridge(world, { deck = 'steel', truss = 'steel', diagonals = true } = {}) {
  const deckY = 600;
  const chordY = 640;
  // Ramps: gentle, one grid line of rise over three grid lines of run.
  placeBeamPart(world, 360, 640, 480, deckY, 'steel');
  placeBeamPart(world, 820, deckY, 960, 640, 'steel');
  // Deck.
  for (let x = 480; x < 820; x += 40) placeBeamPart(world, x, deckY, x + 40, deckY, deck);
  // Hanging chord below the deck.
  for (let x = 520; x < 780; x += 40) placeBeamPart(world, x, chordY, x + 40, chordY, truss);
  // Verticals and diagonals between deck and hanging chord: triangles carry the load.
  for (let x = 520; x <= 780; x += 40) placeBeamPart(world, x, deckY, x, chordY, truss);
  if (diagonals) {
    for (let x = 520; x < 760; x += 40) {
      placeBeamPart(world, x, deckY, x + 40, chordY, truss);
      placeBeamPart(world, x + 40, deckY, x, chordY, truss);
    }
  }
  // Anchor pins where the hanging chord meets the cliffs, below the road —
  // and at the deck ends and ramp feet: without anchors the feet slide outward
  // under the bridge's own weight and the whole span spreads and falls.
  placeNodePart(world, 520, chordY, 'pin');
  placeNodePart(world, 780, chordY, 'pin');
  placeNodePart(world, 480, deckY, 'pin');
  placeNodePart(world, 820, deckY, 'pin');
  placeNodePart(world, 360, 640, 'pin');
  placeNodePart(world, 960, 640, 'pin');
}

/** A tall tower of wood and steel at x, from the ground up `levels` high. */
function buildTower(world, x, levels, { allWood = false } = {}) {
  const baseY = 640;
  for (let level = 0; level < levels; level += 1) {
    const y0 = baseY - level * 40;
    const y1 = y0 - 40;
    const mat = allWood ? 'wood' : (level < 2 ? 'steel' : 'wood');
    placeBeamPart(world, x - 40, y0, x + 40, y0, mat);
    placeBeamPart(world, x - 40, y1, x + 40, y1, mat);
    placeBeamPart(world, x - 40, y0, x - 40, y1, mat);
    placeBeamPart(world, x + 40, y0, x + 40, y1, mat);
    placeBeamPart(world, x - 40, y0, x + 40, y1, mat);
    placeBeamPart(world, x + 40, y0, x - 40, y1, mat);
  }
  return { topY: baseY - levels * 40 };
}

/**
 * A little flying machine: a wood frame on two wheels, one balloon on every
 * frame node, and a plain basket node hanging below — four balloons lifting
 * against one plain node, so the whole machine hovers in place instead of
 * rising away or falling down.
 */
function buildFlyer(world, cx, cy) {
  placeBeamPart(world, cx - 40, cy, cx + 40, cy, 'wood');
  placeBeamPart(world, cx - 40, cy, cx, cy - 40, 'wood');
  placeBeamPart(world, cx + 40, cy, cx, cy - 40, 'wood');
  placeBeamPart(world, cx, cy - 40, cx, cy - 80, 'wood');
  placeBeamPart(world, cx - 40, cy, cx, cy + 40, 'wood');
  placeBeamPart(world, cx + 40, cy, cx, cy + 40, 'wood');
  placeNodePart(world, cx - 40, cy, 'wheel');
  placeNodePart(world, cx + 40, cy, 'wheel');
  placeNodePart(world, cx - 40, cy, 'balloon');
  placeNodePart(world, cx + 40, cy, 'balloon');
  placeNodePart(world, cx, cy - 40, 'balloon');
  placeNodePart(world, cx, cy - 80, 'balloon');
}

/** ?step=N overrides a scene's play-forward seconds (probe only; default per scene). */
function stepParam(fallback) {
  const v = Number.parseFloat(new URLSearchParams(window.location.search).get('step') ?? '');
  return Number.isFinite(v) && v > 0 ? v : fallback;
}

function stageTitle(world) {
  setupChallengeTerrain(world, 'gap');
  buildTrussBridge(world);
  buildFlyer(world, 300, 520);
  spawnTestCart(world, CHALLENGES.gap);
  world.testing = true;
  return { screen: 'title', challenge: CHALLENGES.gap, tracker: createGoalTracker('gap'), result: null, score: 0, best: 0 };
}

function stageCover(world) {
  setupChallengeTerrain(world, 'gap');
  buildTrussBridge(world);
  buildFlyer(world, 300, 520);
  buildTower(world, 1180, 5);
  const cart = spawnTestCart(world, CHALLENGES.gap);
  world.testing = true;
  // Drive the cart onto the bridge, then freeze the moment mid-crossing.
  stepN(world, stepParam(2.0));
  // One truss diagonal snaps under the load; two deck beams glow with strain.
  const diagonals = world.links.filter((l) => !l.broken && l.material === 'steel'
    && Math.abs(l.a.y - l.b.y) > 20 && l.a.x > 520 && l.a.x < 760);
  if (diagonals[2]) {
    diagonals[2].broken = true;
    world.breaks += 1;
    const mx = (diagonals[2].a.x + diagonals[2].b.x) / 2;
    const my = (diagonals[2].a.y + diagonals[2].b.y) / 2;
    spawnParticles(world, mx, my, 16, '#8d9aa8', 280, 0.8, 4);
  }
  const steelLinks = world.links.filter((l) => !l.broken && l.material === 'steel');
  if (steelLinks[2]) steelLinks[2].strain = 0.26;
  if (steelLinks[5]) steelLinks[5].strain = 0.22;
  spawnParticles(world, 640, 620, 12, '#cbb98f', 90, 1.1, 5);
  spawnParticles(world, cart[0].x, 620, 8, '#cbb98f', 70, 0.9, 4);
  const tracker = createGoalTracker('gap');
  tracker.cartX = Math.max(0, ...cart.filter((n) => n.wheel).map((n) => n.x));
  return { screen: 'test', challenge: CHALLENGES.gap, tracker, result: null, score: 0, best: 0 };
}

function stageBuild(world, editor) {
  setupChallengeTerrain(world, 'gap');
  // A half-finished bridge: ramp and deck done to mid-canyon, hanging truss started.
  placeBeamPart(world, 360, 640, 480, 600, 'steel');
  for (let x = 480; x < 640; x += 40) placeBeamPart(world, x, 600, x + 40, 600, 'steel');
  for (let x = 520; x < 640; x += 40) placeBeamPart(world, x, 640, x + 40, 640, 'steel');
  placeBeamPart(world, 520, 600, 520, 640, 'steel');
  placeBeamPart(world, 560, 600, 560, 640, 'steel');
  placeBeamPart(world, 520, 600, 560, 640, 'steel');
  placeBeamPart(world, 640, 600, 640, 640, 'rope');
  placeNodePart(world, 520, 640, 'pin');
  buildFlyer(world, 980, 520);
  buildTower(world, 120, 3);
  // The ghost beam the player is about to place: steel deck, next span.
  editor.selectTool(1); // steel beam
  editor.dragging = true;
  editor.dragStart = { x: 640, y: 600 };
  editor.dragEnd = { x: 680, y: 600 };
  editor.hover = { x: 680, y: 600 };
  return { screen: 'build', challenge: CHALLENGES.gap, tracker: createGoalTracker('gap'), result: null, score: 0, best: 0 };
}

function stageFlight(world) {
  setupChallengeTerrain(world, 'tower');
  buildTower(world, 640, 10, { allWood: true });
  buildTower(world, 420, 4);
  // Saw through the base: the whole left leg of the bottom two levels is already
  // snapped when the weight lands, so the tower leans left and folds.
  const baseLinks = world.links.filter((l) => !l.broken
    && Math.min(l.a.x, l.b.x) <= 620 && Math.min(l.a.y, l.b.y) >= 560);
  for (const link of baseLinks.slice(0, 4)) {
    link.broken = true;
    world.breaks += 1;
    spawnParticles(world, (link.a.x + link.b.x) / 2, (link.a.y + link.b.y) / 2, 12, '#b07a3e', 260, 0.8, 4);
  }
  const weight = spawnLoadWeight(world, CHALLENGES.tower);
  weight.x = 640;
  weight.y = 120;
  weight.px = 640;
  weight.py = 120;
  world.testing = true;
  // The weight smashes the tower top while the sawn base gives way: it folds sideways.
  stepN(world, stepParam(3.0));
  spawnParticles(world, 640, 420, 30, '#b07a3e', 320, 1.2, 5);
  spawnParticles(world, 640, 560, 20, '#cbb98f', 160, 1.4, 6);
  const tracker = createGoalTracker('tower');
  tracker.maxHeight = 440;
  return { screen: 'test', challenge: CHALLENGES.tower, tracker, result: null, score: 0, best: 0 };
}

function stageResult(world) {
  setupChallengeTerrain(world, 'gap');
  buildTrussBridge(world);
  buildFlyer(world, 300, 520);
  const cart = spawnTestCart(world, CHALLENGES.gap);
  world.testing = true;
  stepN(world, stepParam(3.3)); // the cart rolls all the way across and just past the flag
  world.testing = false;
  celebrate(world, 1060, 560);
  celebrate(world, 640, 480);
  const tracker = createGoalTracker('gap');
  tracker.won = true;
  tracker.elapsed = 3.3;
  tracker.cartX = Math.max(0, ...cart.filter((n) => n.wheel).map((n) => n.x));
  const partCount = buildPartCount(world);
  const cost = buildCost(world);
  const earned = scoreForResult(tracker, partCount, world.breaks);
  const result = {
    won: true, stars: starsForWin(tracker, partCount), score: earned, partCount, cost,
    breaks: world.breaks, time: 3.3, message: 'The cart made it across!',
  };
  return { screen: 'result', challenge: CHALLENGES.gap, tracker, result, score: earned, best: earned };
}

/**
 * Set `world` to the named scene (title, cover, build, flight or result) and
 * return the screen to draw over it, the challenge, the tracker and any result.
 */
export function stageShot(name, world, editor) {
  clearScene(world);
  if (name === 'cover') return stageCover(world);
  if (name === 'build') return stageBuild(world, editor);
  if (name === 'flight') return stageFlight(world);
  if (name === 'result') return stageResult(world);
  return stageTitle(world);
}

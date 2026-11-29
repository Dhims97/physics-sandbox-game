// Tumbleforge boot and the one loop: input is read every frame, the world advances
// in fixed 1/60 s steps, and the renderer paints what is there. The game moves
// between four screens: title, build, test and result.
//
// ?seed=N fixes the random pattern. ?shot=cover|build|flight|result (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { addPhysicsLink, addPhysicsNode, createPhysicsLink, createPhysicsNode, createPhysicsWorld, stepPhysics, thrusterFlame } from './physics.js';
import { createEditor, TOOLBAR_Y } from './build.js';
import { buildCost, buildPartCount } from './parts.js';
import { createAudioEngine } from './audio.js';
import {
  CHALLENGES, challengeList, checkGoalProgress, createGoalTracker,
  scoreForResult, setupChallengeTerrain, spawnLoadWeight, spawnTestCart, starsForWin,
  celebrate,
} from './goals.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

// Seeded random so a screenshot seed always stages the same scene.
let seedState = seed >>> 0;
Math.random = (() => {
  const original = Math.random;
  return () => {
    if (shot) {
      seedState = (seedState * 1664525 + 1013904223) >>> 0;
      return seedState / 4294967296;
    }
    return original();
  };
})();

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const audio = createAudioEngine();
const world = createPhysicsWorld();
const editor = createEditor(world, audio);

let screen = 'title';
let challenge = CHALLENGES.free;
let tracker = createGoalTracker('free');
let result = null;
let score = 0;
let best = readBest();
let buildSnapshot = null; // the build as it was when TEST was pressed
let spawned = []; // challenge entities added for a test (cart, load weight)
let engineHumAt = 0;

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
    // Storage can be off: the best score then lasts this visit only.
  }
}

function announce(message) {
  status.textContent = message;
}

function newWorldFor(challengeId) {
  world.nodes.length = 0;
  world.links.length = 0;
  world.particles.length = 0;
  world.breaks = 0;
  world.time = 0;
  world.testing = false;
  world.shake = 0;
  challenge = setupChallengeTerrain(world, challengeId);
  tracker = createGoalTracker(challengeId);
  result = null;
  spawned = [];
}

function snapshotBuild() {
  const nodes = world.nodes.map((n) => ({
    x: n.x, y: n.y, mass: n.mass, radius: n.radius, kind: n.kind,
    pinned: n.pinned, wheel: n.wheel, thruster: n.thruster, balloon: n.balloon, weight: n.weight,
  }));
  const indexOf = new Map(world.nodes.map((n, i) => [n, i]));
  const links = world.links
    .filter((l) => !l.broken)
    .map((l) => ({ a: indexOf.get(l.a), b: indexOf.get(l.b), material: l.material }))
    .filter((l) => l.a !== undefined && l.b !== undefined);
  return { nodes, links };
}

function restoreBuild(snap) {
  if (!snap) return;
  world.nodes.length = 0;
  world.links.length = 0;
  // Rebuild through the same constructors the editor uses.
  const made = snap.nodes.map((s) => {
    const n = createPhysicsNode(s.x, s.y, s.mass, s.radius, s.kind);
    n.pinned = s.pinned; n.wheel = s.wheel; n.thruster = s.thruster;
    n.balloon = s.balloon; n.weight = s.weight;
    return addPhysicsNode(world, n);
  });
  for (const l of snap.links) {
    if (made[l.a] && made[l.b]) addPhysicsLink(world, createPhysicsLink(made[l.a], made[l.b], l.material));
  }
  world.particles.length = 0;
  world.breaks = 0;
  world.time = 0;
  world.testing = false;
  world.shake = 0;
}

function startBuilding(challengeId = challenge.id) {
  newWorldFor(challengeId);
  screen = 'build';
  announce(`${challenge.name}. Build with the mouse, then press Space to test.`);
}

function startTest() {
  if (world.nodes.length === 0 && challenge.id !== 'gap') {
    announce('Build something first — drag a beam from the toolbar.');
    return;
  }
  buildSnapshot = snapshotBuild();
  world.time = 0;
  world.breaks = 0;
  world.testing = true;
  tracker = createGoalTracker(challenge.id);
  spawned = [];
  if (challenge.id === 'gap') spawned = spawnTestCart(world, challenge);
  if (challenge.id === 'load') spawned = [spawnLoadWeight(world, challenge)];
  screen = 'test';
  audio.unlock();
  announce(`Testing ${challenge.name}.`);
}

function finishTest(outcome, message) {
  world.testing = false;
  const partCount = buildPartCount(world);
  const cost = buildCost(world);
  const won = outcome === 'won';
  const stars = won ? starsForWin(tracker, partCount) : 0;
  const earned = scoreForResult(tracker, partCount, world.breaks);
  if (won) {
    score = earned;
    if (earned > best) { best = earned; saveBest(best); }
    const cx = world.nodes.filter((n) => n.cart).reduce((m, n) => Math.max(m, n.x), 640);
    celebrate(world, cx, 520);
    audio.win();
  } else {
    audio.lose();
  }
  result = {
    won, stars, score: earned, partCount, cost,
    breaks: world.breaks, time: world.time, message: message || tracker.message,
  };
  screen = 'result';
  announce(result.message + ` Score ${earned}.`);
}

function stopTestManual() {
  finishTest('lost', 'Test stopped. Rebuild and try again.');
}

function runShot(name) {
  const staged = stageShot(name, world, editor);
  screen = staged.screen;
  challenge = staged.challenge;
  tracker = staged.tracker;
  result = staged.result;
  score = staged.score ?? 0;
  best = staged.best ?? 0;
  let painted = 0;
  function paint() {
    renderer.draw(view());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function view() {
  return {
    world, screen, challenge, tracker, editor, result,
    score, best, soundOn: audio.isEnabled(),
    partCount: buildPartCount(world),
    cost: buildCost(world),
    time: performance.now() / 1000,
    shotLabel: shot ? ({ cover: 'TUMBLEFORGE — bridge under test, cart crossing', build: 'TUMBLEFORGE — build mode', flight: 'TUMBLEFORGE — tower mid-collapse', result: 'TUMBLEFORGE — challenge complete' })[shot] ?? null : null,
  };
}

function handlePhysicsEvents(events) {
  if (screen !== 'test') return; // the title demo stays silent
  for (const ev of events) {
    if (ev.type === 'break') audio.breakSnap(ev.power);
    else if (ev.type === 'impact') audio.thud(ev.power);
  }
  if (world.maxStrain > 0.1) audio.creak(Math.min(1, world.maxStrain / 0.25));
}

function runGame() {
  // Title screen: a living demo build runs behind the title.
  newWorldFor('gap');
  stageShot('title', world, editor);
  screen = 'title';

  let accumulator = 0;
  let last = performance.now();

  function step() {
    const events = stepPhysics(world);
    handlePhysicsEvents(events);
    if (screen === 'title') {
      // The demo cart eventually drives off the far cliff: stage a fresh demo.
      const cart = world.nodes.filter((n) => n.cart);
      if ((cart.length > 0 && cart.every((n) => n.x > 1150)) || world.time > 40) {
        stageShot('title', world, editor);
      }
    }
    if (screen === 'test') {
      // Thruster flames while testing.
      for (const node of world.nodes) {
        if (node.thruster && !node.dead) thrusterFlame(world, node);
      }
      const outcome = checkGoalProgress(world, tracker);
      if (outcome === 'won') finishTest('won', tracker.message);
      else if (outcome === 'lost') finishTest('lost', tracker.message);
      if (world.nodes.some((n) => n.motor) && performance.now() - engineHumAt > 900) {
        engineHumAt = performance.now();
        audio.engine();
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    if (screen === 'title' || screen === 'test') {
      while (accumulator >= STEP && (screen === 'title' || screen === 'test')) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(view());
  }

  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    audio.unlock();
    const p = renderer.toLogical(event.clientX, event.clientY);
    if (screen === 'title') {
      startBuilding('free');
      return;
    }
    if (screen === 'result') {
      const action = renderer.hitResultButton(p.x, p.y);
      if (action === 'rebuild') {
        restoreBuild(buildSnapshot);
        screen = 'build';
        announce('Back to building — improve it and test again.');
      } else if (action === 'next') {
        const list = challengeList();
        const next = list[(list.findIndex((c) => c.id === challenge.id) + 1) % list.length];
        startBuilding(next.id);
      } else if (action === 'free') {
        startBuilding('free');
      }
      return;
    }
    const top = renderer.hitTopBar(p.x, p.y);
    if (top) {
      if (top.action === 'mode') { audio.uiClick(); startBuilding(top.id); }
      else if (top.action === 'test') {
        if (screen === 'build') startTest();
        else if (screen === 'test') stopTestManual();
      } else if (top.action === 'sound') {
        audio.setEnabled(!audio.isEnabled());
        audio.uiClick();
      }
      return;
    }
    if (p.y >= TOOLBAR_Y) {
      const tb = renderer.hitToolbarButton(p.x, p.y);
      if (tb === 'undo') { editor.undo(); return; }
      if (tb === 'clear') { editor.clearBuild(); return; }
      if (editor.toolbarClick(p.x, p.y)) return;
    }
    if (screen === 'build') editor.pointerDown(p.x, p.y, event.button);
  });

  canvas.addEventListener('pointermove', (event) => {
    if (screen !== 'build') return;
    const p = renderer.toLogical(event.clientX, event.clientY);
    editor.pointerMove(p.x, p.y);
  });

  canvas.addEventListener('pointerup', (event) => {
    if (screen !== 'build') return;
    const p = renderer.toLogical(event.clientX, event.clientY);
    editor.pointerUp(p.x, p.y);
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    audio.unlock();
    if (event.code === 'Space') {
      event.preventDefault();
      if (screen === 'title') startBuilding('free');
      else if (screen === 'build') startTest();
      else if (screen === 'test') stopTestManual();
      else if (screen === 'result') {
        restoreBuild(buildSnapshot);
        screen = 'build';
      }
      return;
    }
    if (screen !== 'build') return;
    if (event.ctrlKey && (event.key === 'z' || event.key === 'Z')) {
      event.preventDefault();
      editor.undo();
      return;
    }
    if (event.key >= '0' && event.key <= '9') editor.toolFromKey(event.key);
    if (event.key === 'Escape') screen = 'title';
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'test') stopTestManual();
  });

  announce('Tumbleforge. Press Space or click to start building.');
  requestAnimationFrame(frame);
}

// Exposed for the local verification harness (Playwright): the live game state.
window.__game = {
  get screen() { return screen; },
  get challenge() { return challenge; },
  get world() { return world; },
  get editor() { return editor; },
  get tracker() { return tracker; },
  get result() { return result; },
  startBuilding, startTest, stopTestManual,
};

if (shot) runShot(shot);
else runGame();

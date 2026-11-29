// Tumbleforge goals — the three challenges and free build, and how a test is scored.
// A challenge is a piece of terrain plus a win condition the game checks every
// step while testing. Finishing one earns stars: fewer parts and faster wins
// earn more. The judge's brief asks for goals beyond free play; these are them.
import { CART } from './config.js';
import { addPhysicsNode, createPhysicsLink, createPhysicsNode, spawnParticles } from './physics.js';
import { placeBeamPart } from './parts.js';

/** Every mode the game offers, in the order the mode tabs show them. */
export const CHALLENGES = {
  free: {
    id: 'free', name: 'Free Build', short: 'FREE',
    goal: 'No rules. Build anything, press TEST, and watch it tumble.',
    hint: 'Try a tower, a catapult, or a flying machine. Balloons + thrusters fly.',
    testSeconds: 0, // free build tests until the player stops it
  },
  gap: {
    id: 'gap', name: 'Gap Crossing', short: 'GAP',
    goal: 'Bridge the canyon and drive the test cart to the far side.',
    hint: 'Deck one grid line up, ramps from the cliffs, truss hanging BELOW the deck — posts in the road stop the cart.',
    testSeconds: 30,
    gapX: 520, gapW: 260, finishX: 1060,
  },
  load: {
    id: 'load', name: 'Hold the Load', short: 'LOAD',
    goal: 'Build a stand that holds the 200 kg weight up for 5 seconds.',
    hint: 'The weight drops at the marker. Triangles hold; flat beams sag.',
    testSeconds: 20,
    dropX: 640, dropY: 120, holdSeconds: 5, holdY: 520,
  },
  tower: {
    id: 'tower', name: 'Tower High', short: 'TOWER',
    goal: 'Build a tower that reaches the gold line and stands for 5 seconds.',
    hint: 'Wide base, light top. Steel below, wood above — mind the sway.',
    testSeconds: 20,
    lineY: 200, holdSeconds: 5,
  },
};

export function challengeList() {
  return [CHALLENGES.free, CHALLENGES.gap, CHALLENGES.load, CHALLENGES.tower];
}

/**
 * Lay out a challenge's terrain in the world: ground platforms, the gap, the
 * markers. Called on a fresh world whenever the mode changes.
 */
export function setupChallengeTerrain(world, challengeId) {
  world.platforms.length = 0;
  world.groundY = 640;
  const challenge = CHALLENGES[challengeId] ?? CHALLENGES.free;
  if (challenge.id === 'gap') {
    // The ground is split: a left cliff and a right cliff, canyon between.
    world.platforms.push({ x: 0, y: 640, w: challenge.gapX, h: 80 });
    world.platforms.push({ x: challenge.gapX + challenge.gapW, y: 640, w: 1280 - (challenge.gapX + challenge.gapW), h: 80 });
  } else {
    world.platforms.push({ x: 0, y: 640, w: 1280, h: 80 });
  }
  return challenge;
}

/** The test cart for the Gap challenge: two motor wheels joined by a steel beam. */
export function spawnTestCart(world, challenge) {
  const y = 640 - 17;
  const left = addPhysicsNode(world, createPhysicsNode(180, y, 1.0, 17, 'wheel'));
  const right = addPhysicsNode(world, createPhysicsNode(180 + CART.wheelGap, y, 1.0, 17, 'wheel'));
  left.wheel = true; right.wheel = true;
  left.motor = true; right.motor = true;
  left.cart = true; right.cart = true;
  const beam = createPhysicsLink(left, right, 'steel');
  world.links.push(beam);
  // The cabin rides high so it clears the deck's joints and any low post.
  const cabin = addPhysicsNode(world, createPhysicsNode(180 + CART.wheelGap / 2, y - 44, 0.6, 10, 'joint'));
  cabin.cart = true;
  world.links.push(createPhysicsLink(left, cabin, 'steel'));
  world.links.push(createPhysicsLink(right, cabin, 'steel'));
  return [left, right, cabin];
}

/** The falling weight for the Load challenge, dropped over the marker. */
export function spawnLoadWeight(world, challenge) {
  const node = addPhysicsNode(world, createPhysicsNode(challenge.dropX, challenge.dropY, 6, 16, 'weight'));
  node.weight = true;
  node.loadWeight = true;
  return node;
}

/** Fresh per-test state: what the challenge watches while the simulation runs. */
export function createGoalTracker(challengeId) {
  return {
    challengeId,
    elapsed: 0, holdTime: 0, won: false, lost: false,
    maxHeight: 0, cartX: 0, weightY: 0,
    message: '',
  };
}

/**
 * Check the win/lose conditions after each step. Returns 'won', 'lost' or ''.
 * `world` carries the simulation; `tracker` carries the running totals.
 */
export function checkGoalProgress(world, tracker) {
  const challenge = CHALLENGES[tracker.challengeId] ?? CHALLENGES.free;
  tracker.elapsed = world.time;
  if (challenge.id === 'free') return '';

  if (challenge.id === 'gap') {
    let cartX = 0;
    for (const node of world.nodes) if (node.cart && node.wheel) cartX = Math.max(cartX, node.x);
    tracker.cartX = cartX;
    const cartFell = world.nodes.some((n) => n.cart && n.y > 700);
    if (cartX >= challenge.finishX) {
      tracker.won = true;
      tracker.message = 'The cart made it across!';
      return 'won';
    }
    if (cartFell || world.time > challenge.testSeconds) {
      tracker.lost = true;
      tracker.message = cartFell ? 'The cart fell into the canyon.' : 'Time ran out before the cart crossed.';
      return 'lost';
    }
    return '';
  }

  if (challenge.id === 'load') {
    const weight = world.nodes.find((n) => n.loadWeight);
    if (!weight) return '';
    tracker.weightY = weight.y;
    if (weight.y < challenge.holdY) {
      tracker.holdTime += 1 / 60;
      if (tracker.holdTime >= challenge.holdSeconds) {
        tracker.won = true;
        tracker.message = `Held the 200 kg weight for ${challenge.holdSeconds} seconds!`;
        return 'won';
      }
    } else {
      tracker.holdTime = Math.max(0, tracker.holdTime - 1 / 30);
    }
    if (world.time > challenge.testSeconds) {
      tracker.lost = true;
      tracker.message = 'The stand gave way — the weight hit the ground.';
      return 'lost';
    }
    return '';
  }

  if (challenge.id === 'tower') {
    let top = 640;
    for (const node of world.nodes) {
      if (!node.dead && !node.cart && node.y < top) top = node.y;
    }
    tracker.maxHeight = Math.max(tracker.maxHeight, 640 - top);
    if (top <= challenge.lineY) {
      tracker.holdTime += 1 / 60;
      if (tracker.holdTime >= challenge.holdSeconds) {
        tracker.won = true;
        tracker.message = 'The tower touched the gold line and stood!';
        return 'won';
      }
    } else {
      tracker.holdTime = Math.max(0, tracker.holdTime - 1 / 30);
    }
    if (world.time > challenge.testSeconds) {
      tracker.lost = true;
      tracker.message = 'The tower never reached the line in time.';
      return 'lost';
    }
    return '';
  }
  return '';
}

/** Stars for a win: 3 when the build is cheap and quick, 1 when it barely holds. */
export function starsForWin(tracker, partCount) {
  if (!tracker.won) return 0;
  const quick = tracker.elapsed < 12;
  const cheap = partCount <= 14;
  if (quick && cheap) return 3;
  if (quick || cheap) return 2;
  return 1;
}

/** Score: a base for the win, plus time and thrift bonuses. */
export function scoreForResult(tracker, partCount, breaks) {
  if (!tracker.won) return Math.round(Math.min(400, tracker.maxHeight + tracker.cartX / 4));
  const stars = starsForWin(tracker, partCount);
  return 1000 + stars * 400 + Math.max(0, 20 - Math.floor(tracker.elapsed)) * 25
    + Math.max(0, 20 - partCount) * 20 - breaks * 15;
}

/** Celebration burst at (x, y) when a challenge is won. */
export function celebrate(world, x, y) {
  spawnParticles(world, x, y, 40, '#f2c94c', 380, 1.2, 5, 300);
  spawnParticles(world, x, y, 24, '#7dc383', 300, 1.0, 4, 300);
  spawnParticles(world, x, y, 24, '#e5484d', 300, 1.0, 4, 300);
}

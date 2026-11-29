// Tumbleforge physics — a small verlet point-mass engine written for this game.
// Nodes are points with mass; links are distance constraints between two nodes.
// Each step: integrate (gravity + thrust + lift), relax the constraints several
// times, collide with the ground and platforms, then check every link's strain:
// a link past its material's break strain snaps, with a report the game turns
// into dust, sound and shake. Nothing here comes from a library.
import { DAMPING, GRAVITY, ITERATIONS, LIFT, MATERIALS, STEP, THRUST } from './config.js';

/** One simulated point: position, previous position, mass and what is attached to it. */
export function createPhysicsNode(x, y, mass, radius, kind = 'joint') {
  return {
    x, y, px: x, py: y, mass, radius, kind,
    pinned: false, motor: false, thruster: false, balloon: false,
    wheel: false, weight: false, dead: false,
  };
}

/** One distance constraint between two nodes, made of a named material. */
export function createPhysicsLink(a, b, material) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return {
    a, b, material,
    rest: Math.hypot(dx, dy),
    strain: 0, broken: false,
    tensileOnly: Boolean(MATERIALS[material]?.tensileOnly),
  };
}

/** The world: nodes, links, terrain, particles, and the running totals the HUD shows. */
export function createPhysicsWorld() {
  return {
    nodes: [], links: [], particles: [],
    platforms: [], // {x, y, w, h} solid rectangles, drawn as ground
    groundY: 640,
    testing: false, time: 0,
    breaks: 0, maxStrain: 0, shake: 0,
    events: [], // {type: 'break'|'impact'|'land', x, y, power} consumed by the game each step
  };
}

export function addPhysicsNode(world, node) {
  world.nodes.push(node);
  return node;
}

export function addPhysicsLink(world, link) {
  world.links.push(link);
  return link;
}

/** Remove a node and every link touching it. Returns true when something went away. */
export function removePhysicsNode(world, node) {
  const at = world.nodes.indexOf(node);
  if (at === -1) return false;
  world.nodes.splice(at, 1);
  for (let i = world.links.length - 1; i >= 0; i -= 1) {
    if (world.links[i].a === node || world.links[i].b === node) world.links.splice(i, 1);
  }
  return true;
}

export function removePhysicsLink(world, link) {
  const at = world.links.indexOf(link);
  if (at === -1) return false;
  world.links.splice(at, 1);
  return true;
}

export function spawnParticles(world, x, y, count, color, speed, life, size, gravity = 500) {
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.7);
    world.particles.push({
      x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - speed * 0.25,
      life: life * (0.5 + Math.random() * 0.5), maxLife: life, size: size * (0.6 + Math.random() * 0.8),
      color, gravity,
    });
  }
  if (world.particles.length > 600) world.particles.splice(0, world.particles.length - 600);
}

function groundAt(world, x) {
  for (const plat of world.platforms) {
    if (x >= plat.x && x < plat.x + plat.w) return plat.y;
  }
  return null; // over the canyon: nothing to land on
}

function collidePointWithGround(world, p) {
  const floor = groundAt(world, p.x);
  if (floor !== null && p.y + p.radius > floor) {
    const impact = p.y - p.py; // positive when falling fast (y grows downward)
    p.y = floor - p.radius;
    if (impact > 260 && world.testing) {
      world.events.push({ type: 'impact', x: p.x, y: floor, power: Math.min(1, impact / 900) });
      world.shake = Math.max(world.shake, Math.min(9, impact / 90));
    }
  }
  for (const plat of world.platforms) {
    if (p.x + p.radius > plat.x && p.x - p.radius < plat.x + plat.w
      && p.y + p.radius > plat.y && p.y - p.radius < plat.y + plat.h) {
      // Push out along the smallest penetration axis.
      const pushTop = (p.y + p.radius) - plat.y;
      const pushBottom = (plat.y + plat.h) - (p.y - p.radius);
      const pushLeft = (p.x + p.radius) - plat.x;
      const pushRight = (plat.x + plat.w) - (p.x - p.radius);
      const min = Math.min(pushTop, pushBottom, pushLeft, pushRight);
      if (min === pushTop) {
        const impact = p.y - p.py;
        p.y = plat.y - p.radius;
        if (impact > 260 && world.testing) {
          world.events.push({ type: 'impact', x: p.x, y: plat.y, power: Math.min(1, impact / 900) });
        }
      } else if (min === pushBottom) p.y = plat.y + plat.h + p.radius;
      else if (min === pushLeft) p.x = plat.x - p.radius;
      else p.x = plat.x + plat.w + p.radius;
    }
  }
  if (p.x < p.radius) p.x = p.radius;
  if (p.x > 1280 - p.radius) p.x = 1280 - p.radius;
  if (p.y < p.radius) p.y = p.radius;
}

/** One fixed simulation step. Returns the step's events (breaks, impacts). */
export function stepPhysics(world, dt = STEP) {
  world.events.length = 0;
  const dt2 = dt * dt;
  world.time += dt;

  // 1. Integrate every free node: verlet with gravity, thrust, lift and motor drive.
  for (const p of world.nodes) {
    if (p.dead || p.pinned) continue;
    let ax = 0;
    let ay = GRAVITY;
    if (world.testing) {
      if (p.thruster) ay -= THRUST;
      if (p.balloon) ay -= LIFT;
      if (p.motor) {
        const vx = (p.x - p.px) / dt;
        if (vx < 320) ax += 620; // the test cart drives right, up to its top speed
      }
    }
    let nx = p.x + (p.x - p.px) * DAMPING + ax * dt2;
    let ny = p.y + (p.y - p.py) * DAMPING + ay * dt2;
    // Clamp the step's displacement: a snapping link must never catapult a node.
    const dx = nx - p.x;
    const dy = ny - p.y;
    const d = Math.hypot(dx, dy);
    const MAX_MOVE = 30;
    if (d > MAX_MOVE) {
      nx = p.x + (dx / d) * MAX_MOVE;
      ny = p.y + (dy / d) * MAX_MOVE;
    }
    p.px = p.x; p.py = p.y;
    p.x = nx; p.y = ny;
  }

  // 2. Relax the constraints, several passes so structures read as stiff.
  for (let pass = 0; pass < ITERATIONS; pass += 1) {
    for (const link of world.links) {
      if (link.broken) continue;
      const a = link.a; const b = link.b;
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const diff = (dist - link.rest) / dist;
      if (link.tensileOnly && diff < 0) continue; // rope goes slack, it never pushes
      const wa = a.pinned ? 0 : 1 / Math.max(0.01, a.mass);
      const wb = b.pinned ? 0 : 1 / Math.max(0.01, b.mass);
      const sum = wa + wb;
      if (sum === 0) continue;
      const fa = (wa / sum) * diff;
      const fb = (wb / sum) * diff;
      a.x += dx * fa; a.y += dy * fa;
      b.x -= dx * fb; b.y -= dy * fb;
    }
    // Node-node push-apart so wheels and weights do not sink through each other.
    for (let i = 0; i < world.nodes.length; i += 1) {
      const a = world.nodes[i];
      if (a.dead) continue;
      for (let j = i + 1; j < world.nodes.length; j += 1) {
        const b = world.nodes[j];
        if (b.dead) continue;
        const minDist = a.radius + b.radius;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0.01 && d2 < minDist * minDist) {
          const dist = Math.sqrt(d2);
          const overlap = minDist - dist;
          const ux = dx / dist;
          const uy = dy / dist;
          const wa = a.pinned ? 0 : 1 / Math.max(0.01, a.mass);
          const wb = b.pinned ? 0 : 1 / Math.max(0.01, b.mass);
          const sum = wa + wb || 1;
          a.x -= ux * overlap * (wa / sum);
          a.y -= uy * overlap * (wa / sum);
          b.x += ux * overlap * (wb / sum);
          b.y += uy * overlap * (wb / sum);
        }
      }
    }
  }

  // 3. Collide with the ground, the platforms and the walls.
  for (const p of world.nodes) {
    if (!p.dead && !p.pinned) collidePointWithGround(world, p);
  }

  // 3b. Collide nodes with links: wheels roll on beams, weights rest on structures.
  // A node never collides with a link attached to itself.
  for (const p of world.nodes) {
    if (p.dead || p.pinned) continue;
    for (const link of world.links) {
      if (link.broken || link.a === p || link.b === p) continue;
      const ax = link.a.x; const ay = link.a.y;
      const bx = link.b.x; const by = link.b.y;
      const dx = bx - ax; const dy = by - ay;
      const len2 = dx * dx + dy * dy || 1;
      let t = ((p.x - ax) * dx + (p.y - ay) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const cx = ax + dx * t;
      const cy = ay + dy * t;
      const nx = p.x - cx;
      const ny = p.y - cy;
      const dist = Math.hypot(nx, ny);
      const minDist = p.radius + 6; // beam half-width
      if (dist < minDist && dist > 0.001) {
        const push = minDist - dist;
        const ux = nx / dist;
        const uy = ny / dist;
        p.x += ux * push;
        p.y += uy * push;
        // Remove the velocity into the surface (wheels bounce a little).
        const vx = p.x - p.px;
        const vy = p.y - p.py;
        const vn = vx * ux + vy * uy;
        if (vn < 0) {
          const rest = p.wheel ? 0.25 : 0;
          p.px = p.x - (vx - ux * vn * (1 + rest));
          p.py = p.y - (vy - uy * vn * (1 + rest));
        }
        if (world.testing && vn < -260) {
          world.events.push({ type: 'impact', x: p.x, y: p.y, power: Math.min(1, -vn / 900) });
        }
      }
    }
  }

  // 4. Measure strain; snap links past their material's limit.
  world.maxStrain = 0;
  for (const link of world.links) {
    if (link.broken) continue;
    const dx = link.b.x - link.a.x;
    const dy = link.b.y - link.a.y;
    const len = Math.hypot(dx, dy);
    const strain = Math.abs(len - link.rest) / link.rest;
    link.strain = strain;
    if (strain > world.maxStrain) world.maxStrain = strain;
    const limit = MATERIALS[link.material]?.breakStrain ?? 0.2;
    if (world.testing && strain > limit) {
      link.broken = true;
      world.breaks += 1;
      const mx = (link.a.x + link.b.x) / 2;
      const my = (link.a.y + link.b.y) / 2;
      world.events.push({ type: 'break', x: mx, y: my, power: Math.min(1, strain * 2), material: link.material });
      spawnParticles(world, mx, my, 14, MATERIALS[link.material]?.color ?? '#fff', 260, 0.7, 4);
      world.shake = Math.max(world.shake, 6);
    }
  }

  // 5. Particles drift and fade.
  for (let i = world.particles.length - 1; i >= 0; i -= 1) {
    const pt = world.particles[i];
    pt.life -= dt;
    if (pt.life <= 0) { world.particles.splice(i, 1); continue; }
    pt.vy += pt.gravity * dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vx *= 0.99;
  }
  world.shake = Math.max(0, world.shake - dt * 26);
  return world.events;
}

/** A thruster's flame particles, spawned by the renderer while testing. */
export function thrusterFlame(world, node) {
  spawnParticles(world, node.x, node.y + node.radius, 2, '#ff9a3c', 120, 0.35, 5, -300);
  spawnParticles(world, node.x, node.y + node.radius, 1, '#ffd98a', 80, 0.25, 3, -300);
}

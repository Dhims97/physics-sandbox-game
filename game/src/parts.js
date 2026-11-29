// Tumbleforge parts — what the toolbar builds, and how a mouse gesture becomes
// physics. Beams are links between two grid points (nodes are created where none
// exist yet); node parts attach to a single point. Every placement returns what
// it made, so the editor, the autopilot and the screenshot stager share one path.
import { GRID, MATERIALS, MAX_BEAM_CELLS, NODE_PARTS } from './config.js';
import { addPhysicsLink, addPhysicsNode, createPhysicsLink, createPhysicsNode, removePhysicsLink, removePhysicsNode } from './physics.js';

/** The grid point nearest (x, y), clamped to the build area (down to the ground line). */
export function snapToGrid(x, y) {
  return {
    x: Math.max(GRID, Math.min(1280 - GRID, Math.round(x / GRID) * GRID)),
    y: Math.max(GRID, Math.min(640, Math.round(y / GRID) * GRID)),
  };
}

/** The node at (x, y) within `radius`, or null. Joints and part nodes both count. */
export function findPhysicsNodeAt(world, x, y, radius = 26) {
  let best = null;
  let bestDist = radius;
  for (const node of world.nodes) {
    if (node.dead) continue;
    const d = Math.hypot(node.x - x, node.y - y);
    if (d < bestDist) { bestDist = d; best = node; }
  }
  return best;
}

/** The link whose midpoint is near (x, y), or null — for the eraser. */
export function findPhysicsLinkAt(world, x, y, radius = 14) {
  let best = null;
  let bestDist = radius;
  for (const link of world.links) {
    if (link.broken) continue;
    const mx = (link.a.x + link.b.x) / 2;
    const my = (link.a.y + link.b.y) / 2;
    const d = Math.hypot(mx - x, my - y);
    if (d < bestDist) { bestDist = d; best = link; }
  }
  return best;
}

function nodeAtGridPoint(world, gx, gy) {
  for (const node of world.nodes) {
    if (!node.dead && Math.abs(node.x - gx) < 1 && Math.abs(node.y - gy) < 1) return node;
  }
  return null;
}

/** Get the node at a grid point, creating a plain joint there when there is none. */
export function ensureGridNode(world, gx, gy) {
  return nodeAtGridPoint(world, gx, gy) ?? addPhysicsNode(world, createPhysicsNode(gx, gy, 1, 7, 'joint'));
}

/**
 * Place a beam of `material` between two grid points. Returns the link, or null
 * when the drag is too short, too long, or a link already joins those nodes.
 */
export function placeBeamPart(world, fromX, fromY, toX, toY, material) {
  const a = snapToGrid(fromX, fromY);
  const b = snapToGrid(toX, toY);
  const cells = Math.hypot(b.x - a.x, b.y - a.y) / GRID;
  if (cells < 0.9 || cells > MAX_BEAM_CELLS) return null;
  const nodeA = ensureGridNode(world, a.x, a.y);
  const nodeB = ensureGridNode(world, b.x, b.y);
  for (const link of world.links) {
    if (!link.broken && ((link.a === nodeA && link.b === nodeB) || (link.a === nodeB && link.b === nodeA))) return null;
  }
  const mass = MATERIALS[material].mass;
  nodeA.mass = Math.max(nodeA.mass, mass);
  nodeB.mass = Math.max(nodeB.mass, mass);
  return addPhysicsLink(world, createPhysicsLink(nodeA, nodeB, material));
}

/**
 * Place a node part at (x, y): on an existing node when one is near (attaching to
 * it), otherwise on a fresh node snapped to the grid. Returns the node, or null
 * when a pin is asked for on empty sky.
 */
export function placeNodePart(world, x, y, part) {
  const def = NODE_PARTS[part];
  if (!def) return null;
  let node = findPhysicsNodeAt(world, x, y, 26);
  if (!node) {
    if (part === 'pin') return null; // a pin bolts something down — it needs a node
    const g = snapToGrid(x, y);
    node = addPhysicsNode(world, createPhysicsNode(g.x, g.y, def.mass, def.radius, part));
  }
  if (part === 'wheel') {
    node.wheel = true; node.radius = Math.max(node.radius, def.radius); node.mass = Math.max(node.mass, def.mass); node.kind = 'wheel';
  } else if (part === 'thruster') {
    node.thruster = true; node.mass = Math.max(node.mass, def.mass); node.kind = node.kind === 'joint' ? 'thruster' : node.kind;
  } else if (part === 'balloon') {
    node.balloon = true; node.mass = Math.max(node.mass, def.mass); node.kind = node.kind === 'joint' ? 'balloon' : node.kind;
  } else if (part === 'weight') {
    node.weight = true; node.radius = Math.max(node.radius, def.radius); node.mass = Math.max(node.mass, def.mass); node.kind = 'weight';
  } else if (part === 'pin') {
    node.pinned = true; node.kind = 'pin';
  }
  return node;
}

/** Erase whatever is under the cursor: a node (and its links) first, else a link. */
export function erasePartAt(world, x, y) {
  const node = findPhysicsNodeAt(world, x, y, 22);
  if (node) return removePhysicsNode(world, node);
  const link = findPhysicsLinkAt(world, x, y, 14);
  if (link) return removePhysicsLink(world, link);
  return false;
}

/** How much the build has cost so far, in the parts the toolbar charges. */
export function buildCost(world) {
  let cost = 0;
  for (const link of world.links) {
    if (!link.broken) cost += MATERIALS[link.material]?.cost ?? 0;
  }
  for (const node of world.nodes) {
    if (node.dead || node.cart || node.loadWeight) continue; // the test cart and load weight are not the player's build
    if (node.wheel) cost += NODE_PARTS.wheel.cost;
    if (node.thruster) cost += NODE_PARTS.thruster.cost;
    if (node.balloon) cost += NODE_PARTS.balloon.cost;
  }
  return cost;
}

/** Count of placed parts, for the HUD and the results panel. */
export function buildPartCount(world) {
  let count = world.links.filter((l) => !l.broken).length;
  for (const node of world.nodes) {
    if (node.dead || node.cart || node.loadWeight) continue;
    if (node.wheel || node.thruster || node.balloon || node.weight) count += 1;
  }
  return count;
}

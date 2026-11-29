// Tumbleforge editor — the build mode: toolbar selection, mouse placement, snap,
// undo and clear. The editor owns no drawing except the ghost preview the
// renderer asks for; it turns pointer gestures into parts.js placements.
import { TOOLBAR } from './config.js';
import { erasePartAt, findPhysicsNodeAt, placeBeamPart, placeNodePart, snapToGrid } from './parts.js';
import { addPhysicsLink, addPhysicsNode, createPhysicsLink, createPhysicsNode } from './physics.js';

/** The toolbar is a strip along the bottom of the screen; the editor knows its hit boxes. */
export const TOOLBAR_Y = 644;
export const TOOLBAR_H = 68;
export const TOPBAR_H = 52;

function toolAt(x, y) {
  if (y < TOOLBAR_Y || y > TOOLBAR_Y + TOOLBAR_H) return null;
  const slotW = 100;
  const startX = 12;
  const index = Math.floor((x - startX) / slotW);
  if (index < 0 || index >= TOOLBAR.length) return null;
  return { tool: TOOLBAR[index], index };
}

export function createEditor(world, audio) {
  const editor = {
    tool: TOOLBAR[0],
    toolIndex: 0,
    hover: { x: 640, y: 300 },
    dragging: false,
    dragStart: null,
    dragEnd: null,
    erasing: false,
    undoStack: [],
  };

  function snapshot() {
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

  function restore(snap) {
    world.nodes.length = 0;
    world.links.length = 0;
    const made = snap.nodes.map((s) => {
      const n = createPhysicsNode(s.x, s.y, s.mass, s.radius, s.kind);
      n.pinned = s.pinned; n.wheel = s.wheel; n.thruster = s.thruster;
      n.balloon = s.balloon; n.weight = s.weight;
      return addPhysicsNode(world, n);
    });
    for (const l of snap.links) {
      if (made[l.a] && made[l.b]) addPhysicsLink(world, createPhysicsLink(made[l.a], made[l.b], l.material));
    }
  }

  function pushUndo() {
    editor.undoStack.push(snapshot());
    if (editor.undoStack.length > 30) editor.undoStack.shift();
  }

  editor.selectTool = (index) => {
    if (index < 0 || index >= TOOLBAR.length) return;
    editor.toolIndex = index;
    editor.tool = TOOLBAR[index];
    editor.dragging = false;
    audio.uiClick();
  };

  editor.toolFromKey = (key) => {
    const index = TOOLBAR.findIndex((t) => {
      if (t.kind === 'erase') return key === '0';
      if (t.kind === 'beam') return ({ wood: '1', steel: '2', stone: '3', rope: '4' })[t.material] === key;
      return ({ wheel: '5', thruster: '6', balloon: '7', weight: '8', pin: '9' })[t.part] === key;
    });
    if (index !== -1) editor.selectTool(index);
  };

  editor.toolbarClick = (x, y) => {
    const hit = toolAt(x, y);
    if (hit) { editor.selectTool(hit.index); return true; }
    return false;
  };

  editor.undo = () => {
    const snap = editor.undoStack.pop();
    if (!snap) return;
    restore(snap);
    audio.uiClick();
  };

  editor.clearBuild = () => {
    if (world.nodes.length === 0) return;
    pushUndo();
    world.nodes.length = 0;
    world.links.length = 0;
    audio.uiClick();
  };

  editor.pointerDown = (x, y, button = 0) => {
    if (button === 2) { // right mouse drags the eraser, whatever the tool is
      editor.erasing = true;
      pushUndo();
      erasePartAt(world, x, y);
      return;
    }
    const t = editor.tool;
    if (t.kind === 'erase') {
      editor.erasing = true;
      pushUndo();
      erasePartAt(world, x, y);
      return;
    }
    if (t.kind === 'beam') {
      editor.dragging = true;
      editor.dragStart = snapToGrid(x, y);
      editor.dragEnd = { ...editor.dragStart };
      return;
    }
    // Node part: one click, one part.
    pushUndo();
    const before = world.nodes.length + world.links.length;
    const node = placeNodePart(world, x, y, t.part);
    if (node && world.nodes.length + world.links.length >= before) audio.place();
    else editor.undoStack.pop(); // nothing changed; do not spend an undo step
  };

  editor.pointerMove = (x, y) => {
    editor.hover = { x, y };
    if (editor.dragging) editor.dragEnd = snapToGrid(x, y);
    if (editor.erasing) erasePartAt(world, x, y);
  };

  editor.pointerUp = (x, y) => {
    if (editor.dragging) {
      editor.dragging = false;
      const from = editor.dragStart;
      const to = snapToGrid(x, y);
      pushUndo();
      const link = placeBeamPart(world, from.x, from.y, to.x, to.y, editor.tool.material);
      if (link) audio.place();
      else editor.undoStack.pop();
      editor.dragStart = null;
      editor.dragEnd = null;
    }
    editor.erasing = false;
  };

  /** The node the cursor is over, for the hover highlight. */
  editor.hoveredNode = () => findPhysicsNodeAt(world, editor.hover.x, editor.hover.y, 22);

  /** Where a beam drag would land, for the ghost preview. */
  editor.ghostBeam = () => {
    if (!editor.dragging || !editor.dragStart || !editor.dragEnd) return null;
    return { from: editor.dragStart, to: editor.dragEnd };
  };

  return editor;
}

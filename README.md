# Tumbleforge — a physics sandbox

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Dhims97/physics-sandbox-game/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Dhims97/physics-sandbox-game/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

Build bridges, towers and flying machines from beams, ropes, wheels, thrusters
and balloons — then press TEST and watch real physics decide whether your
creation stands, flies, or tumbles into the canyon.

An original game: hand-written verlet physics engine, procedural art, and
synthesized WebAudio sound. No libraries, no network requests, no copied
assets.

## How to play

1. Pick a part from the toolbar (keys 1–9, 0) or click a mode tab
   (FREE / GAP / LOAD / TOWER) at the top.
2. **Beams** (wood, steel, stone, rope): drag from one grid point to another.
   **Node parts** (wheel, thruster, balloon, weight, anchor pin): click to place.
   Right-click (or the eraser) removes parts. Ctrl+Z undoes.
3. Press **Space** (or the TEST button) to run the simulation. Beams glow red
   as they strain and snap when they are overloaded.
4. After a test, REBUILD to improve your design, or take the next challenge.

## The parts

| Part | What it does |
| --- | --- |
| Wood beam | Light and cheap. Bends before it breaks. |
| Steel beam | Heavy and strong. The backbone of big builds. |
| Stone beam | Very heavy, very stiff — snaps suddenly, no warning. |
| Rope | Pulls but never pushes. Great for suspension bridges. |
| Wheel | Rolls along the ground. Two wheels + a beam = a cart. |
| Thruster | Fires upward while testing. Strap it on and fly. |
| Balloon | Lifts its node gently. Enough balloons float anything. |
| Test weight | A 200 kg iron block. Drop it on your build to prove it. |
| Anchor pin | Bolts a node to the sky. It cannot move, ever. |

## The challenges

- **Free Build** — no rules. Build anything, test it, watch it tumble.
- **Gap Crossing** — bridge the canyon and drive the test cart to the far side.
  Tip: deck one grid line up, ramps from the cliffs, truss hanging *below*
  the deck — posts standing in the road stop the cart.
- **Hold the Load** — build a stand that holds the 200 kg weight up for
  5 seconds. Triangles hold; flat beams sag.
- **Tower High** — build a tower that reaches the gold line and stands for
  5 seconds. Wide base, light top — and mind the sway.

A win earns 1–3 stars and a score: faster wins and cheaper builds score more.

## Controls

- Mouse: build (drag beams, click parts), click buttons and tabs.
- Keys 1–9, 0: pick a toolbar part. Space: test / stop. Ctrl+Z: undo.
  Right mouse button: erase while dragging.

## Running it

No build step. Serve `game/` with any static server (for example
`node serve.ts`, then open http://localhost:8080) and play in desktop Chrome.

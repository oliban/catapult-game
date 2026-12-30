# Gorge Kings

Two kings, one gorge, a great many rocks. A real-time physics duel: you and a rival each have a town, a king and a
hinged catapult. Drop a boulder on the short end of the arm to throw whatever is in the cradle. First king to fall loses.

## Run

    npm install
    npm start        # http://localhost:5391

No build step: plain ES modules, Canvas 2D, Rapier 2D physics, synthesized Web Audio (no asset files).

    npm test         # headless physics checks

## Play

- Your town is on the left. Anything loose can be dragged with the mouse.
- Lift a boulder above the short end of the arm (nearest the gorge) and let go. The dotted arc shows where the shot
  will land before you drop: higher drop, longer shot; closer to the pivot, longer still.
- Your squire reloads the cradle with rocks. Put a powder keg, a half block or a second rock in yourself for variety.
- A red ring warns where the enemy's shot will land. Broken walls are resupplied with blocks: rebuild between shots.
- Scroll zooms, drag the sky to pan, F fits the view, P pauses, M mutes, N switches the music off, Q/E rotate.

Modes: 10-level campaign (stars for fast wins with a healthy king), skirmish with a setup screen, two players on one
mouse (14-second turns), sandbox.

## Layout

- `src/sim.js` physics world: towns, forts, catapults, damage, explosions, exact shot look-ahead (a snapshot of the
  world stepped forward)
- `src/ai.js` the enemy gunner and the squire; both play through the same physical hand as the player
- `src/main.js` game flow, input, camera, effects and drawing
- `src/audio.js` synthesized sound effects and music
- `src/levels.js` campaign, AI skill levels, sky palettes
- `tools/release.sh` freezes the current commit as a playtest build at `http://localhost:5392/vN/`

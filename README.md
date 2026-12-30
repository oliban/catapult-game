# Kingfall

A siege across a gorge: load your trebuchet, swing it, knock the enemy castle down and topple their king.

```sh
npm install
npm run dev      # then open the printed URL (port 5188 by default)
npm test         # headless physics and rules tests
```

- **Campaign:** 45 sieges in three acts with three-star scoring.
- **Conquest:** an endless march through random castles, spoils and a high score.
- Supply balloons over the gorge drop bonus ammunition when shot.
- **Duel** the computer (three difficulties) or a friend, after fortifying your castle. Against the computer you can also play **Blitz**: no turns, fire whenever you're reloaded.
- **Workshop:** build anything, then knock it down.
- Five projectiles, each with a mid-flight trick (click or Space while it flies).

## Frozen playtest versions

`node tools/release.mjs "what changed"` builds the current commit into `releases/vN` (never overwritten) and tags it `kingfall-vN`.
`node tools/serve-releases.mjs` serves them at http://localhost:5200/vN/.

When a king falls, the deciding blow is replayed in slow motion before the verdict (click, Space or Esc to skip).

The campaign has three ranks, chosen on the map. **Knight** (default): from the second siege the enemy shoots back, no single shot can take more than 60% of a king's health, ammunition is tighter and the aiming arc is short. **Warlord** is harsher, and hides the trace of your last shot; **Squire** is the gentle version.

## The trebuchet

Hold to tumble rocks into the counterweight, let go to swing the arm, click to loose the sling. Loose early and the stone goes high; late and it goes flat; too late and it hammers your own doorstep. The main menu can swap back to a drag-to-aim slingshot.

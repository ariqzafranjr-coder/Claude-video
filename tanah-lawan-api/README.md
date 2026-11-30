# Tanah Lawan Api

A 60 s vertical (1080 x 1920, 30 fps) stickman fight, made with HyperFrames. Earth (black, green
scarf) against Fire (red, flaming hands and feet) in a sandstone ring; whoever lands outside the
line loses. Fire wins.

- `index.html` - root composition: the fight scene plus every sound clip.
- `compositions/fight.html` - one canvas, drawn each frame by `window.TLA.render(ctx, t)`.
- `assets/js/core.js` helpers, camera, easing; `world.js` sky, ground, pillars, pebbles, fire, dust;
  `rig.js` stickman rig (IK, scarf, flames); `story.js` choreography, events and the nine shots.
- `tools/make_sfx.py` - synthesises `assets/sfx/*.mp3` and writes the `<audio>` clips into `index.html`.
- `SPEC.md` - the brief; `REVIEW.md` - what was checked.

```bash
python3 tools/make_sfx.py                     # needs numpy, scipy, ffmpeg
npx hyperframes check
npx hyperframes render -q draft -o renders/preview-draft.mp4
npx hyperframes render -q delivery -o renders/tanah-lawan-api.mp4
```

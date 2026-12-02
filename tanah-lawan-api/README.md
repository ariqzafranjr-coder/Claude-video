# Tanah Lawan Api

Elemental Wars, episode 1. A 60 s vertical (1080 x 1920, 30 fps) stickman fight, made with HyperFrames. Earth (black, green
scarf) against Fire (red, flaming hands and feet) in a sandstone ring; whoever lands outside the
line loses. Fire wins. The last two seconds tease the next challenger, Lightning, without a word.

- `index.html` - root composition: the fight scene plus every sound clip.
- `compositions/fight.html` - one canvas, drawn each frame by `window.TLA.render(ctx, t)`.
- `assets/js/core.js` helpers, camera, easing; `world.js` sky, ground, pillars, pebbles, fire, dust;
  `rig.js` stickman rig (IK, scarf, flames); `story.js` choreography, events and the nine shots.
- `tools/make_sfx.py` - synthesises `assets/sfx/*.mp3` and writes the `<audio>` clips into `index.html`.
- `tools/make_textures.py` - bakes the seamless fire and dust noise tiles in Blender (`assets/tex/*.png`).
- `tools/master.py` - two-pass loudness to -16 LUFS / -1.5 dBTP on a render, picture copied untouched.
- `SPEC.md` - the brief; `REVIEW.md` - what was checked.

```bash
python3 tools/make_textures.py                # needs Blender's bpy (pip install bpy), or: blender -b -P tools/make_textures.py
python3 tools/make_sfx.py                     # needs numpy, scipy, ffmpeg
npx hyperframes check
npx hyperframes render -q delivery -o renders/raw-delivery.mp4
python3 tools/master.py renders/raw-delivery.mp4 renders/elemental-wars-ep01.mp4
```

# Review - episode 1, finished pass

Render: `renders/elemental-wars-ep01.mp4` - 1080 x 1920, 30 fps, 1800 frames, 60.000 s, H.264 (HyperFrames
`-q delivery`) + AAC 48 kHz 192k, mastered with `tools/master.py`. Renders are not committed (`renders/` is ignored).

## What this pass fixed (the open items from preview 1)
- **S1 fighters small:** S1 is now two angles. S1a (0-2 s) holds Tanah close while the pebbles lift around him;
  S1b (2-5 s) holds Api close for the clench and ignition, then cranes up and back to the high wide over the
  whole ring, so the ring rule is still established before S2. Fighters go from about 150 px to about 800 px tall.
- **S4 fighters small:** the tracking camera moved from 5.7 m to 4.1 m and lowered; Api is about 40% bigger and
  the pillars now rise past the top of the frame. S8's closing wide (49.3-54 s) was pushed in the same way.
- **S3 quiet stretch (13.5-16.5 s):** Api answers the wall with two fireball jabs (14.88 / 15.12 s) that splash
  on it and leave scorch marks that sink with it; as the wall goes down (now 15.4-16.4 s) two stones rise beside
  Tanah and he hurls them, one hand then the other; Api swats the first in a burst of chips, sparks and fire
  (16.28 s) and ducks the second (16.42 s). Each beat has its own sound.
- **Flat fire and dust:** `tools/make_textures.py` bakes two seamless 4D-noise tiles in Blender 5.3 (Cycles,
  sampled on a torus so they repeat with no seam). The canvas thresholds them into flat comic tones: fire gets
  dark-red tongues and hot licks that climb through the orange body; dust and smoke get lit and shaded billows
  with a dot screen in the deepest shadow, an ink rim, and are now opaque (94%) as the spec asked. Impacts throw
  inked spark streaks. Texture scale follows the size of each mass.
- **Loudness:** -16.0 LUFS integrated (EBU R128 on the output), true peak -1.9 dBTP, LRA 5.8 LU. A 4x-oversampled
  limiter trims the hardest transients first so the gain stays linear.

## New: the next-challenger tease (wordless)
- 58.0 s: lightning strikes far behind Api; a two-frame pale flash; his fingertip flame gutters, his head snaps up.
- S10 (58.3-60 s): a second strike outside the ring with a two-frame impact frame (page pale blue, figure in
  ink); a navy stickman with two jagged head tufts crouches in the scorch with crackling arcs, lifts his head,
  stands, and two flat blue eye slits open (59.38 s); his fist clenches with blue sparks. No text, no glow.
- Sound: far thunder, near thunder, electric crackle, an eye "zing".

## Measured
- `hyperframes check`: passes; the one warning kept on purpose is `canvas_content_at_edge` (full-bleed art).
- HyperFrames snapshots are pixel-identical to the fast preview harness (mean diff 0.0), so the Blender tiles
  load in the renderer; the delivery MP4 differs from the harness only by compression (mean diff 1.8 / 255).
- QA frames checked from the MP4 at the spec's times plus the new ones (SPEC.md, QA).
- Render time: about 4 minutes for 1800 frames on 4 cores.

## Not verified
- Nobody has listened to the mix. New cues are placed by the cue sheet (picture time minus the file's hit
  offset, plus one frame), but onset detection in this dense mix is too noisy to confirm them by measurement.
- The stone volley (S3) is a side-on wide, so the fighters are smaller there than in S1/S4 by design.

# Review - preview 1 (draft render)

Render: `renders/preview-draft.mp4` - 1080 x 1920, 30 fps, 1800 frames, 60.000 s, H.264 + AAC 48 kHz.

## Creative calls
- The whole fight is drawn in code on one canvas (`assets/js/*.js`), driven by HyperFrames
  `registerFrameSource`. The nine storyboard shots are cut inside that scene (`SHOTS` in `story.js`),
  exactly on 0, 5, 11, 17, 24, 30, 37, 45, 54 s.
- S2: Api dashes in first (5.0-5.6 s) so the pillar erupts close to the low camera, as in panel 2;
  the camera punches in on Api while the pebbles rise (5.6-6.45 s), then pulls back as the pillar bursts.
- The three pillars of S4 stay standing as Tanah's "benteng"; in S7 Api uses the fourth pillar to vault
  over them. Tanah's pillars crumble after he loses (49-52 s) so the final wide shot is clear.
- S7 has a second angle at 41.6 s (under Tanah, looking up at Api overhead) inside the same 37-45 s slot.
- Api's flight hangs in slow motion above Tanah (41.6-45.3 s) so the fire wave lands at 45.4 s.
- S9: Tanah's scarf slips off and lies on the sand as the wind dies.
- Sound: all synthesised from noise (`tools/make_sfx.py`): wind bed, pebble rattle (one file, used at
  5.6 s and 24.6 s), rock bursts, grinding, fire, footsteps. No music, no voice, no text on screen.

## Measured
- `hyperframes check`: passes; one warning kept on purpose: `canvas_content_at_edge` (full-bleed art).
- Loudness -17.0 LUFS integrated, true peak -1.2 dBTP, no clipping (slightly under the -16 social target).
- Sound onsets vs picture: most within +-30 ms; ignition +90 ms, rocket -70 ms, landings +-70-80 ms
  (onset detection in a dense mix; not verified by ear).
- Nobody has listened to the mix. The effects were measured, not heard.

## Weakest shots / next pass
- S1 and S4: the characters are small in the wide frames.
- S3 13.5-16.5 s (retreat and wall sinking) is the quietest stretch of action.
- Fire and dust are blob masses; a texture pass would bring them closer to the inked storyboard.
- Faces are blank by design (stickmen); recognition at 28.55 s is carried by the head snap,
  ink emanata and the fist flare.

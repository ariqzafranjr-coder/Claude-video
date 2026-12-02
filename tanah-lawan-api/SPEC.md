GOAL:    The viewer learns the pebble sign with Api, then watches Api use Tanah's own pillar to win.
         Episode 1 of Elemental Wars: it ends on a wordless tease of the next challenger, Lightning.
OUTPUT:  HyperFrames, 1080 x 1920, 30 fps, no text, no dialogue, no music.
TIME:    60 s x 30 fps = 1800 frames. Ten shots (S1 and S7 in two angles each), cut exactly on these times.

LOOK:    Printed comic on warm paper.
         paper: sky #f4e6c8 to #ecd4a8, grain 7% multiply, no vignette.
         ground: sandstone #e2c18a to #ead3a6 at the horizon, cracked plates every 2.4 m, crack ink #8a6440.
         ink: #3a2414 outlines 2-4 px on rocks, mesas and pillars; lines boil at 12 fps, 0.8 px jitter.
         rock: lit top #e8bf7e, front #d9a25c, shadow side #b8783e with 60-degree hatching every 11 px.
         arena line: black #15110e ring, radius 6 m, 0.16 m wide on the ground.
         Tanah: body #1c1815, scarf #6e8b3d / shade #4f6b2a / ink #2a3317.
         Api: body #d8402b (far limbs #b02e1f), ink #4a120b, flames #9c2a0c / #f36a1d / #ff9a2e / #ffd85e.
         Lightning (tease only): body #161a2a, two jagged head tufts, bolt core #f4fbff / mid #7cc6ff / ink #132a55,
         eyes two flat #7cc6ff slits outlined #0d1f45.
TEXTURE: Seamless 4D-noise tiles baked in Blender (tools/make_textures.py -> assets/tex), thresholded to flat tones:
         fire gets dark-red tongues and hot licks climbing through the orange body; dust and smoke get lit and
         shaded billows with an 8 px dot screen in the deepest shadow. Dust is opaque (94%) and inked.
OBJECTS: mesas on the horizon, line clouds, sandstone plates, scattered stones, pebbles (5-7 sided chips
         0.06-0.12 m), stone pillars (block seams every 0.9 m, cracks, broken ground on top), dust puffs
         (opaque, outlined, shrink away), fire as outlined blob masses and flame tongues.
MOTION:  Tanah: heavy. Anticipation 0.25-0.35 s, settles 0.4 s, hip drops 0.08-0.15 m on every effort,
         stance 1.0 m wide, never leaves the ground until 46.4 s.
         Api: light. Bounce 2.2 Hz on the balls of the feet, anticipation 0.12-0.2 s, hops 0.5-0.9 s,
         lands on the toes, flames trail his motion.
         Eases: poses io2/io3, strikes out3/outExpo, takeoffs lin (ballistic arcs), pillars outBack.
         Camera: cuts only at shot boundaries; inside shots slow dollies (io2), one tilt (S7), one pedestal (S5).

SHOTS:
  S1a 0-2    Tanah close, 3/4 front, slow push. Scarf flutters, pebbles rise around him from 0.8 s.
  S1b 2-5    Api close, 3/4 front. Clenches 2.2 s, fists ignite 2.75 s; from 3.3 s the camera cranes up and back to
             a high wide over the whole ring (foreground rocks rise in from 3.6 s). Sound: wind, clinks, ignition.
  S2 5-11    Low angle behind Tanah. Palm slam 5.4 s. Pebbles under Api shiver 5.5 s, lift 5.9 s (rattle cue A).
             Api crouches 6.15, jumps aside 6.45, pillar bursts 6.6 s, Api lands on one foot 7.35 s.
             Pillar sinks 9.5-10.5 s.
  S3 11-17   Side shot. Api charges 11.2 s. Tanah sweeps arms up 11.6-11.95, wall rises 11.95-12.2 s,
             punch lands 12.3 s, flames split around both edges, Api blown back, retreats to u=2.0.
             Api jabs two fireballs at the wall 14.88 / 15.12 s; they splash at 15.08 / 15.32 s and leave scorch marks.
             Wall sinks 15.4-16.4 s. Two stones rise beside Tanah 15.6 s; he hurls them 16.06 (near hand) and
             16.2 s (far hand). Api swats the first 16.28 s (burst of chips, sparks and fire), ducks the second 16.42 s.
  S4 17-24   Tracking Api. Pillars at 17.5, 19.3, 21.1 s, each where Api stood, each taller.
             Third hop ends 21.55 s with the heel 0.14 m inside the line; teeter, settle 22.8 s.
  S5 24-30   Slow. Ground-level close-up of Api's feet, line behind the heel. New crack 24.8 s,
             pebbles shiver 25.0 s (rattle cue A again, same file), float 26.2 s. Front foot lifts to hop
             back 26.0 s and freezes 26.6 s. Pedestal up 27.6-30: head bowed at the pebbles, the
             recognition beat 28.55 s (head snaps level, ink emanata, fist flare).
  S6 30-37   Medium from behind Api, Tanah small in the background. Foot stamps onto the crack 30.7 s,
             knees bend 31.0-31.6, Tanah jerks his hand up 31.8 s, the slab under Api lifts from 32.0 s.
  S7 37-45   Low angle, tilt up with the pillar rocketing to 6.8 m (37.0-38.3). Push-off with both feet
             38.35 s, arc over the three pillars. 41.6 s: under Tanah looking up, Api overhead, slow hang.
  S8 45-54   Side view, ring line in frame. Fire wave 45.35-46.4 s onto the floor in front of Tanah.
             Tanah jumps back 46.4 s, lands 47.3 s with both feet outside the line. Api lands inside 48.0 s.
             Pillars crumble 49.2-51.8 s.
  S9 54-58.3 Wide, locked off. Dust settles. Tanah sits 54.4 s, scarf falls 55.2-56.8 s.
             Api raises one hand 56.6 s, a small flame dances on the fingertip. 58.0 s: lightning strikes far
             behind Api (pale flash 2 frames), the fingertip flame gutters, his head snaps up.
  S10 58.3-60 The next challenger. Low angle, slow push. A second strike lands outside the ring (impact frame:
             page pale blue, figure in ink, 2 frames); a navy stickman crouches in the scorch with crackling arcs,
             lifts his head 58.98 s, blue eye slits open 59.38 s as he stands (59.42 s), fist clenches with sparks 59.62 s.

BANNED:  dark void, glow/bloom (the lightning flash is a flat impact frame, not a glow), gradients as decoration, any text or timestamps on screen, panel borders,
         music, dialogue, both arms moving in unison, everything easing on one curve, floating particles
         that do nothing.
QA:      2.9 s fists lit; 5.95 s pebbles up before the pillar; 7.4 s one-foot landing; 12.32 s flames split;
         21.7 s heel inside the line; 26.8 s foot frozen; 28.6 s recognition; 31.9 s Tanah's jerk;
         38.4 s push-off; 43.5 s Api above Tanah; 47.4 s both feet outside; 57.9 s fingertip flame;
         added: 1.98 s pebbles up around Tanah close; 15.0 s fireball in flight; 16.3 s swat; 58.02 s far strike;
         58.31 s impact frame; 59.99 s challenger standing, eyes lit.

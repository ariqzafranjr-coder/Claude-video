import { loadFont } from "@remotion/fonts";
import { Easing, interpolate, staticFile } from "remotion";
import tl from "./timeline.json";

// Scene starts are in beats; music.py reads the same file so hits land on cuts.
export const FPS = tl.fps;
export const BEAT = (FPS * 60) / tl.bpm;
export const S = tl.scenes;
export const b = (beats: number) => Math.round(beats * BEAT);

export const C = {
  bg: "#07030D",
  deep: "#2A0A5E",
  purple: "#7B2CFF",
  lav: "#CDB4FF",
  green: "#3CFF7A",
  dkgreen: "#06331A",
  white: "#F5F0FF",
};

export const ANTON = "Anton";
export const INTER = "InterDisplay";
export const MONO = "JBMono";

loadFont({ family: ANTON, url: staticFile("fonts/Anton.woff2") });
loadFont({ family: MONO, url: staticFile("fonts/JetBrainsMono-Bold.ttf"), weight: "700" });
const weights: [string, number][] = [
  ["Thin", 100], ["Light", 300], ["Regular", 400], ["Medium", 500], ["Bold", 700], ["ExtraBold", 800], ["Black", 900],
];
for (const [name, w] of weights) {
  loadFont({ family: INTER, url: staticFile(`fonts/InterDisplay-${name}.otf`), weight: String(w) });
}
export const WEIGHTS = weights.map(([, w]) => w);

export const E = {
  out: Easing.bezier(0.16, 1, 0.3, 1),
  expo: Easing.bezier(0.19, 1, 0.22, 1),
  in: Easing.bezier(0.7, 0, 0.84, 0),
  inOut: Easing.bezier(0.83, 0, 0.17, 1),
  back: Easing.bezier(0.34, 1.56, 0.64, 1),
};

// tween: value goes from -> to while frame f goes a -> z, clamped
export const tw = (f: number, a: number, z: number, from: number, to: number, easing = E.out) =>
  interpolate(f, [a, z], [from, to], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing });

// decaying camera shake from a list of hit frames
export const shake = (f: number, hits: number[], amp = 22) => {
  let x = 0;
  let y = 0;
  for (const h of hits) {
    const d = f - h;
    if (d < 0 || d > 14) continue;
    const k = amp * Math.exp(-d / 3.5);
    x += Math.sin(d * 7.3 + h) * k;
    y += Math.cos(d * 5.9 + h * 1.7) * k;
  }
  return `${x.toFixed(1)}px ${y.toFixed(1)}px`;
};

// pulse 1 -> 0 after every beat (kick envelope for visuals)
export const kick = (f: number, decay = 4) => Math.exp(-((((f % BEAT) + BEAT) % BEAT) / decay));

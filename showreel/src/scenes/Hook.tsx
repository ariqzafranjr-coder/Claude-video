import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { ANTON, b, C, E, MONO, shake, tw } from "../theme";

type Kind = "slam" | "wide" | "outline" | "slice" | "stack" | "trail" | "stretch";
type Word = { at: number; text: string; bg: string; fg: string; kind: Kind; size: number };

// one word per beat, then per half-beat: the hook
const WORDS: Word[] = [
  { at: 1, text: "ARE", bg: C.green, fg: C.deep, kind: "slam", size: 680 },
  { at: 2, text: "YOU", bg: C.purple, fg: C.green, kind: "wide", size: 640 },
  { at: 3, text: "READY", bg: C.bg, fg: C.white, kind: "outline", size: 560 },
  { at: 3.5, text: "?", bg: C.bg, fg: C.green, kind: "slice", size: 900 },
  { at: 4, text: "UMAT", bg: C.deep, fg: C.lav, kind: "outline", size: 640 },
  { at: 4.5, text: "LEGACY", bg: C.bg, fg: C.green, kind: "stack", size: 400 },
  { at: 5, text: "TALENT", bg: C.deep, fg: C.lav, kind: "slam", size: 520 },
  { at: 5.5, text: "RESILIENCE", bg: C.bg, fg: C.white, kind: "trail", size: 360 },
  { at: 6, text: "ASPIRATION", bg: C.deep, fg: C.green, kind: "slice", size: 360 },
  { at: 6.5, text: "2026", bg: C.bg, fg: C.green, kind: "stretch", size: 600 },
];
export const HOOK_HITS = [...WORDS.map((w) => b(w.at)), b(7)];

const center: React.CSSProperties = { display: "flex", alignItems: "center", justifyContent: "center" };

const WordView: React.FC<{ w: Word; lf: number }> = ({ w, lf }) => {
  const base: React.CSSProperties = {
    fontFamily: ANTON, fontSize: w.size, lineHeight: 1, color: w.fg, whiteSpace: "nowrap", textTransform: "uppercase",
  };
  const jitter = lf < 2 ? `${(lf === 0 ? 1 : -1) * 26}px 0` : "0 0";
  switch (w.kind) {
    case "slam":
      return (
        <div style={{ ...base, scale: tw(lf, 0, 6, 1.6, 1, E.expo), rotate: `${tw(lf, 0, 6, -6, 0, E.expo)}deg`, translate: jitter }}>
          {w.text}
        </div>
      );
    case "wide":
      return (
        <div style={{ ...base, scale: `${tw(lf, 0, 7, 0.35, 1, E.expo)} ${tw(lf, 0, 7, 1.5, 1, E.expo)}`, letterSpacing: `${tw(lf, 0, 12, 0.25, -0.01)}em` }}>
          {w.text}
        </div>
      );
    case "outline": {
      const fill = tw(lf, 2, 7, 100, 0, E.inOut);
      return (
        <div style={{ position: "relative", scale: tw(lf, 0, 15, 1.12, 1, E.out), translate: jitter }}>
          <div style={{ ...base, color: "transparent", WebkitTextStroke: `6px ${w.fg}` }}>{w.text}</div>
          <div style={{ ...base, position: "absolute", inset: 0, clipPath: `inset(0 ${fill}% 0 0)` }}>{w.text}</div>
        </div>
      );
    }
    case "slice": {
      const off = tw(lf, 0, 6, 520, 0, E.expo);
      return (
        <div style={{ position: "relative", transform: "skewX(-10deg)" }}>
          <div style={{ ...base, clipPath: "inset(0 0 52% 0)", translate: `${off}px 0` }}>{w.text}</div>
          <div style={{ ...base, position: "absolute", inset: 0, clipPath: "inset(48% 0 0 0)", translate: `${-off}px 0` }}>{w.text}</div>
          <div style={{ position: "absolute", left: -200, right: -200, top: "50%", height: 6, background: C.purple, scale: `${tw(lf, 2, 7, 0, 1, E.expo)} 1` }} />
        </div>
      );
    }
    case "stack": {
      const spread = tw(lf, 0, 7, 0, 1, E.expo);
      return (
        <div style={{ position: "relative" }}>
          {[-3, -2, -1, 1, 2, 3].map((k) => (
            <div key={k} style={{ ...base, position: "absolute", inset: 0, color: "transparent", WebkitTextStroke: `3px ${w.fg}`, opacity: 1 - Math.abs(k) * 0.25, translate: `0 ${k * spread * w.size * 0.72}px` }}>
              {w.text}
            </div>
          ))}
          <div style={{ ...base, scale: tw(lf, 0, 5, 1.3, 1, E.expo), position: "relative" }}>{w.text}</div>
        </div>
      );
    }
    case "trail": {
      const x = tw(lf, 0, 6, -900, 0, E.expo);
      return (
        <div style={{ position: "relative", transform: `skewX(${tw(lf, 0, 7, -22, -8, E.expo)}deg)` }}>
          {[6, 5, 4, 3, 2, 1].map((k) => (
            <div key={k} style={{ ...base, position: "absolute", inset: 0, color: k % 2 ? C.green : C.purple, opacity: 0.55 - k * 0.07, translate: `${x - k * tw(lf, 0, 9, 110, 18)}px 0` }}>
              {w.text}
            </div>
          ))}
          <div style={{ ...base, position: "relative", translate: `${x}px 0` }}>{w.text}</div>
        </div>
      );
    }
    case "stretch": {
      const extrude = Array.from({ length: 14 }, (_, i) => `${i + 1}px ${i + 1}px 0 ${C.purple}`).join(",");
      return (
        <div style={{ ...base, textShadow: extrude, scale: `${tw(lf, 0, 6, 0.5, 1, E.back)} ${tw(lf, 0, 6, 2.4, 1, E.back)}` }}>{w.text}</div>
      );
    }
  }
};

// "G O !": the O is a ring with a real hole; the camera flies through it into the next scene.
// Sizes are multiplied by the zoom (not CSS scale) so edges stay sharp at 30x.
const Go: React.FC<{ lf: number }> = ({ lf }) => {
  const z = tw(lf, 5, 15, 1, 34, E.in);
  const pop = tw(lf, 0, 5, 0, 1, E.back);
  const R = 150 * z * pop; // inner radius of the O
  const T = 92 * z * pop; // ring thickness
  const gap = (150 + 92 + 30) * z;
  const letter: React.CSSProperties = { position: "absolute", fontFamily: ANTON, fontSize: 640 * z, lineHeight: 1, color: C.white };
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 50%, transparent ${R}px, ${C.bg} ${R + 1}px)` }} />
      <AbsoluteFill style={{ ...center }}>
        <div style={{ ...letter, right: "50%", translate: `${tw(lf, 0, 5, -700, 0, E.expo) - gap}px 0` }}>G</div>
        <div style={{ position: "absolute", width: 2 * (R + T), height: 2 * (R + T), borderRadius: "50%", border: `${T}px solid ${C.green}`, boxSizing: "border-box", boxShadow: `0 0 ${Math.min(80 * z, 140)}px ${C.green}` }} />
        <div style={{ ...letter, left: "50%", translate: `${tw(lf, 0, 5, 700, 0, E.expo) + gap}px 0`, color: C.green }}>!</div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const Hook: React.FC = () => {
  const f = useCurrentFrame();
  if (f >= b(7)) return <Go lf={f - b(7)} />;

  // beat 0: a green line slices the dark open
  if (f < b(1)) {
    return (
      <AbsoluteFill style={{ background: C.bg, ...center }}>
        <div style={{ position: "absolute", top: 380, fontFamily: MONO, fontSize: 26, letterSpacing: "0.6em", color: C.lav, opacity: tw(f, 1, 5, 0, 1) * tw(f, 9, 12, 1, 0) }}>
          UMAT · ULTRA 2.0 · 4—6 DEC 2026
        </div>
        <div style={{ width: tw(f, 0, 9, 0, 1920, E.expo), height: tw(f, 9, 15, 6, 1080, E.in), background: C.green, boxShadow: `0 0 60px ${C.green}` }} />
      </AbsoluteFill>
    );
  }
  const w = [...WORDS].reverse().find((x) => f >= b(x.at))!;
  const lf = f - b(w.at);
  return (
    <AbsoluteFill style={{ background: w.bg, overflow: "hidden" }}>
      <AbsoluteFill style={{ ...center, translate: shake(f, HOOK_HITS, 18) }}>
        <WordView w={w} lf={lf} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

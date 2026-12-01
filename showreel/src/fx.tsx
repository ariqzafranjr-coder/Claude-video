import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { b, C, FPS, MONO, S, tw } from "./theme";

export const Grain: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ mixBlendMode: "overlay", opacity: 0.22, pointerEvents: "none" }}>
      <svg width="1920" height="1080">
        <filter id="grain">
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed={f % 9} />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="1920" height="1080" filter="url(#grain)" />
      </svg>
    </AbsoluteFill>
  );
};

export const Vignette: React.FC = () => (
  <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.6) 100%)" }} />
);

const LABELS: [number, string][] = [
  [S.shapes, "02 — SHAPE"],
  [S.type, "03 — TYPE"],
  [S.geo, "04 — RHYTHM"],
  [S.tunnel, "05 — DEPTH"],
];

// showreel chrome: corner brackets, timecode, section label
export const Hud: React.FC = () => {
  const f = useCurrentFrame();
  const op = tw(f, b(S.shapes), b(S.shapes) + 8, 0, 1) * tw(f, b(S.count) - 4, b(S.count), 1, 0);
  if (op <= 0) return null;
  const label = [...LABELS].reverse().find(([s]) => f >= b(s))?.[1] ?? "";
  const sec = Math.floor(f / FPS);
  const tc = `00:${String(sec).padStart(2, "0")}:${String(f % FPS).padStart(2, "0")}`;
  const txt: React.CSSProperties = { position: "absolute", fontFamily: MONO, fontSize: 22, letterSpacing: "0.2em", color: C.white };
  const corner = (s: React.CSSProperties) => (
    <div style={{ position: "absolute", width: 46, height: 46, borderColor: C.green, borderStyle: "solid", borderWidth: 0, ...s }} />
  );
  return (
    <AbsoluteFill style={{ opacity: op, mixBlendMode: "difference" }}>
      {corner({ left: 48, top: 48, borderLeftWidth: 4, borderTopWidth: 4 })}
      {corner({ right: 48, top: 48, borderRightWidth: 4, borderTopWidth: 4 })}
      {corner({ left: 48, bottom: 48, borderLeftWidth: 4, borderBottomWidth: 4 })}
      {corner({ right: 48, bottom: 48, borderRightWidth: 4, borderBottomWidth: 4 })}
      <div style={{ ...txt, left: 120, top: 58 }}>ULTRA//REEL</div>
      <div style={{ ...txt, right: 120, top: 58 }}>{tc}</div>
      <div style={{ ...txt, left: 120, bottom: 58 }}>{label}</div>
      <div style={{ ...txt, right: 120, bottom: 58 }}>
        <span style={{ color: C.green, opacity: f % 30 < 18 ? 1 : 0.2 }}>●</span> 120 BPM
      </div>
    </AbsoluteFill>
  );
};

// diagonal bars that cover the frame at their midpoint (dur frames long)
export const BarsWipe: React.FC<{ dur: number }> = ({ dur }) => {
  const f = useCurrentFrame();
  const colors = [C.green, C.purple, C.white, C.deep, C.green, C.purple];
  const x = tw(f, 0, dur, -3900, 2300, (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2));
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <div style={{ position: "absolute", left: 0, top: -120, display: "flex", translate: `${x}px 0`, transform: "skewX(-18deg)" }}>
        {colors.map((c, i) => (
          <div key={i} style={{ width: 600, height: 1320, background: c }} />
        ))}
      </div>
    </AbsoluteFill>
  );
};

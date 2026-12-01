import React from "react";
import { AbsoluteFill, spring, useCurrentFrame } from "remotion";
import { ANTON, BEAT, b, C, E, kick, tw } from "../theme";

const COLS = 9;
const ROWS = 5;
const CELL = 205;

const Shape: React.FC<{ type: number; color: string; size: number; round: number }> = ({ type, color, size, round }) => {
  if (type === 2) {
    return <div style={{ width: size, height: size, background: color, clipPath: "polygon(50% 4%, 96% 92%, 4% 92%)" }} />;
  }
  if (type === 3) {
    return <div style={{ width: size, height: size, background: color, clipPath: "polygon(36% 0,64% 0,64% 36%,100% 36%,100% 64%,64% 64%,64% 100%,36% 100%,36% 64%,0 64%,0 36%,36% 36%)" }} />;
  }
  // circle <-> square morph
  const r = type === 0 ? round : 1 - round;
  return <div style={{ width: size, height: size, borderRadius: `${r * 50}%`, border: type === 1 ? `14px solid ${color}` : undefined, background: type === 0 ? color : undefined, boxSizing: "border-box" }} />;
};

export const Shapes: React.FC<{ lead: number }> = ({ lead }) => {
  const f = useCurrentFrame() - lead;
  // beats 0-4: grid; each beat rotates 90° and morphs circle <-> square
  const k = Math.max(0, Math.min(4, Math.floor(f / BEAT)));
  const p = tw(f - k * BEAT, 0, 7, 0, 1, E.expo);
  const morph = k % 2 === 0 ? p : 1 - p;

  const cells = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const dx = c - (COLS - 1) / 2;
      const dy = r - (ROWS - 1) / 2;
      const dist = Math.hypot(dx, dy);
      const pop = spring({ frame: f - dist * 1.6, fps: 30, config: { damping: 11, stiffness: 190 } });
      const suck = tw(f, b(4) + (4.5 - dist) * 1.2, b(4) + 10 + (4.5 - dist) * 1.2, 0, 1, E.in);
      const ripple = 1 + 0.35 * Math.max(0, Math.sin(f * 0.32 - dist * 1.1)) * tw(f, 10, 20, 0, 1);
      const type = (r * 3 + c * 2) % 4;
      const color = (r + c + k) % 2 ? C.green : C.lav;
      cells.push(
        <div
          key={`${r}-${c}`}
          style={{
            position: "absolute",
            left: 960 + dx * CELL * (1 - suck) - 60,
            top: 540 + dy * CELL * (1 - suck) - 60,
            scale: pop * ripple * (1 - suck),
            rotate: `${(k + p) * 90 * (type === 2 ? -1 : 1) + dist * 8}deg`,
          }}
        >
          <Shape type={type} color={color} size={120} round={morph} />
        </div>,
      );
    }
  }

  // beats 4-8: one big circle, rings on every beat, then it flattens into a line
  const grow = spring({ frame: f - b(4) - 6, fps: 30, config: { damping: 12, stiffness: 120 } });
  const w = tw(f, b(7), b(7) + 13, 560, 2400, E.inOut);
  const h = tw(f, b(7), b(7) + 13, 560, 8, E.inOut);
  // U-L-T-R-A, one letter per half-beat
  const wi = Math.max(0, Math.min(4, Math.floor((f - b(4.5)) / (BEAT / 2))));
  const word = "ULTRA"[wi];
  const wf = f - b(4.5 + wi / 2);
  const bgFlat = tw(f, b(6.5), b(7.5), 0, 1);

  return (
    <AbsoluteFill style={{ background: C.deep, overflow: "hidden" }}>
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 50%, #5A1BD6 0%, ${C.deep} 62%, #14042F 100%)`, opacity: 1 - bgFlat }} />
      {cells}
      {[5, 6, 7].map((beat) => {
        const lf = f - b(beat);
        if (lf < 0 || lf > 22) return null;
        return (
          <div key={beat} style={{ position: "absolute", left: 960 - 280, top: 540 - 280, width: 560, height: 560, borderRadius: "50%", border: `5px solid ${C.green}`, scale: tw(lf, 0, 22, 1, 3.4, E.out), opacity: tw(lf, 0, 22, 1, 0) }} />
        );
      })}
      {f >= b(4) && (
        <AbsoluteFill style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ width: w, height: h, borderRadius: 9999, background: C.green, scale: grow * (1 + 0.06 * kick(f) * (f < b(7) ? 1 : 0)), boxShadow: `0 0 ${60 + 60 * kick(f)}px ${C.green}`, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
            {f >= b(4.5) && f < b(7) && (
              <div style={{ fontFamily: ANTON, fontSize: 380, lineHeight: 1, color: C.deep, scale: tw(wf, 0, 5, 1.7, 1, E.expo), rotate: `${tw(wf, 0, 5, wi % 2 ? 10 : -10, 0, E.expo)}deg` }}>{word}</div>
            )}
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};

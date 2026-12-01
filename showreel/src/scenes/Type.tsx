import React from "react";
import { AbsoluteFill, spring, useCurrentFrame } from "remotion";
import { ANTON, b, C, E, INTER, MONO, shake, tw } from "../theme";

const ROW = "ULTRA 2.0 / UMAT / LEGACY / TALENT / RESILIENCE / ASPIRATION / ";
const ROW_STYLES = [
  { color: C.green },
  { color: "transparent", WebkitTextStroke: `3px ${C.lav}` },
  { color: C.white },
  { color: "transparent", WebkitTextStroke: `3px ${C.green}` },
  { color: C.purple },
];

// A: rows of type racing in opposite directions, split open from the line
const Marquee: React.FC<{ f: number }> = ({ f }) => {
  const open = tw(f, 0, 12, 0, 1, E.expo);
  const hl = tw(f, b(2), b(2) + 8, 0, 1, E.expo);
  return (
    <AbsoluteFill style={{ background: C.bg, overflow: "hidden" }}>
      <div style={{ position: "absolute", left: -600, top: -420, width: 3200, rotate: "-9deg" }}>
        {Array.from({ length: 11 }, (_, i) => {
          const dir = i % 2 ? 1 : -1;
          const x = dir * (tw(f, 0, 20, 900, 0, E.expo) + f * (9 + (i % 3) * 3)) - 1400;
          const isHl = i === 5;
          return (
            <div key={i} style={{ position: "relative", height: 168, overflow: "hidden" }}>
              {isHl && <div style={{ position: "absolute", inset: 0, background: C.green, scale: `${hl} 1`, transformOrigin: "left" }} />}
              <div style={{ position: "relative", fontFamily: ANTON, fontSize: 160, lineHeight: "168px", whiteSpace: "nowrap", translate: `${x}px 0`, ...(isHl && hl > 0.5 ? { color: C.bg } : ROW_STYLES[i % 5]) }}>
                {ROW.repeat(6)}
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 540, background: C.deep, translate: `0 ${-560 * open}px` }} />
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 540, background: C.deep, translate: `0 ${560 * open}px` }} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 536, height: 8, background: C.green, opacity: 1 - tw(f, 4, 12, 0, 1) }} />
    </AbsoluteFill>
  );
};

// B: the acronym. U-L-T-R-A drop into a column, then each letter grows into its word.
const ROWS: { l: string; rest: string; join?: string }[] = [
  { l: "U", rest: "MAT", join: "," },
  { l: "L", rest: "EGACY", join: "for" },
  { l: "T", rest: "ALENT", join: "," },
  { l: "R", rest: "ESILIENCE", join: "&" },
  { l: "A", rest: "SPIRATION" },
];
const REVEAL = [2, 2.5, 3, 3.5, 4]; // beats (from the start of B) at which each word opens
const ROW_H = 178;

const Acronym: React.FC<{ f: number }> = ({ f }) => {
  const extrude = Array.from({ length: 10 }, (_, i) => `${i + 1}px ${i + 1}px 0 ${C.purple}`).join(",");
  const word: React.CSSProperties = { fontFamily: INTER, fontWeight: 900, fontSize: 168, lineHeight: `${ROW_H}px`, letterSpacing: "-0.02em", whiteSpace: "nowrap" };
  const content = (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse at 30% 50%, #24094F, ${C.bg} 70%)`, translate: shake(f, [0, 3, 6, 9, 12], 10) }}>
      <div style={{ position: "absolute", left: 366, top: 95, width: 10, height: ROW_H * 5, background: C.green, boxShadow: `0 0 30px ${C.green}`, scale: `1 ${tw(f, 14, 34, 0, 1, E.expo)}`, transformOrigin: "top" }} />
      <div style={{ position: "absolute", right: 120, top: 120, fontFamily: MONO, fontSize: 26, letterSpacing: "0.4em", color: C.lav, opacity: tw(f, b(2), b(2) + 6, 0, 1) }}>U.L.T.R.A</div>
      <div style={{ position: "absolute", left: 420, top: 95, scale: tw(f, b(4), b(8), 1, 1.04, (t) => t), transformOrigin: "left center" }}>
        {ROWS.map((r, i) => {
          const s = spring({ frame: f - i * 3, fps: 30, config: { damping: 10, stiffness: 240 } });
          const squash = s > 1 ? 1 - (s - 1) * 1.6 : 1 + (1 - s) * 0.7;
          const open = tw(f, b(REVEAL[i]), b(REVEAL[i]) + 9, 0, 1, E.expo);
          return (
            <div key={i} style={{ display: "flex", alignItems: "baseline", height: ROW_H }}>
              <div style={{ ...word, color: C.green, textShadow: extrude, translate: `0 ${(1 - s) * -700}px`, scale: `${2 - squash} ${squash}`, transformOrigin: "bottom" }}>{r.l}</div>
              <div style={{ overflow: "hidden", display: "flex", alignItems: "baseline", gap: 26, paddingRight: 30 }}>
                <div style={{ ...word, color: C.white, translate: `${(open - 1) * 110}% 0`, opacity: open }}>{r.rest}</div>
                {r.join && (
                  <div style={{ fontFamily: INTER, fontWeight: 300, fontStyle: "italic", fontSize: 84, color: C.lav, opacity: tw(f, b(REVEAL[i]) + 5, b(REVEAL[i]) + 10, 0, 1) }}>{r.join}</div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
  const out = b(8) - 11;
  if (f < out) return content;
  // slice exit: 12 strips leave alternately left and right
  return (
    <AbsoluteFill>
      {Array.from({ length: 12 }, (_, i) => (
        <AbsoluteFill key={i} style={{ clipPath: `inset(${i * 90}px 0 ${1080 - (i + 1) * 90}px 0)`, translate: `${(i % 2 ? 1 : -1) * tw(f, out + (i % 3), out + 8 + (i % 3), 0, 2100, E.in)}px 0` }}>
          {content}
        </AbsoluteFill>
      ))}
    </AbsoluteFill>
  );
};

export const Type: React.FC = () => {
  const f = useCurrentFrame();
  if (f < b(4)) return <Marquee f={f} />;
  return <Acronym f={f - b(4)} />;
};

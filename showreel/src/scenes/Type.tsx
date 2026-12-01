import React from "react";
import { AbsoluteFill, spring, useCurrentFrame } from "remotion";
import { ANTON, b, C, E, INTER, MONO, WEIGHTS, shake, tw } from "../theme";

const ROW = "ULTRA / MOTION / DESIGN / TYPE / ";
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

// B: letters drop in with squash & stretch and a purple extrusion, then weight waves through WEIGHT
const Weight: React.FC<{ f: number }> = ({ f }) => {
  const extrude = Array.from({ length: 22 }, (_, i) => `${i + 1}px ${i + 1}px 0 ${i > 18 ? "#14042F" : C.purple}`).join(",");
  const up = tw(f, 30, 40, 0, 1, E.expo);
  return (
    <AbsoluteFill style={{ background: C.bg, display: "flex", alignItems: "center", justifyContent: "center", translate: shake(f, [0, 3, 6, 9], 10) }}>
      <div style={{ display: "flex", translate: `0 ${-150 * up}px`, scale: 1 - 0.22 * up }}>
        {"TYPE".split("").map((ch, i) => {
          const s = spring({ frame: f - i * 2, fps: 30, config: { damping: 9, stiffness: 260 } });
          const squash = s > 1 ? 1 - (s - 1) * 1.6 : 1 + (1 - s) * 0.7;
          return (
            <div key={i} style={{ fontFamily: INTER, fontWeight: 900, fontSize: 400, lineHeight: 1, color: C.white, textShadow: extrude, translate: `0 ${(1 - s) * -650}px`, scale: `${2 - squash} ${squash}`, transformOrigin: "bottom" }}>
              {ch}
            </div>
          );
        })}
      </div>
      {f >= 30 && (
        <div style={{ position: "absolute", top: 640, display: "flex", alignItems: "baseline", gap: 40, opacity: tw(f, 30, 34, 0, 1) }}>
          <div style={{ fontFamily: MONO, fontSize: 40, color: C.lav, letterSpacing: "0.3em" }}>HAS</div>
          <div style={{ display: "flex" }}>
            {"WEIGHT".split("").map((ch, i) => {
              const wave = (Math.sin((f - 30) * 0.32 - i * 0.75) + 1) / 2;
              return (
                <span key={i} style={{ fontFamily: INTER, fontSize: 230, lineHeight: 1, color: C.green, fontWeight: WEIGHTS[Math.round(wave * (WEIGHTS.length - 1))] }}>
                  {ch}
                </span>
              );
            })}
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
};

// C: masked line reveals, inversion on the beat, sliced exit
const Stack: React.FC<{ f: number }> = ({ f }) => {
  const inv = f >= b(2);
  const lines = [
    { t: "BIG", s: { color: inv ? C.deep : C.white } },
    { t: "BOLD", s: { color: inv ? C.white : C.green } },
    { t: "BRAVE", s: { color: "transparent", WebkitTextStroke: `5px ${inv ? C.deep : C.lav}` } },
  ];
  const content = (
    <AbsoluteFill style={{ background: inv ? C.green : C.deep, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
      {lines.map((l, i) => (
        <div key={i} style={{ overflow: "hidden", height: 300, width: "100%", textAlign: "center" }}>
          <div style={{ fontFamily: ANTON, fontSize: 330, lineHeight: "300px", letterSpacing: "0.02em", translate: `${(i % 2 ? 1 : -1) * tw(f, b(2), b(2) + 8, 0, 90, E.expo)}px ${tw(f, i * 3, i * 3 + 10, 300, 0, E.expo)}px`, ...l.s }}>
            {l.t}
          </div>
        </div>
      ))}
    </AbsoluteFill>
  );
  const out = b(4) - 11;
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
  if (f < b(8)) return <Weight f={f - b(4)} />;
  return <Stack f={f - b(8)} />;
};

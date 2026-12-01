import React from "react";
import { AbsoluteFill, random, useCurrentFrame } from "remotion";
import { ANTON, BEAT, b, C, E, MONO, kick, tw } from "../theme";

const WORDS = ["SPEED", "RHYTHM", "FLOW", "PULSE", "ENERGY", "IMPACT", "FORCE", "POWER"];

export const Geo: React.FC<{ lead: number }> = ({ lead }) => {
  const f = Math.max(0, useCurrentFrame() - lead);
  const beat = Math.min(7, Math.floor(f / BEAT));
  const lf = f - beat * BEAT;
  const k = kick(f);
  // palette flips every two beats
  const flip = Math.floor(beat / 2) % 2 === 1;
  const bg = flip ? C.green : C.bg;
  const line = flip ? C.deep : C.green;
  const ring = C.purple;
  const text = flip ? C.deep : C.white;
  const progress = tw(f, 0, b(8) - 4, 0, 1, (t) => t);
  const circ = 2 * Math.PI * 470;

  return (
    <AbsoluteFill style={{ background: bg, overflow: "hidden" }}>
      <div style={{ position: "absolute", left: -200, top: 120, fontFamily: ANTON, fontSize: 900, lineHeight: 1, color: "transparent", WebkitTextStroke: `2px ${line}`, opacity: 0.18, whiteSpace: "nowrap", translate: `${-f * 6}px 0` }}>
        RHYTHM RHYTHM
      </div>
      <svg width="1920" height="1080" style={{ position: "absolute" }}>
        <g transform={`translate(960 540) rotate(${f * 0.5})`}>
          {Array.from({ length: 64 }, (_, i) => {
            const len = (90 + 320 * random(`len${i}`)) * (0.45 + 0.75 * k);
            const a = (i / 64) * Math.PI * 2;
            return <line key={i} x1={Math.cos(a) * 270} y1={Math.sin(a) * 270} x2={Math.cos(a) * (270 + len)} y2={Math.sin(a) * (270 + len)} stroke={line} strokeWidth={i % 4 === 0 ? 7 : 3} strokeLinecap="round" />;
          })}
        </g>
        <g transform="translate(960 540)">
          <circle r={235} fill="none" stroke={ring} strokeWidth={4} strokeDasharray="3 15" transform={`rotate(${f * 1.4})`} />
          <circle r={340} fill="none" stroke={ring} strokeWidth={8} strokeDasharray="60 26" transform={`rotate(${-f * 0.9})`} />
          <circle r={470} fill="none" stroke={line} strokeOpacity={0.25} strokeWidth={2} />
          <circle r={470} fill="none" stroke={line} strokeWidth={10} strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={circ * (1 - progress)} transform="rotate(-90)" />
          {[0, 1, 2].map((d) => {
            const a = (f * 3 + d * 120) * (Math.PI / 180);
            return <circle key={d} cx={Math.cos(a) * 340} cy={Math.sin(a) * 340} r={14 + 8 * k} fill={flip ? C.white : C.green} />;
          })}
          <circle r={245 + 22 * k} fill={flip ? C.deep : C.purple} opacity={0.92} />
        </g>
      </svg>
      <AbsoluteFill style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ fontFamily: ANTON, fontSize: 190, lineHeight: 1, color: beat % 2 ? "transparent" : C.white, WebkitTextStroke: beat % 2 ? `5px ${flip ? C.white : C.green}` : undefined, scale: tw(lf, 0, 5, 1.6, 1, E.expo), rotate: `${tw(lf, 0, 5, beat % 2 ? 8 : -8, 0, E.expo)}deg`, textShadow: beat % 2 ? undefined : `0 0 40px ${C.purple}` }}>
          {WORDS[beat]}
        </div>
      </AbsoluteFill>
      <div style={{ position: "absolute", top: 830, width: "100%", textAlign: "center", fontFamily: MONO, fontSize: 26, letterSpacing: "0.4em", color: text }}>
        ENERGY {String(Math.round(progress * 100)).padStart(3, "0")}%
      </div>
    </AbsoluteFill>
  );
};

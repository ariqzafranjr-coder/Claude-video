import React from "react";
import { AbsoluteFill, random, useCurrentFrame } from "remotion";
import { ANTON, BEAT, b, C, MONO, tw } from "../theme";

const N = 18;
const WORDS = ["3", "MORE", "DAYS", "TO GO"];

// 72 hours, ticking down fast
const tminus = (f: number) => {
  const left = 72 * 3600 - f * 97;
  return [left / 3600, (left / 60) % 60, left % 60].map((v) => String(Math.floor(v)).padStart(2, "0")).join(":");
};

// endless zoom through twisting frames, accelerating into the drop
export const Tunnel: React.FC = () => {
  const f = useCurrentFrame();
  const phase = f * 0.035 + f * f * 0.00022;
  const squares = Array.from({ length: N }, (_, i) => {
    const z = (((i - phase) % N) + N) % N;
    const idx = Math.round(i - phase - z); // stable colour per square as it travels
    return { z, idx, i };
  }).sort((a, c) => a.z - c.z);

  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 50%, #3A0F80 0%, ${C.bg} 55%)`, overflow: "hidden" }}>
      <AbsoluteFill style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
        {squares.map(({ z, idx, i }) => (
          <div key={i} style={{ position: "absolute", width: 560, height: 560, borderRadius: 36, border: `10px solid ${idx % 2 ? C.green : C.purple}`, scale: 0.05 * Math.pow(1.3, z), rotate: `${z * 7 + f * 0.6}deg`, opacity: Math.min(1, z / 3), boxShadow: idx % 2 ? `0 0 30px ${C.green}` : undefined }} />
        ))}
      </AbsoluteFill>
      <svg width="1920" height="1080" style={{ position: "absolute" }}>
        {Array.from({ length: 80 }, (_, i) => {
          const a = random(`a${i}`) * Math.PI * 2;
          const u = (random(`u${i}`) + f * (0.012 + 0.02 * random(`s${i}`)) * (1 + f / 60)) % 1;
          const r = 60 + u * u * 1300;
          const len = 30 + u * 420;
          return <line key={i} x1={960 + Math.cos(a) * r} y1={540 + Math.sin(a) * r} x2={960 + Math.cos(a) * (r + len)} y2={540 + Math.sin(a) * (r + len)} stroke={i % 3 ? C.white : C.green} strokeOpacity={u} strokeWidth={1 + u * 4} />;
        })}
      </svg>
      {WORDS.map((w, i) => {
        const lf = f - b(i * 2);
        if (lf < 0 || lf > b(2)) return null;
        const s = (w.length < 2 ? 0.25 : 0.12) * Math.pow(40, lf / b(2));
        return (
          <AbsoluteFill key={w} style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ fontFamily: ANTON, fontSize: 260, color: i % 2 ? C.green : C.white, scale: s, opacity: tw(lf, 0, 4, 0, 1) * tw(s, 2.2, 4.4, 1, 0), textShadow: `0 0 40px ${C.purple}` }}>{w}</div>
          </AbsoluteFill>
        );
      })}
      <div style={{ position: "absolute", left: 120, top: 120, fontFamily: MONO, fontSize: 24, letterSpacing: "0.3em", color: C.green }}>
        T-MINUS {tminus(f)}
      </div>
      <div style={{ position: "absolute", left: 120, top: 160, width: 360, height: 6, background: "rgba(255,255,255,0.15)" }}>
        <div style={{ width: `${(f / (b(8) - 1)) * 100}%`, height: "100%", background: C.green }} />
      </div>
      {/* tiny beat marker */}
      <div style={{ position: "absolute", right: 120, top: 120, width: 18, height: 18, background: C.purple, opacity: (f % BEAT) < 4 ? 1 : 0.25 }} />
    </AbsoluteFill>
  );
};

import React from "react";
import { AbsoluteFill, random, useCurrentFrame } from "remotion";
import { b, C, E, INTER, MONO, kick, shake, tw } from "../theme";

const TAG = "UMAT  ·  4—6 DECEMBER 2026";
const SOON = "COMING SOON";
export const GLITCH = b(10);
export const LAST_HIT = b(14);

const Particles: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill>
    {Array.from({ length: 90 }, (_, i) => {
      const a = random(`pa${i}`) * Math.PI * 2;
      const v = 18 + 50 * random(`pv${i}`);
      const d = v * 14 * (1 - Math.exp(-f / 14));
      const life = 40 + 50 * random(`pl${i}`);
      const size = 6 + 16 * random(`ps${i}`);
      const col = [C.green, C.purple, C.white][i % 3];
      return (
        <div key={i} style={{ position: "absolute", left: 960 + Math.cos(a) * d - size / 2, top: 540 + Math.sin(a) * d * 0.75 - size / 2, width: size, height: size, background: col, borderRadius: i % 2 ? "50%" : 2, rotate: `${f * (i % 7) * 3}deg`, opacity: tw(f, life * 0.5, life, 1, 0) }} />
      );
    })}
  </AbsoluteFill>
);

const Logo: React.FC<{ f: number }> = ({ f }) => {
  const split = tw(f, 0, 14, 18, 0) + (f >= GLITCH && f < GLITCH + 4 ? 22 : 0);
  const glow = 30 + 40 * kick(f, 5);
  const word: React.CSSProperties = { fontFamily: INTER, fontWeight: 900, fontSize: 300, lineHeight: 1, letterSpacing: "-0.03em" };
  const sweep = tw(f, 30, 52, -60, 160, E.inOut);
  const glitchX = f >= GLITCH && f < GLITCH + 4 ? (f % 2 ? 30 : -24) : 0;
  const row = (overlay: boolean) => (
    <div style={{ display: "flex", alignItems: "center", gap: 46, ...(overlay ? { position: "absolute", inset: 0, pointerEvents: "none" } : {}) }}>
      <div style={{ display: "flex" }}>
        {"ULTRA".split("").map((ch, i) => {
          const d = i * 2;
          return (
            <span key={i} style={{ ...word, ...(overlay
              ? { color: "transparent", backgroundImage: `linear-gradient(105deg, transparent ${sweep - 12}%, rgba(255,255,255,0.95) ${sweep}%, transparent ${sweep + 12}%)`, backgroundSize: "900px 100%", backgroundPosition: `${-i * 180}px 0`, WebkitBackgroundClip: "text" }
              : { color: C.white, textShadow: `${-split}px 0 ${C.purple}, ${split}px 0 ${C.green}, 0 0 ${glow}px rgba(123,44,255,0.8)` }),
              display: "inline-block", scale: tw(f, d, d + 9, 3.6, 1, E.expo), filter: overlay ? undefined : `blur(${tw(f, d, d + 8, 22, 0)}px)`, opacity: tw(f, d, d + 3, 0, 1) }}>
              {ch}
            </span>
          );
        })}
      </div>
      <div style={{ padding: "0 10px", clipPath: `inset(-400px -400px ${tw(f, 22, 32, 0, -400)}px -400px)` }}>
        <div style={{ ...word, ...(overlay ? { color: "transparent" } : { color: C.green, textShadow: `0 0 ${glow}px ${C.green}, 0 0 ${glow * 2.5}px rgba(60,255,122,0.45)` }), translate: `0 ${tw(f, 12, 24, 320, 0, E.expo)}px` }}>2.0</div>
      </div>
    </div>
  );
  return (
    <div style={{ position: "relative", translate: `${glitchX}px ${-30 + Math.sin(f / 18) * 6}px` }}>
      {row(false)}
      {row(true)}
    </div>
  );
};

export const Finale: React.FC = () => {
  const f = useCurrentFrame();
  const end = b(16);
  const shown = Math.floor(tw(f, 56, 80, 0, TAG.length, (t) => t));
  const corner = (s: React.CSSProperties) => <div style={{ position: "absolute", width: 70, height: 70, borderColor: C.lav, borderStyle: "solid", borderWidth: 0, ...s }} />;
  const frameIn = tw(f, 46, 62, 1.25, 1, E.expo);

  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <AbsoluteFill style={{ overflow: "hidden" }}>
        <AbsoluteFill style={{ background: C.bg }} />
        <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 58%, rgba(123,44,255,0.55), transparent 62%)", opacity: 0.7 + 0.3 * kick(f, 6) }} />
        {/* perspective grid floor */}
        <div style={{ position: "absolute", left: -1040, top: 560, width: 4000, height: 1400, transformOrigin: "50% 0", transform: "perspective(700px) rotateX(70deg)", backgroundImage: `linear-gradient(${C.purple} 3px, transparent 3px), linear-gradient(90deg, ${C.purple} 3px, transparent 3px)`, backgroundSize: "140px 140px", backgroundPosition: `0 ${f * 5}px`, opacity: tw(f, 4, 30, 0, 0.55), maskImage: "linear-gradient(to bottom, transparent, black 40%)" }} />
        <AbsoluteFill style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ fontFamily: INTER, fontWeight: 900, fontSize: 1000, color: "transparent", WebkitTextStroke: `2px ${C.purple}`, opacity: 0.22, scale: tw(f, 0, end, 1.05, 1.3, (t) => t) }}>2.0</div>
        </AbsoluteFill>
        {[0, 5, LAST_HIT].map((d, i) => (
          <AbsoluteFill key={i} style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ width: 300, height: 300, borderRadius: "50%", border: `${i === 1 ? 8 : 14}px solid ${i === 1 ? C.purple : C.green}`, scale: tw(f, d, d + 26, 0, 8, E.out), opacity: tw(f, d, d + 26, 1, 0) }} />
          </AbsoluteFill>
        ))}
        <Particles f={f} />
        <AbsoluteFill style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", translate: shake(f, [0, GLITCH, LAST_HIT], 30) }}>
          <div style={{ scale: 1 + 0.05 * tw(f, LAST_HIT, LAST_HIT + 10, 1, 0) }}>
            <Logo f={f} />
          </div>
          <div style={{ width: 1040, height: 12, marginTop: 34, background: `linear-gradient(90deg, ${C.green}, ${C.purple})`, scale: `${tw(f, 22, 40, 0, 1, E.expo)} 1`, transformOrigin: "left", boxShadow: `0 0 30px ${C.green}` }} />
          <div style={{ display: "flex", alignItems: "center", gap: 28, marginTop: 44 }}>
            <div style={{ width: 22, height: 22, borderRadius: "50%", background: C.green, boxShadow: `0 0 24px ${C.green}`, scale: tw(f, 30, 36, 0, 1, E.back) * (0.8 + 0.3 * kick(f, 6)) }} />
            <div style={{ display: "flex", fontFamily: INTER, fontWeight: 800, fontSize: 92, letterSpacing: "0.32em", color: C.white }}>
              {SOON.split("").map((ch, i) => (
                <span key={i} style={{ display: "inline-block", whiteSpace: "pre", translate: `0 ${tw(f, 32 + i * 1.5, 44 + i * 1.5, 60, 0, E.expo)}px`, opacity: tw(f, 32 + i * 1.5, 38 + i * 1.5, 0, 1), color: f >= LAST_HIT && f < LAST_HIT + 8 ? C.green : C.white }}>{ch}</span>
              ))}
            </div>
          </div>
          <div style={{ marginTop: 26, height: 40, fontFamily: MONO, fontSize: 30, letterSpacing: "0.4em", color: C.lav }}>
            {TAG.slice(0, shown)}
            <span style={{ color: C.green, opacity: f % 16 < 8 ? 1 : 0 }}>▌</span>
          </div>
        </AbsoluteFill>
        <AbsoluteFill style={{ scale: frameIn, opacity: tw(f, 46, 52, 0, 1) }}>
          {corner({ left: 150, top: 110, borderLeftWidth: 5, borderTopWidth: 5 })}
          {corner({ right: 150, top: 110, borderRightWidth: 5, borderTopWidth: 5 })}
          {corner({ left: 150, bottom: 110, borderLeftWidth: 5, borderBottomWidth: 5 })}
          {corner({ right: 150, bottom: 110, borderRightWidth: 5, borderBottomWidth: 5 })}
        </AbsoluteFill>
        <AbsoluteFill style={{ background: C.white, opacity: tw(f, 0, 6, 0.9, 0) }} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

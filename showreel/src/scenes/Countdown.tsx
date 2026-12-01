import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { ANTON, b, C, E, MONO, shake, tw } from "../theme";

const NUMS = [
  { n: "3", bg: C.deep, fg: C.green },
  { n: "2", bg: C.green, fg: C.deep },
  { n: "1", bg: C.bg, fg: C.white },
];

export const Countdown: React.FC = () => {
  const f = useCurrentFrame();
  if (f < b(3)) {
    const i = Math.floor(f / b(1));
    const lf = f - b(i);
    const { n, bg, fg } = NUMS[i];
    const circ = 2 * Math.PI * 400;
    const split = tw(lf, 0, 10, 26, 0, E.out);
    return (
      <AbsoluteFill style={{ background: bg, display: "flex", alignItems: "center", justifyContent: "center", translate: shake(f, [0, b(1), b(2)], 26) }}>
        <svg width="1000" height="1000" style={{ position: "absolute" }}>
          <circle cx={500} cy={500} r={400} fill="none" stroke={fg} strokeOpacity={0.2} strokeWidth={10} />
          <circle cx={500} cy={500} r={400} fill="none" stroke={fg} strokeWidth={14} strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={circ * tw(lf, 0, b(1), 0, 1, (t) => t)} transform="rotate(-90 500 500)" />
        </svg>
        <div style={{ fontFamily: ANTON, fontSize: 760, lineHeight: 1, color: fg, scale: tw(lf, 0, 6, 1.7, 1, E.expo) * (1 + lf * 0.004), rotate: `${tw(lf, 0, 6, -14, 0, E.expo)}deg`, textShadow: `${-split}px 0 ${C.purple}, ${split}px 0 ${C.green}` }}>
          {n}
        </div>
        <div style={{ position: "absolute", bottom: 70, fontFamily: MONO, fontSize: 34, letterSpacing: "0.5em", color: fg, opacity: tw(lf, 2, 6, 0, 1) }}>
          {n === "1" ? "DAY TO GO" : "DAYS TO GO"}
        </div>
      </AbsoluteFill>
    );
  }
  // implosion: rings collapse into a point, then a breath of silence before the drop
  const lf = f - b(3);
  return (
    <AbsoluteFill style={{ background: C.bg, display: "flex", alignItems: "center", justifyContent: "center" }}>
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} style={{ position: "absolute", width: 300, height: 300, borderRadius: "50%", border: `6px solid ${i % 2 ? C.purple : C.green}`, scale: tw(lf, i * 1.2, i * 1.2 + 9, 5 + i, 0, E.in), opacity: tw(lf, i * 1.2, i * 1.2 + 3, 0, 1) }} />
      ))}
      <div style={{ width: 24, height: 24, borderRadius: "50%", background: C.white, boxShadow: `0 0 60px ${C.green}`, scale: tw(lf, 4, 12, 0, 1.6, E.back) * tw(lf, 12, 15, 1, 0.3) }} />
    </AbsoluteFill>
  );
};

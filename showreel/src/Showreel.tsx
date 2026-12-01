import React from "react";
import { AbsoluteFill, Html5Audio, Sequence, staticFile } from "remotion";
import { b, C, S } from "./theme";
import { BarsWipe, Grain, Hud, Vignette } from "./fx";
import { Hook } from "./scenes/Hook";
import { Shapes } from "./scenes/Shapes";
import { Type } from "./scenes/Type";
import { Geo } from "./scenes/Geo";
import { Tunnel } from "./scenes/Tunnel";
import { Countdown } from "./scenes/Countdown";
import { Finale } from "./scenes/Finale";

// a scene that starts `lead` frames early, underneath the outgoing scene's exit
const Scene: React.FC<{ from: number; to: number; lead?: number; children: React.ReactNode }> = ({ from, to, lead = 0, children }) => (
  <Sequence from={b(from) - lead} durationInFrames={b(to) - b(from) + lead}>
    {children}
  </Sequence>
);

export const DURATION = b(S.end);

export const Showreel: React.FC = () => (
  <AbsoluteFill style={{ background: C.bg }}>
    {/* later scenes first: outgoing scenes sit on top of incoming ones */}
    <Scene from={S.finale} to={S.end}><Finale /></Scene>
    <Scene from={S.count} to={S.finale}><Countdown /></Scene>
    <Scene from={S.tunnel} to={S.count}><Tunnel /></Scene>
    <Scene from={S.geo} to={S.tunnel} lead={12}><Geo lead={12} /></Scene>
    <Scene from={S.type} to={S.geo}><Type /></Scene>
    <Scene from={S.shapes} to={S.type} lead={b(1)}><Shapes lead={b(1)} /></Scene>
    <Scene from={S.hook} to={S.shapes}><Hook /></Scene>
    <Sequence from={b(S.tunnel) - 11} durationInFrames={22}><BarsWipe dur={22} /></Sequence>
    <Hud />
    <Vignette />
    <Grain />
    <Html5Audio src={staticFile("music.wav")} />
  </AbsoluteFill>
);

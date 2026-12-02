/* Tanah Lawan Api - choreography, world events, shots and the frame renderer. */
(function () {
  'use strict';
  const TLA = window.TLA;
  const { W, H, clamp, lerp, smooth, EASE, sample, snoise, vnoise, hash2, rng, makeCam, makeChar, evalPose, hipAt, drawChar,
    drawSky, drawMesas, drawGround, drawArenaLine, makeCrack, drawCracks, drawScorches, drawPillar, pillarHeight,
    pebblePos, drawPebble, drawEmitter, emitterDepth, drawFgRocks, speedLines, burstLines, debrisBurst, dustBurst, sparkBurst, smokeBurst,
    shakeAt, flameTongues, track, DEG } = TLA;

  /* ================= characters ================= */
  const TANAH_DIMS = { thigh: 0.46, shin: 0.46, torso: 0.6, upper: 0.33, fore: 0.31, headR: 0.18, neck: 0.24, foot: 0.18, footLift: 0.045, limb: 0.095, torso_w: 0.13, fist: 0.062, outline: 0 };
  const API_DIMS = { thigh: 0.48, shin: 0.48, torso: 0.58, upper: 0.33, fore: 0.32, headR: 0.165, neck: 0.225, foot: 0.17, footLift: 0.04, limb: 0.072, torso_w: 0.1, fist: 0.052, outline: 0.011 };

  const ts = (u, o) => Object.assign({ hip: [u, 0.74], lean: 12, hd: 0, aN: [0.42, 0.02, 0], aF: [-0.3, -0.18, 0], lN: [u + 0.5, 0, 1], lF: [u - 0.5, 0, 1], faN: 0, faF: 0, hsN: 0, hsF: 0 }, o || {});
  const as = (u, o) => Object.assign({ hip: [u, 0.84], lean: 8, hd: 0, aN: [0.3, 0.12, 0], aF: [0.18, 0.2, 0], lN: [u - 0.3, 0, 1], lF: [u + 0.32, 0, 1], faN: 0, faF: -8, dir: -1 }, o || {});

  // sample a pose function into linear keys
  function proc(t0, t1, fn, dt) {
    const out = [];
    dt = dt || 1 / 30;
    for (let t = t0; t <= t1 + 1e-6; t += dt) out.push([+t.toFixed(5), fn(t), 'lin']);
    return out;
  }
  // body-frame (fwd, up) -> world-aligned (fwd, up) for a lean angle in degrees
  function bodyRot(f, u, leanDeg) {
    const L = leanDeg * DEG;
    return [f * Math.cos(L) + u * Math.sin(L), -f * Math.sin(L) + u * Math.cos(L)];
  }

  /* ---- Tanah ---- */
  const TK = [];
  const tk = (t, o, e) => TK.push([t, o, e]);
  tk(0, ts(-3.4));
  tk(0.8, { aN: [0.42, 0.04, 0] });
  tk(2.0, { hip: [-3.4, 0.72], aN: [0.4, 0.24, 0], hsN: 2, aF: [-0.32, -0.08, 0] }, 'io3');
  tk(4.6, { aN: [0.44, 0.28, 0], hip: [-3.4, 0.73] });
  // S2: palm slam
  tk(5.0, { hip: [-3.4, 0.7], lean: 18, aN: [0.3, 0.35, 0] });
  tk(5.25, { hip: [-3.35, 0.66], lean: 22, aN: [0.16, 0.62, 0], aF: [-0.3, 0.02, 0] }, 'out2');
  tk(5.4, { hip: [-3.25, 0.52], lean: 40, aN: [-2.45, 0.03, 1], aF: [-0.38, 0.14, 0], lN: [-2.85, 0, 1], lF: [-3.95, 0, 1], hsN: 2 }, 'in3');
  tk(5.56, { hip: [-3.27, 0.49], lean: 42 }, 'out2');
  tk(6.6, { hip: [-3.27, 0.5], lean: 41 });
  tk(6.72, { hip: [-3.25, 0.46], lean: 44 }, 'out2');
  tk(8.3, { hip: [-3.27, 0.5], lean: 40 });
  tk(9.3, { hip: [-3.4, 0.72], lean: 12, aN: [0.45, 0.05, 0], aF: [-0.3, -0.16, 0] }, 'io3');
  tk(9.6, { aN: [0.45, -0.1, 0] });
  tk(10.5, { aN: [0.42, -0.22, 0], hip: [-3.4, 0.7] }, 'io3');
  tk(11.0, { aN: [0.42, 0.02, 0], hsN: 0, hip: [-3.4, 0.74] });
  // S3: the wall
  tk(11.6, { hip: [-3.4, 0.62], lean: 22, aN: [0.32, -0.42, 0], aF: [0.12, -0.46, 0], hsN: 2, hsF: 2 }, 'io2');
  tk(11.95, { hip: [-3.38, 0.8], lean: 5, aN: [0.42, 0.52, 0], aF: [0.28, 0.56, 0] }, 'out3');
  tk(12.3, { hip: [-3.35, 0.74], lean: 14, aN: [-2.76, 1.35, 1], aF: [0.3, 0.38, 0] }, 'io2');
  tk(12.45, { hip: [-3.43, 0.71], lean: 9 }, 'out2');
  tk(14.8, { hip: [-3.38, 0.74], lean: 13 });
  tk(15.4, { aN: [0.4, 0.1, 0], aF: [0.2, 0.05, 0] });
  // the answer: two stones rise beside him and he hurls them, one hand then the other
  tk(15.66, { hip: [-3.4, 0.68], lean: 16, aN: [0.34, 0.42, 0], aF: [0.12, 0.16, 0], hsN: 2 }, 'io2');
  tk(15.92, { hip: [-3.46, 0.73], lean: 6, aN: [-0.12, 0.28, 0], aF: [0.2, 0.22, 0] }, 'io2');
  tk(16.06, { hip: [-3.3, 0.65], lean: 26, aN: [0.68, 0.24, 0], aF: [-0.05, 0.3, 0], hsF: 2 }, 'outExpo');
  tk(16.2, { hip: [-3.27, 0.64], lean: 25, aN: [0.3, -0.02, 0], aF: [0.66, 0.32, 0] }, 'outExpo');
  tk(16.7, { hip: [-3.4, 0.71], lean: 15, aN: [0.42, 0.06, 0], aF: [-0.22, -0.12, 0], hsN: 0, hsF: 0 }, 'io2');
  tk(17.0, { aN: [0.42, 0.02, 0], aF: [-0.3, -0.18, 0], hsN: 0, hsF: 0, hip: [-3.4, 0.74], lean: 12 });
  for (const pt of [17.5, 19.3, 21.1]) {
    tk(pt - 0.3, { hip: [-3.4, 0.66], lean: 20, aN: [0.2, -0.3, 0], hsN: 2 });
    tk(pt - 0.02, { hip: [-3.35, 0.7], lean: 25, aN: [0.62, 0.25, 0] }, 'outExpo');
    tk(pt + 0.6, { hip: [-3.38, 0.72], lean: 16, aN: [0.5, 0.15, 0] });
  }
  tk(23.5, { hip: [-3.4, 0.74], lean: 12, aN: [0.45, 0.06, 0], hsN: 0 });
  tk(24.6, { aN: [0.5, 0.1, 0], hsN: 2 });
  tk(25.0, { aN: [0.55, 0.0, 0], lean: 18, hip: [-3.4, 0.7] });
  // S6: the jerk
  tk(31.55, { aN: [0.35, -0.34, 0], hip: [-3.4, 0.65], lean: 23 }, 'io2');
  tk(31.8, { aN: [0.26, 0.62, 0], hip: [-3.37, 0.79], lean: 5, hd: 10, aF: [-0.1, -0.1, 0] }, 'outExpo');
  tk(32.2, { aN: [0.3, 0.58, 0], hip: [-3.4, 0.76] }, 'out2');
  tk(36.9, { aN: [0.3, 0.55, 0], hip: [-3.4, 0.74], lean: 8 });
  tk(37.05, { aN: [0.18, 0.66, 0], hip: [-3.38, 0.8], lean: 3, hd: 20 }, 'outExpo');
  tk(38.6, { hd: 35, lean: -2, aN: [0.25, 0.5, 0], aF: [0.1, -0.2, 0] });
  tk(41.0, { hd: 48, lean: -6, hip: [-3.4, 0.76], aN: [0.3, 0.25, 0], aF: [0.15, 0.1, 0], hsN: 0 });
  // heavy steps back while looking up (42.0 - 44.4)
  const stepsT = [[42.0, 'lF', -3.95, -4.3], [42.6, 'lN', -2.85, -3.45], [43.3, 'lF', -4.3, -4.65], [43.9, 'lN', -3.45, -3.75]];
  let hipU = -3.4;
  for (const [t0, foot, from, to] of stepsT) {
    hipU -= 0.2;
    const mid = {}; mid[foot] = [(from + to) / 2, 0.13, 1]; mid.hip = [hipU + 0.1, 0.78];
    const end = {}; end[foot] = [to, 0, 1]; end.hip = [hipU, 0.73];
    tk(t0 + 0.2, mid, 'out2');
    tk(t0 + 0.42, end, 'in2');
  }
  tk(44.6, { hd: 42, lean: -8, aN: [0.3, 0.32, 0], aF: [0.2, 0.36, 0], hip: [-4.2, 0.74] });
  // S8: fire wave and the jump back
  tk(45.0, { hd: 38, lean: -6 });
  tk(45.5, { hd: 18, lean: -14, aN: [0.14, 0.44, 0], aF: [0.04, 0.5, 0], hip: [-4.28, 0.76] }, 'out3');
  tk(46.0, { hip: [-4.25, 0.55], lean: 24, hd: 5, aN: [0.0, -0.32, 0], aF: [-0.26, -0.36, 0] }, 'io2');
  tk(46.4, { hip: [-4.32, 0.63], lean: 10, aN: [-0.22, -0.5, 0], aF: [-0.32, -0.45, 0] }, 'in2');
  tk(46.85, { hip: [-5.48, 0.85], lean: -12, hd: 0, aN: [0.36, 0.36, 0], aF: [0.2, 0.46, 0], lN: [0.25, -0.62, 0], lF: [-0.05, -0.7, 0] }, 'lin');
  tk(47.3, { hip: [-6.68, 0.62], lean: 24, aN: [0.4, 0.0, 0], aF: [-0.2, 0.1, 0], lN: [-6.42, 0, 1], lF: [-7.02, 0, 1] }, 'lin');
  tk(47.5, { hip: [-6.72, 0.47], lean: 33, aN: [0.45, -0.3, 0], aF: [-0.1, -0.2, 0] }, 'out2');
  tk(48.2, { hip: [-6.72, 0.7], lean: 18, hd: -30 }, 'io2');
  tk(49.0, { hd: -36, lean: 22 });
  tk(50.0, { hd: -8, lean: 14 });
  tk(51.5, { hip: [-6.72, 0.66], lean: 26, hd: -25, aN: [0.15, -0.42, 0], aF: [-0.05, -0.45, 0] }, 'io3');
  tk(52.6, { hip: [-6.75, 0.64], lean: 28, hd: -28 });
  tk(52.85, { lN: [-6.75, 0.12, 1], hip: [-6.85, 0.68] }, 'out2');
  tk(53.1, { lN: [-6.95, 0, 1], hip: [-7.0, 0.64] }, 'in2');
  tk(54.0, { hip: [-7.0, 0.63], lean: 28, hd: -28 });
  // S9: drops to sit
  tk(54.4, { hip: [-7.02, 0.6], lean: 30 });
  tk(55.3, { hip: [-7.28, 0.2], lean: -5, hd: -22, aN: [-0.15, -0.62, 0], aF: [-0.3, -0.55, 0], lN: [-6.66, 0, 1], lF: [-6.76, 0, 1], faN: 40, faF: 34 }, 'io2');
  tk(56.0, { hip: [-7.28, 0.18], lean: 2, hd: -30 });
  tk(60.0, { lean: 6, hd: -34 });

  const tanah = makeChar({
    name: 'tanah', dir0: 1, dims: TANAH_DIMS, keys: TK,
    jumps: [{ t0: 46.4, t1: 47.3, h: 0.75 }],
    colors: { body: '#1c1815', far: '#1c1815' },
    scarf: {
      drop: [55.3, 1.3],
      fill: '#6e8b3d', shade: '#4f6b2a', ink: '#2a3317',
      tails: [
        { n: 12, seg: 0.085, w0: 0.13, w1: 0.08, off: 0.05, ph: 0, seed: 3 },
        { n: 9, seg: 0.078, w0: 0.11, w1: 0.07, off: -0.2, ph: 1.7, seed: 5 },
      ],
    },
    wind: (t) => {
      let w = 0.72 + 0.18 * snoise(t * 0.7, 2) + 0.1 * snoise(t * 2.3, 4);
      if (t > 54) w *= 1 - smooth(55.2, 56.8, t);
      return clamp(w, 0, 1);
    },
    mod(t, P) {
      if (t < 46.3 || t > 48.5) P.hip[1] += 0.012 * Math.sin((t * 2 * Math.PI) / 2.6);
    },
    handMod(t, k, tg, P) {
      if (k === 'aN' && t > 32.0 && t < 37.0) return [tg[0] + 0.012 * snoise(t * 30, 5), tg[1] + 0.012 * snoise(t * 33, 6)];
      return tg;
    },
  });

  /* ---- Api ---- */
  const AK = [];
  const ak = (t, o, e) => AK.push([t, o, e]);
  ak(0, as(3.4, { aN: [0.18, -0.2, 0], aF: [0.08, -0.24, 0], lean: 4, hip: [3.4, 0.86] }));
  ak(2.2, { aN: [0.15, -0.05, 0], aF: [0.05, -0.08, 0], hip: [3.4, 0.8], lean: 10 }, 'io2');
  ak(2.7, { aN: [0.34, 0.16, 0], aF: [0.22, 0.24, 0], hip: [3.4, 0.84], lean: 7 }, 'out3');
  ak(5.0, { lN: [3.1, 0, 1], lF: [3.72, 0, 1] });
  ak(5.62, { hip: [1.18, 0.78], lean: -10, hd: 0, aN: [-0.1, 0.1, 0], aF: [-0.3, 0.2, 0], lN: [0.9, 0, 1], lF: [1.46, 0, 1], faN: 10, faF: 0 }, 'out2');
  ak(5.85, { hip: [1.16, 0.83], lean: 6, aN: [0.3, 0.14, 0], aF: [0.18, 0.22, 0], faN: 0, faF: -8 });
  ak(5.95, { hd: -24, lean: 12 });
  ak(6.15, { hip: [1.18, 0.62], lean: 18, hd: -8, aN: [0.1, -0.25, 0], aF: [-0.05, -0.3, 0] }, 'out2');
  ak(6.45, { hip: [1.24, 0.74], lean: -6, aN: [0.0, 0.35, 0], aF: [-0.1, 0.4, 0] }, 'in2');
  ak(6.9, { hip: [1.78, 0.95], lean: -22, hd: 12, aN: [0.25, 0.3, 0], aF: [-0.2, 0.35, 0], lN: [0.18, -0.5, 0], lF: [-0.12, -0.45, 0], faN: -40, faF: -45 }, 'lin');
  ak(7.35, { hip: [2.32, 0.8], lean: 10, hd: 0, aN: [0.45, 0.28, 0], aF: [-0.42, 0.32, 0], lN: [2.22, 0, 1], lF: [0.05, -0.32, 0], faN: -10, faF: -30 }, 'lin');
  ak(7.52, { hip: [2.3, 0.7], lean: 16 }, 'out2');
  ak(7.9, { hip: [2.31, 0.8], lean: 9, aN: [0.4, 0.2, 0], aF: [-0.34, 0.26, 0] });
  ak(8.25, { lF: [2.62, 0, 1], faF: -8, faN: 0, hip: [2.4, 0.84], aN: [0.3, 0.12, 0], aF: [0.18, 0.2, 0], lean: 8 });
  ak(10.0, { aN: [0.34, 0.16, 0], aF: [0.2, 0.24, 0], hd: 4 });
  ak(10.9, { hip: [2.42, 0.82] });
  ak(11.3, { hip: [2.46, 0.63], lean: 34, aN: [0.22, -0.1, 0], aF: [-0.3, -0.04, 0], hd: 8 }, 'io2');
  // procedural run: hip eases in, feet alternate planted / swinging
  function makeRun(R0, R1, U0, U1, per, firstFoot) {
    const hip = (t) => { const q = clamp((t - R0) / (R1 - R0), 0, 1); return lerp(U0, U1, EASE.in2(q) * 0.35 + q * 0.65); };
    const foot = (t, off) => {
      const st = per * 0.36;
      const ph = (t - R0) / per + off;
      const n = Math.floor(ph), f = ph - n;
      const tc = R0 + (n - off) * per;
      const uc = n === 0 && off === 0 ? firstFoot : hip(Math.max(R0, tc)) - 0.24;
      if (f < st / per) return [uc, 0, 1];
      const sw = (f - st / per) / (1 - st / per);
      const un = hip(Math.min(R1, tc + per)) - 0.24;
      return [lerp(uc, un, EASE.io2(sw)), 0.3 * Math.sin(Math.PI * sw) + 0.02, 1];
    };
    return { hip, foot };
  }
  // S2: Api dashes in (5.0 - 5.6)
  const DASH = makeRun(5.0, 5.6, 3.4, 1.2, 0.27, 3.1);
  for (const k of proc(5.0 + 1 / 30, 5.58, (t) => {
    const pump = Math.sin(((t - 5.0) / 0.27) * Math.PI * 2);
    return { hip: [DASH.hip(t), 0.8 + 0.04 * Math.abs(Math.sin(((t - 5.0) / 0.135) * Math.PI))], lean: 26, hd: 4,
      aN: [0.25 * pump + 0.05, 0.02, 0], aF: [-0.25 * pump, 0.05, 0], lN: DASH.foot(t, 0), lF: DASH.foot(t, 0.5), faN: -10, faF: -10 };
  })) ak(k[0], k[1], k[2]);
  // the charge: 11.45 - 12.3
  const RUN = makeRun(11.45, 12.3, 2.35, -1.1, 0.3, 2.2);
  for (const k of proc(11.45, 12.3 - 0.001, (t) => {
    const s2 = (t - 11.45) / 0.85;
    const bob = 0.05 * Math.abs(Math.sin(((t - 11.45) / 0.15) * Math.PI));
    const pump = Math.sin(((t - 11.45) / 0.3) * Math.PI * 2);
    const punchPull = smooth(11.86, 12.1, t), punch = smooth(12.12, 12.3, t);
    return {
      hip: [RUN.hip(t), 0.78 + bob - 0.05 * punchPull], lean: lerp(30, 22, s2), hd: 6,
      aN: punch > 0 ? [lerp(-0.28, 0.66, EASE.out3(punch)), lerp(0.1, 0.05, punch), 0] : [lerp(0.25 * pump, -0.28, punchPull), lerp(0.02, 0.1, punchPull), 0],
      aF: [lerp(-0.25 * pump, 0.25, punchPull), lerp(0.04, -0.02, punchPull), 0],
      lN: RUN.foot(t, 0), lF: RUN.foot(t, 0.5), faN: -10, faF: -10,
    };
  })) ak(k[0], k[1], k[2]);
  ak(12.3, { hip: [-1.1, 0.78], lean: 22, aN: [-1.92, 1.3, 1], aF: [0.25, -0.02, 0], lN: [-1.4, 0, 1], lF: [-0.62, 0.12, 1] }, 'lin');
  ak(12.38, { hip: [-0.98, 0.82], lean: 4, aN: [0.42, 0.24, 0], aF: [0.2, 0.3, 0], lN: [-1.38, 0, 1], lF: [-0.7, 0.05, 1] }, 'out2');
  ak(12.66, { hip: [-0.02, 0.95], lean: -26, hd: 16, aN: [0.3, 0.46, 0], aF: [-0.22, 0.5, 0], lN: [0.35, -0.55, 0], lF: [0.15, -0.6, 0], faN: -30, faF: -35 }, 'lin');
  ak(12.95, { hip: [0.95, 0.62], lean: 20, hd: 0, aN: [0.42, 0.05, 0], aF: [-0.3, 0.1, 0], lN: [0.68, 0, 1], lF: [1.24, 0, 1], faN: 0, faF: -10 }, 'lin');
  ak(13.5, { hip: [1.56, 0.6], lean: 22, lN: [1.3, 0, 1], lF: [1.86, 0, 1] }, 'out2');
  ak(13.95, { hip: [1.6, 0.68], lean: 13 });
  ak(14.05, { hip: [1.62, 0.62], lean: 15 }, 'out2');
  ak(14.45, as(2.0, { lN: [1.72, 0, 1], lF: [2.3, 0, 1], hip: [2.0, 0.76] }), 'lin');
  ak(14.7, { hip: [2.0, 0.83] }, 'out2');
  ak(14.8, { hip: [2.04, 0.79], lean: 14, aN: [0.04, 0.18, 0], aF: [0.16, 0.22, 0] }, 'io2');
  ak(14.88, { hip: [1.95, 0.78], lean: 21, aN: [0.62, 0.2, 0], aF: [0.06, 0.2, 0] }, 'outExpo');
  ak(15.03, { hip: [1.99, 0.79], lean: 15, aN: [0.28, 0.16, 0], aF: [0.0, 0.2, 0] }, 'io2');
  ak(15.12, { hip: [1.93, 0.77], lean: 22, aN: [0.18, 0.12, 0], aF: [0.6, 0.24, 0] }, 'outExpo');
  ak(15.35, { hip: [2.0, 0.82], lean: 9, aN: [0.3, 0.12, 0], aF: [0.18, 0.2, 0] }, 'io2');
  ak(15.95, { hd: 4 });
  ak(16.12, { hip: [2.0, 0.76], lean: 12, aN: [0.16, 0.5, 0], aF: [0.22, 0.3, 0], hd: 2 }, 'io2');
  ak(16.28, { hip: [1.97, 0.74], lean: 18, aN: [0.6, 0.02, 0] }, 'outExpo');
  ak(16.36, { hip: [2.04, 0.6], lean: 32, hd: -10, aN: [0.44, -0.12, 0], aF: [0.1, 0.36, 0] }, 'out2');
  ak(16.5, { hip: [2.06, 0.56], lean: 34 });
  ak(16.8, { hip: [2.0, 0.8], lean: 8, hd: 0, aN: [0.32, 0.14, 0], aF: [0.18, 0.2, 0] }, 'io2');
  // S4: three hops
  const hops = [[17.4, 2.0, 3.2], [19.2, 3.2, 4.4], [21.0, 4.4, 5.55]];
  for (let i = 0; i < hops.length; i++) {
    const [t0, from, to] = hops[i];
    ak(t0 - 0.15, { hip: [from + 0.02, 0.84] });
    ak(t0 - 0.05, { hip: [from + 0.03, 0.68], lean: 15, aN: [0.1, -0.15, 0], aF: [0.0, -0.2, 0] }, 'out2');
    ak(t0, { hip: [from + 0.06, 0.76], lean: 4 }, 'in2');
    const tm = t0 + (i === 2 ? 0.28 : 0.25), t1 = t0 + (i === 2 ? 0.55 : 0.5);
    ak(tm, { hip: [(from + to) / 2, 0.92], lean: -14, hd: 6, aN: [0.36, 0.3, 0], aF: [0.1, 0.42, 0], lN: [0.22, -0.55, 0], lF: [-0.05, -0.6, 0], faN: -35, faF: -40 }, 'lin');
    const land = i === 2 ? { lN: [5.3, 0, 1], lF: [5.84, 0, 1] } : { lN: [to - 0.28, 0, 1], lF: [to + 0.3, 0, 1] };
    ak(t1, Object.assign({ hip: [to, 0.74], lean: 12, hd: 0, aN: [0.42, 0.05, 0], aF: [-0.25, 0.2, 0], faN: -5, faF: -18 }, land), 'lin');
    if (i < 2) {
      ak(t1 + 0.18, { hip: [to, 0.68], lean: 15 }, 'out2');
      ak(t1 + 0.7, { hip: [to, 0.83], lean: 8, aN: [0.3, 0.12, 0], aF: [0.18, 0.2, 0], faF: -8 });
    }
  }
  // teeter at the line
  ak(21.7, { hip: [5.62, 0.8], lean: -12, aN: [0.42, 0.42, 0], aF: [-0.12, 0.56, 0], lN: [5.3, 0.05, 1], faN: 18 }, 'out2');
  ak(21.95, { hip: [5.58, 0.79], lean: 16, aN: [0.52, 0.1, 0], aF: [0.32, 0.3, 0], lN: [5.3, 0, 1], faN: 0 });
  ak(22.25, { hip: [5.6, 0.8], lean: -5, aN: [0.2, 0.5, 0], aF: [0.45, 0.14, 0] });
  ak(22.6, { hip: [5.57, 0.8], lean: 10, aN: [0.36, 0.14, 0], aF: [0.22, 0.2, 0] });
  ak(22.9, { hip: [5.56, 0.8], lean: 9, aN: [0.3, 0.1, 0], aF: [0.2, 0.18, 0], faF: 0 });
  ak(23.4, { hd: -10 });
  // S5: the sign
  ak(24.0, { hd: -6 });
  ak(24.9, { hd: -18, lean: 13 });
  ak(26.0, { hip: [5.62, 0.82], lean: 4, hd: -14 });
  ak(26.22, { lN: [5.3, 0.035, 1], faN: -32 }, 'in2');
  ak(26.55, { lN: [5.42, 0.21, 1], faN: -22, hip: [5.65, 0.84], lean: 0, aN: [0.36, 0.3, 0], aF: [-0.1, 0.36, 0] }, 'out2');
  ak(26.68, { lN: [5.43, 0.225, 1], hip: [5.66, 0.85] }, 'out3');
  ak(27.6, { lN: [5.43, 0.22, 1] });
  ak(28.4, { hd: -30, lean: 8 });
  ak(28.55, { hd: -4, lean: 2 }, 'outExpo');
  ak(28.95, { hd: -14, lean: 7, aN: [0.4, 0.22, 0] });
  ak(29.9, { hd: -16, lean: 9 });
  // S6: steps onto the crack, crouches, rides the slab
  ak(30.5, { lN: [5.2, 0.26, 1], lean: 13, hd: -10 }, 'io2');
  ak(30.7, { lN: [5.18, 0, 1], hip: [5.45, 0.78], lean: 15, faN: 0 }, 'in3');
  ak(30.86, { lF: [5.7, 0.12, 1], hip: [5.42, 0.78] }, 'out2');
  ak(31.02, { lF: [5.58, 0, 1], hip: [5.38, 0.77], faF: 0 }, 'in2');
  ak(31.6, { hip: [5.38, 0.52], lean: 24, aN: [0.38, -0.12, 0], aF: [-0.3, -0.05, 0], hd: -4 }, 'io2');
  ak(34.5, { lean: 20, aN: [0.42, -0.04, 0], aF: [-0.36, 0.05, 0] });
  ak(36.8, { hip: [5.38, 0.5], lean: 22, aN: [0.38, -0.1, 0], aF: [-0.3, -0.03, 0] });
  ak(37.3, { hip: [5.38, 0.4], lean: 28, aN: [0.3, -0.34, 0], aF: [-0.2, -0.3, 0] }, 'out2');
  ak(38.2, { hip: [5.38, 0.42], lean: 30 });
  ak(38.36, { hip: [5.32, 0.62], lean: 18, aN: [0.2, 0.0, 0], aF: [0.0, 0.05, 0] }, 'io2');
  const TL = 38.5; // launch: lift() rebases to world height here
  ak(TL, { hip: [5.16, 0.92], lean: 0, aN: [0.25, 0.5, 0], aF: [0.05, 0.55, 0], faN: -45, faF: -50 }, 'out2');
  const P4H = 6.8;
  // flight with a front flip, then the hang above Tanah
  const flightHip = (t) => {
    if (t <= 41.6) {
      const s = (t - TL) / (41.6 - TL);
      const u = lerp(5.16, -1.2, s);
      const y = lerp(0.92 + P4H, 8.4, s) + 4 * 2.4 * s * (1 - s);
      return [u, y];
    }
    const s = (t - 41.6) / (45.3 - 41.6);
    return [lerp(-1.2, -0.95, EASE.out2(s)), lerp(8.4, 4.6, EASE.in2(s))];
  };
  for (const k of proc(TL + 0.0005, 45.3, (t) => {
    const hp = flightHip(t);
    const flip = smooth(38.75, 40.35, t) * 360;
    const tuck = Math.sin(clamp((t - 38.7) / 1.8, 0, 1) * Math.PI);
    const lean = flip + lerp(0, -16, smooth(40.3, 41.2, t));
    const charge = smooth(44.5, 45.25, t);
    const fN = bodyRot(lerp(0.12, 0.3, tuck), lerp(-0.85, -0.36, tuck), lean);
    const fF = bodyRot(lerp(-0.08, 0.2, tuck), lerp(-0.8, -0.42, tuck), lean);
    const hN = bodyRot(lerp(0.3, 0.34, tuck), lerp(0.45, -0.18, tuck), lean);
    const hF = bodyRot(lerp(0.1, 0.3, tuck), lerp(0.5, -0.2, tuck), lean);
    const hang = smooth(40.4, 41.3, t);
    return {
      hip: hp, lean, hd: lerp(0, -12, hang),
      lN: [hp[0] - fN[0], hp[1] + lerp(fN[1], -0.62, hang * 0.6), 1], lF: [hp[0] - fF[0], hp[1] + lerp(fF[1], -0.55, hang * 0.6), 1],
      aN: [lerp(lerp(hN[0], 0.32, hang), -0.12, charge), lerp(lerp(hN[1], 0.3, hang), 0.56, charge), 0],
      aF: [lerp(lerp(hF[0], -0.25, hang), -0.2, charge), lerp(lerp(hF[1], 0.4, hang), 0.5, charge), 0],
      faN: -40, faF: -45,
    };
  }, 1 / 30)) ak(k[0], k[1], k[2]);
  // S8: the fire wave, recoil and landing
  ak(45.42, { hip: [-0.93, 4.55], lean: 30, hd: -22, aN: [0.36, -0.46, 0], aF: [0.28, -0.52, 0] }, 'outExpo');
  ak(46.4, { hip: [-0.95, 4.35], lean: 34, hd: -24, aN: [0.38, -0.47, 0], aF: [0.3, -0.53, 0] });
  const VY = 2.8, VX = -0.8, TAU = (VY + Math.sqrt(VY * VY + 4 * 4.9 * (4.35 - 0.6))) / 9.8;
  for (const k of proc(46.4 + 1 / 30, 46.4 + TAU - 0.01, (t) => {
    const tau = t - 46.4;
    const y = 4.35 + VY * tau - 4.9 * tau * tau;
    const s = tau / TAU;
    const u = -0.95 + VX * tau;
    return {
      hip: [u, Math.max(0.6, y)], lean: lerp(34, 6, s), hd: lerp(-24, 0, s),
      aN: [lerp(0.38, 0.45, s), lerp(-0.47, 0.32, s), 0], aF: [lerp(0.3, -0.35, s), lerp(-0.53, 0.4, s), 0],
      lN: [u - lerp(0.25, 0.32, s), Math.max(0, y - lerp(0.7, 0.8, s)), 1],
      lF: [u + lerp(0.12, 0.3, s), Math.max(0, y - lerp(0.55, 0.8, s)), 1],
      faN: lerp(-35, -10, s), faF: lerp(-40, -15, s),
    };
  })) ak(k[0], k[1], k[2]);
  const AL = 46.4 + TAU, AU = -0.95 + VX * TAU; // Api lands here
  ak(AL, { hip: [AU, 0.62], lean: 22, lN: [AU - 0.32, 0, 1], lF: [AU + 0.32, 0, 1], aN: [0.42, 0.1, 0], aF: [-0.3, 0.2, 0], faN: 0, faF: -15 }, 'lin');
  ak(AL + 0.18, { hip: [AU, 0.46], lean: 34, aN: [AU - 0.64, 0.03, 1], aF: [-0.34, 0.22, 0], hsN: 2 }, 'out2');
  ak(48.6, { hip: [AU, 0.48], lean: 30 });
  ak(49.3, as(AU, { lN: [AU - 0.32, 0, 1], lF: [AU + 0.32, 0, 1], hip: [AU, 0.84], hsN: 0, aN: [0.24, 0.0, 0], aF: [0.12, 0.04, 0], lean: 6 }), 'io3');
  ak(56.6, { aN: [0.22, 0.0, 0] });
  ak(57.3, { aN: [0.1, 0.6, 0], hsN: 1, lean: 3, hd: 6 }, 'out3');
  ak(57.6, { aN: [0.11, 0.58, 0] }, 'io2');
  ak(58.0, { hd: 4 });
  ak(58.12, { hd: 16, lean: -2 }, 'outExpo');
  ak(60, { aN: [0.11, 0.6, 0], hd: 14, lean: -1 });

  const api = makeChar({
    name: 'api', dir0: -1, dims: API_DIMS, keys: AK,
    jumps: [
      { t0: 6.45, t1: 7.35, h: 1.25 }, { t0: 12.38, t1: 12.95, h: 0.55 }, { t0: 14.05, t1: 14.45, h: 0.3 },
      { t0: 17.4, t1: 17.9, h: 0.62 }, { t0: 19.2, t1: 19.7, h: 0.66 }, { t0: 21.0, t1: 21.55, h: 0.72 },
    ],
    colors: { body: '#d8402b', far: '#b02e1f' },
    outline: '#4a120b',
    lift: (t) => (t >= 31.9 && t <= TL ? pillarHeight(P4, t) : 0),
    mod(t, P) {
      // light bounce on the balls of the feet while waiting
      const b = (smooth(0.2, 0.8, t) * (1 - smooth(2.1, 2.3, t))) + (smooth(3.1, 3.6, t) * (1 - smooth(4.8, 4.95, t))) +
        (smooth(8.6, 9.0, t) * (1 - smooth(10.7, 10.9, t))) + (smooth(18.4, 18.6, t) * (1 - smooth(19.05, 19.12, t))) +
        (smooth(15.4, 15.55, t) * (1 - smooth(15.95, 16.08, t))) + (smooth(16.85, 16.95, t) * (1 - smooth(17.05, 17.2, t)));
      if (b > 0) {
        const ph = 0.5 - 0.5 * Math.cos(t * 2 * Math.PI * 2.2);
        P.hip[1] -= 0.04 * b * ph;
        P.faF -= 10 * b * (1 - ph);
        P.faN -= 8 * b * (1 - ph);
      }
    },
    footMod(t, k, tg) {
      if (k === 'lN' && t > 26.68 && t < 30.5) return [tg[0] + 0.004 * snoise(t * 22, 3), tg[1] + 0.004 * snoise(t * 25, 4)];
      return tg;
    },
    handMod(t, k, tg) {
      return tg;
    },
    flames: {
      hands(t, k) {
        let v = 0;
        const ign = clamp((t - 2.72) / 0.18, 0, 1);
        v = ign * (1 + 0.45 * Math.exp(-Math.max(0, t - 2.9) * 4));
        if (t > 11.3 && t < 13.2) v *= 1 + 0.5 * smooth(11.3, 11.9, t) * (1 - smooth(12.4, 13.2, t));
        if (t > 23.8 && t < 30) v *= 0.7 + 0.6 * Math.exp(-Math.max(0, t - 28.6) * 2.5) * (t > 28.55 ? 1 : 0);
        if (t > 44.3 && t < 46.6) v *= 1 + 0.7 * smooth(44.3, 45.2, t) * (1 - smooth(46.2, 46.6, t));
        if (t > 48.5) v *= 0.75;
        if (t > 56.6) v *= 1 - smooth(56.6, 57.2, t);
        return v;
      },
      feet(t) {
        let v = 0.42 + 0.1 * snoise(t * 3, 9);
        if ((t > 11.45 && t < 12.4) || (t > 5.0 && t < 5.6)) v = 0.8;
        if (t > 24 && t < 30) v = 0.32;
        if (t > 37 && t < 38.6) v = 0.75;
        if (t > 56.6) v *= 1 - 0.5 * smooth(56.6, 57.4, t);
        return v;
      },
    },
  });
  // Api's depth: steps aside out of the pillar's way, then back on the line of the fight
  const apiZ = track([[0, 0], [6.45, 0, 'lin'], [7.35, -0.9, 'lin'], [11.45, -0.9], [12.1, 0, 'io2']]);
  Object.defineProperty(api, 'z', { get() { return apiZ(TLA.__t || 0); } });
  Object.defineProperty(tanah, 'z', { get() { return 0.25; } });

  /* ---- the next challenger (wordless tease): lightning strikes outside the ring at 58.0 and 58.3 ---- */
  const VU = 14.0, VZ = 9.0, STRIKE1 = 58.0, STRIKE2 = 58.3, EYES = 59.38;
  const VK = [];
  const vk = (t, o, e) => VK.push([t, o, e]);
  vk(0, { hip: [VU + 0.08, 0.44], lean: 38, hd: -22, dir: -1, aN: [VU - 0.42, 0.02, 1], aF: [-0.36, 0.12, 0], lN: [VU - 0.28, 0, 1], lF: [VU + 0.48, 0.02, 1], faN: 0, faF: 30, hsN: 2 });
  vk(58.75, { hd: -16 });
  vk(58.98, { hd: 4, lean: 30 }, 'outExpo');
  vk(59.42, { hip: [VU + 0.02, 0.86], lean: 6, hd: 2, aN: [0.24, -0.36, 0], aF: [0.08, -0.42, 0], lN: [VU - 0.28, 0, 1], lF: [VU + 0.3, 0, 1], faF: 0, hsN: 0 }, 'io3');
  vk(59.62, { aN: [0.36, -0.12, 0], hsN: 2, lean: 9 }, 'outExpo');
  vk(60.01, { aN: [0.37, -0.1, 0], hd: 3 });
  const volt = makeChar({ name: 'volt', dir0: -1, dims: TANAH_DIMS, keys: VK, colors: { body: '#161a2a', far: '#161a2a' } });
  Object.defineProperty(volt, 'z', { get() { return VZ; } });
  const BOLT = { core: '#f4fbff', mid: '#7cc6ff', ink: '#132a55' };
  // a jagged bolt between two screen points, re-forked at 15 fps so it flickers
  function drawBolt(ctx, a, b, w, seed, t, forks) {
    const k = Math.floor(t * 15);
    const n = 13, dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
    const pts = [a];
    for (let i = 1; i < n; i++) {
      const s = i / n, j = (hash2(i + k * 31, seed) - 0.5) * L * 0.09 * Math.sin(Math.PI * s + 0.3);
      pts.push([a[0] + dx * s + nx * j, a[1] + dy * s + ny * j]);
    }
    pts.push(b);
    const paths = [pts];
    for (let f = 0; f < (forks || 0); f++) {
      const i0 = 2 + Math.floor(hash2(f + k * 7, seed + 5) * (n - 5)), p0 = pts[i0];
      const side = hash2(f, seed + 9) < 0.5 ? -1 : 1, fl = L * (0.12 + 0.1 * hash2(f + k, seed + 3));
      const fp = [p0];
      for (let i = 1; i <= 4; i++) fp.push([p0[0] + (dx / L * 0.6 + nx * side * 0.8) * fl * i / 4 + (hash2(i + f * 9 + k, seed + 11) - 0.5) * fl * 0.3, p0[1] + (dy / L * 0.6 + ny * side * 0.8) * fl * i / 4]);
      paths.push(fp);
    }
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const [col, ww] of [[BOLT.ink, w + 5], [BOLT.mid, w], [BOLT.core, w * 0.42]]) {
      ctx.strokeStyle = col;
      paths.forEach((ps, pi) => {
        ctx.lineWidth = pi ? ww * 0.5 : ww;
        ctx.beginPath(); ctx.moveTo(ps[0][0], ps[0][1]);
        for (let i = 1; i < ps.length; i++) ctx.lineTo(ps[i][0], ps[i][1]);
        ctx.stroke();
      });
    }
    ctx.restore();
  }
  // short crackling arcs between points on the figure
  function crackle(ctx, S, P, t, amt, mpx) {
    if (amt <= 0) return;
    const k = Math.floor(t * 15);
    const joints = [P.aN.hand, P.aF.hand, P.aN.elbow, P.lN.ankle, P.lF.ankle, P.aF.elbow, P.lF.knee, P.hip];
    const n = Math.round(2 + 4 * amt);
    for (let i = 0; i < n; i++) {
      const j = joints[Math.floor(hash2(i + k * 13, 401) * joints.length)];
      const a = hash2(i + k * 17, 402) * Math.PI * 2, len = (0.18 + 0.22 * hash2(i + k, 403)) * amt;
      const p0 = S(j), p1 = S([j[0] + Math.cos(a) * len, j[1] + Math.sin(a) * len]);
      if (!p0 || !p1) continue;
      drawBolt(ctx, p0, p1, Math.max(1.5, mpx * 0.012), 410 + i, t, 0);
    }
  }
  function drawVolt(ctx, cam, t) {
    if (t < STRIKE2) return;
    const P = drawChar(ctx, cam, volt, t);
    if (!P) return;
    const rx = cam.right[0], rz = cam.right[2], hu = P.hip[0];
    const S = (q) => { const p = cam.proj(hu + (q[0] - hu) * rx, q[1], VZ + (q[0] - hu) * rz); return p ? [p[0], p[1]] : null; };
    const hp = cam.proj(P.hip[0], P.hip[1], VZ), mpx = hp ? cam.f / hp[2] : 100;
    // two jagged tufts on the head: the silhouette reads as lightning
    const hd = S(P.head);
    if (hd) {
      const r = TANAH_DIMS.headR * mpx;
      ctx.save(); ctx.lineJoin = 'miter';
      for (const [ox, h] of [[0.15, 1.0], [0.55, 0.8]]) {
        ctx.beginPath();
        ctx.moveTo(hd[0] + r * (ox - 0.35), hd[1] - r * 0.85);
        ctx.lineTo(hd[0] + r * (ox + 0.2), hd[1] - r * (1.35 + 0.5 * h));
        ctx.lineTo(hd[0] + r * (ox + 0.05), hd[1] - r * (1.05 + 0.35 * h));
        ctx.lineTo(hd[0] + r * (ox + 0.45), hd[1] - r * (1.2 + 0.75 * h));
        ctx.lineTo(hd[0] + r * (ox + 0.25), hd[1] - r * 0.75);
        ctx.closePath();
        ctx.fillStyle = '#161a2a'; ctx.fill();
      }
      ctx.restore();
      // eyes: two flat blue slits, no glow
      if (t >= EYES) {
        const o = EASE.outExpo(clamp((t - EYES) / 0.12, 0, 1));
        for (const ex of [-0.32, 0.22]) {
          const cx = hd[0] + r * ex, cy = hd[1] - r * 0.05;
          ctx.beginPath();
          ctx.moveTo(cx - r * 0.2, cy - r * 0.1 * o); ctx.lineTo(cx + r * 0.2, cy - r * 0.2 * o);
          ctx.lineTo(cx + r * 0.16, cy + r * 0.04 * o); ctx.lineTo(cx - r * 0.2, cy + r * 0.07 * o); ctx.closePath();
          ctx.fillStyle = BOLT.mid; ctx.fill(); ctx.strokeStyle = '#0d1f45'; ctx.lineWidth = Math.max(1, r * 0.04); ctx.stroke();
        }
        if (t < EYES + 0.5) {
          ctx.save(); ctx.globalAlpha = 1 - smooth(EYES + 0.3, EYES + 0.5, t);
          burstLines(ctx, hd[0], hd[1], r * 1.6, r * (1.9 + 0.8 * EASE.out3(clamp((t - EYES) / 0.2, 0, 1))), 9, 12, Math.max(3, r * 0.08), BOLT.ink);
          ctx.restore();
        }
      }
    }
    const amt = t < STRIKE2 + 0.6 ? 1 : 0.45 + 0.35 * smooth(59.55, 59.7, t) + 0.15 * Math.sin(t * 23);
    crackle(ctx, S, P, t, amt, mpx);
  }

  /* ================= world ================= */
  const P1 = { id: 'p1', u: 1.18, z: 0, w: 1.05, d: 1.05, H: 4.6, t0: 6.6, dur: 0.42, ease: 'outBack', sink: [9.5, 1.0], seed: 11 };
  const WALL = { id: 'wall', u: -2.3, z: 0, w: 0.8, d: 3.2, H: 4.2, t0: 11.95, dur: 0.26, ease: 'outBackS', sink: [15.4, 1.0], seed: 12,
    // scorch marks the two fireballs leave on the face towards Api
    marks: [{ t0: 15.08, y: 1.38, z: 0.12, r: 0.36, seed: 1 }, { t0: 15.32, y: 1.1, z: -0.28, r: 0.32, seed: 2 }] };
  const Q1 = { id: 'q1', u: 2.0, z: 0, w: 0.9, d: 0.95, H: 2.5, t0: 17.5, dur: 0.3, ease: 'outBack', sink: [49.2, 1.6], crumble: true, seed: 13 };
  const Q2 = { id: 'q2', u: 3.2, z: 0, w: 0.9, d: 0.95, H: 3.5, t0: 19.3, dur: 0.32, ease: 'outBack', sink: [49.5, 1.7], crumble: true, seed: 14 };
  const Q3 = { id: 'q3', u: 4.4, z: 0, w: 0.9, d: 0.95, H: 4.5, t0: 21.1, dur: 0.34, ease: 'outBack', sink: [49.8, 1.8], crumble: true, seed: 15 };
  const P4 = {
    id: 'p4', u: 5.38, z: 0, w: 0.95, d: 1.0, H: P4H, t0: 32.0, dur: 6.4, seed: 16, crumble: true,
    hFn(t) {
      if (t < 31.95) return 0;
      let h;
      if (t < 37.0) h = 0.04 + 0.32 * EASE.out2(clamp((t - 32.0) / 1.6, 0, 1)) + 0.9 * EASE.in2(clamp((t - 33.6) / 3.4, 0, 1));
      else if (t < 38.3) { const s = (t - 37.0) / 1.3; h = 1.26 + (P4H - 1.26) * EASE.out3(s); }
      else h = P4H + 0.08 * Math.exp(-(t - 38.3) * 9) * Math.sin((t - 38.3) * 40);
      if (t > 50.1) h *= 1 - EASE.in2(clamp((t - 50.1) / 1.9, 0, 1));
      return Math.max(0, h);
    },
    shakeFn(t) { return t > 32 && t < 38.4 ? (t < 37 ? 0.012 : 0.03) : t > 50.1 && t < 52 ? 0.06 : 0; },
  };
  const PILLARS = [P1, WALL, Q1, Q2, Q3, P4];

  const CRACKS = [
    makeCrack({ u: -2.45, z: 0.05, t0: 5.4, dur: 0.35, n: 5, len: 0.9, seed: 1, w: 0.035 }),
    makeCrack({ u: 1.18, z: 0, t0: 6.55, dur: 0.2, n: 7, len: 1.5, seed: 2, w: 0.045 }),
    makeCrack({ u: -2.3, z: 0, t0: 11.9, dur: 0.2, n: 8, len: 2.0, seed: 3, w: 0.045 }),
    makeCrack({ u: 2.0, z: 0, t0: 17.45, dur: 0.2, n: 4, len: 0.9, seed: 4, w: 0.035 }),
    makeCrack({ u: 3.2, z: 0, t0: 19.25, dur: 0.2, n: 4, len: 0.9, seed: 5, w: 0.035 }),
    makeCrack({ u: 4.4, z: 0, t0: 21.05, dur: 0.2, n: 4, len: 0.9, seed: 6, w: 0.035 }),
    // the new crack under Api (the sign)
    makeCrack({ u: 5.2, z: -0.3, t0: 24.35, dur: 0.45, n: 3, len: 0.8, a0: -1.9, spread: 1.9, seed: 7, w: 0.038 }),
    makeCrack({ u: 5.38, z: 0, t0: 31.9, dur: 0.3, n: 5, len: 0.9, seed: 8, w: 0.035 }),
    makeCrack({ u: -6.7, z: 0, t0: 47.3, dur: 0.25, n: 5, len: 0.7, seed: 9, w: 0.03 }),
    makeCrack({ u: -3.0, z: 0, t0: 45.6, dur: 0.3, n: 6, len: 1.1, seed: 10, w: 0.035 }),
    makeCrack({ u: VU, z: VZ, t0: STRIKE2, dur: 0.2, n: 7, len: 1.6, seed: 17, w: 0.04, color: '#132a55' }),
  ];
  const SCORCH = [{ u: -2.95, z: 0, r: 1.05, ru: 1.3, t0: 45.6, t1: 50.0 }, { u: VU, z: VZ, r: 0.95, ru: 1.1, t0: STRIKE2, t1: 99 }];

  /* ---- pebbles ---- */
  const PEBBLES = [];
  (function () {
    const r = rng(555);
    // orbiting around Tanah
    for (let i = 0; i < 8; i++) {
      const a0 = r() * Math.PI * 2, rad = 0.62 + r() * 0.42, hgt = 0.85 + r() * 1.05, sp = 0.35 + r() * 0.3;
      const tRise = 0.8 + i * 0.12, s = 0.06 + r() * 0.05;
      const startU = -3.4 + Math.cos(a0) * rad * 1.3, startZ = 0.25 + Math.sin(a0) * rad;
      PEBBLES.push({
        s, seed: 300 + i,
        orbit(t) {
          if (t < tRise) return [startU, s * 0.55, startZ, 0];
          const hp = hipAt(tanah, t);
          const a = a0 + (t - tRise) * sp;
          let x = hp[0] + Math.cos(a) * rad, z = 0.25 + Math.sin(a) * rad;
          let y = hgt + 0.06 * Math.sin(t * 1.9 + i);
          const up = EASE.out2(clamp((t - tRise) / 1.1, 0, 1));
          x = lerp(startU, x, up); z = lerp(startZ, z, up); y = lerp(s * 0.55, y, up);
          if (t > 48.15) {
            const fs = clamp((t - 48.15 - i * 0.05) / 0.45, 0, 1);
            const hp2 = hipAt(tanah, 48.15);
            const a2 = a0 + (48.15 - tRise) * sp;
            x = hp2[0] + Math.cos(a2) * rad; z = 0.25 + Math.sin(a2) * rad;
            y = lerp(hgt, s * 0.55, EASE.in2(fs)) + (fs >= 1 ? 0 : 0);
          }
          return [x, y, z, (t - tRise) * (0.8 + i * 0.1)];
        },
      });
    }
    // the first sign, under Api at 5.5 s
    for (let i = 0; i < 14; i++) {
      const a = r() * Math.PI * 2, rad = 0.22 + r() * 0.55;
      PEBBLES.push({ u: 1.18 + Math.cos(a) * rad, z: Math.sin(a) * rad * 0.8, s: 0.07 + r() * 0.06, seed: 400 + i, rot: r() * 6,
        vib: [5.6, 5.95], rise: [5.95 + r() * 0.15, 0.5, 0.55 + r() * 0.8], drop: [6.6, (r() - 0.5) * 1.6, (r() - 0.5) * 1.6] });
    }
    // quick signs before the three pillars
    const qs = [[17.5, 2.0], [19.3, 3.2], [21.1, 4.4]];
    for (let q = 0; q < 3; q++) for (let i = 0; i < 4; i++) {
      const a = r() * Math.PI * 2, rad = 0.15 + r() * 0.3;
      PEBBLES.push({ u: qs[q][1] + Math.cos(a) * rad, z: Math.sin(a) * rad * 0.7, s: 0.045 + r() * 0.03, seed: 500 + q * 10 + i, rot: r() * 6,
        vib: [qs[q][0] - 0.35, qs[q][0] - 0.15], rise: [qs[q][0] - 0.15, 0.2, 0.25 + r() * 0.3], drop: [qs[q][0] + 0.05, (r() - 0.5) * 1.4, (r() - 0.5) * 1.4] });
    }
    // the sign in close-up, over the new crack
    const tell = [[5.12, -0.3, 0.05], [5.27, -0.42, 0.042], [5.02, -0.2, 0.038], [5.38, -0.26, 0.046], [5.2, -0.14, 0.034], [4.98, -0.4, 0.04], [5.1, -0.5, 0.036]];
    tell.forEach((p, i) => {
      PEBBLES.push({ u: p[0], z: p[1], s: p[2], seed: 600 + i, rot: i * 1.3, vib: [24.55, 25.75], rise: [25.75 + i * 0.09, 1.0, 0.14 + (i % 3) * 0.07], drop: [30.72, (i % 2 ? 0.35 : -0.25), -0.2 - (i % 3) * 0.12] });
    });
  })();

  /* ---- emitters ---- */
  const EMIT = [];
  const handPos = (ch, t, k) => { const P = evalPose(ch, t); return P[k].hand; };
  const poseCache = new Map();
  const poseAt = (ch, t) => {
    const key = ch.name + ':' + t.toFixed(4);
    let p = poseCache.get(key);
    if (!p) { p = evalPose(ch, t); if (poseCache.size > 4000) poseCache.clear(); poseCache.set(key, p); }
    return p;
  };
  // fists ignite
  for (const k of ['aN', 'aF']) EMIT.push({
    kind: 'fire', t0: 2.72, t1: 2.9, rate: 70, life: 0.5, seed: k === 'aN' ? 21 : 22,
    center: () => [3.4, 1.3, -0.3],
    spawn(i, te, r) { const h = poseAt(api, te)[k].hand; const a = r() * 6.28; return { p: [h[0], h[1], api.z], v: [Math.cos(a) * 1.6, 1.2 + r() * 1.8, Math.sin(a) * 1.0], a: [0, 2.5, 0], k: 3, s: 0.07 + r() * 0.05 }; },
  });
  // palm slam dust
  EMIT.push(dustBurst({ t0: 5.4, dur: 0.12, u: -2.45, z: 0.1, rate: 110, life: 1.2, size: 0.18, spread: 1.4, up: 0.4, seed: 31, r0: 0.15 }));
  // pillar 1 burst
  EMIT.push(debrisBurst({ t0: 6.6, u: 1.18, y: 0.2, z: 0, n: 16, speed: 3.2, up: 5.5, seed: 41, size: 0.12, r0: 0.4 }));
  EMIT.push(dustBurst({ t0: 6.6, dur: 0.25, u: 1.18, z: 0, rate: 90, life: 1.9, size: 0.42, spread: 2.2, up: 0.6, seed: 42, r0: 0.6 }));
  EMIT.push(dustBurst({ t0: 7.35, dur: 0.08, u: 2.22, z: -0.9, rate: 120, life: 0.8, size: 0.14, spread: 1.0, up: 0.3, seed: 43, r0: 0.1 }));
  EMIT.push(dustBurst({ t0: 9.5, dur: 1.0, u: 1.18, z: 0, rate: 30, life: 1.6, size: 0.35, spread: 0.8, up: 0.2, seed: 44, r0: 0.6 }));
  // run: fire trail from both fists and feet
  for (const k of ['aN', 'aF']) EMIT.push({
    kind: 'fire', t0: 11.45, t1: 12.3, rate: 70, life: 0.42, seed: k === 'aN' ? 51 : 52,
    center: () => { const h = hipAt(api, TLA.__t); return [h[0], 1.1, 0]; },
    spawn(i, te, r) { const h = poseAt(api, te)[k].hand; return { p: [h[0] + (r() - 0.5) * 0.08, h[1] + (r() - 0.5) * 0.08, api.z], v: [1.8 + r(), 0.8 + r() * 1.4, (r() - 0.5) * 0.6], a: [0, 3, 0], k: 3.5, s: 0.07 + r() * 0.05 }; },
  });
  // wall rises
  EMIT.push(debrisBurst({ t0: 11.95, u: -2.3, y: 0.2, z: 0, n: 18, speed: 2.8, up: 4.8, seed: 61, size: 0.13, r0: 0.5, spreadZ: 1.6 }));
  EMIT.push(dustBurst({ t0: 11.95, dur: 0.22, u: -2.3, z: 0, rate: 110, life: 1.8, size: 0.45, spread: 2.0, up: 0.5, seed: 62, r0: 0.8 }));
  // the punch: flames split around both edges of the wall
  const WALL_FACE = -1.9, WALL_HALF = 1.6;
  EMIT.push({
    kind: 'fire', t0: 12.29, t1: 12.75, rate: 260, life: 0.75, seed: 71,
    center: () => [-1.75, 1.6, -1.0],
    spawn(i, te, r) {
      const side = i % 2 ? 1 : -1;
      const vz = side * (5 + r() * 4.5);
      const vy = -1.5 + r() * 6.5;
      const p0 = [WALL_FACE + 0.12, 1.3 + (r() - 0.5) * 0.2, (r() - 0.5) * 0.2];
      const s0 = 0.16 + r() * 0.12;
      const k = 2.4;
      return {
        p: p0, v: [0.6 + r() * 0.8, vy, vz], a: [0, 2.8, 0], k, s: s0,
        post(x, y, z, age) {
          const over = Math.max(0, Math.abs(z) - WALL_HALF);
          return [x - over * 1.25 + over * 0.0, y + over * 0.15, z];
        },
      };
    },
  });
  EMIT.push(dustBurst({ t0: 12.95, dur: 0.55, u: 0.9, z: 0, rate: 50, life: 1.0, size: 0.2, spread: 0.6, up: 0.3, seed: 72, r0: 0.25, su: 1.5 }));
  EMIT.push(dustBurst({ t0: 15.4, dur: 1.0, u: -2.3, z: 0, rate: 40, life: 1.6, size: 0.38, spread: 0.8, up: 0.2, seed: 73, r0: 1.2 }));
  // S3 tail: Api's two fireball jabs splash on the wall
  const FIREBALLS = [{ k: 'aN', t0: 14.88, t1: 15.08, to: [-1.86, 1.38, 0.12], seed: 75 }, { k: 'aF', t0: 15.12, t1: 15.32, to: [-1.86, 1.1, -0.28], seed: 76 }];
  for (const fb of FIREBALLS) {
    fb.from = () => { const h = poseAt(api, fb.t0)[fb.k].hand; return [h[0], h[1], 0]; };
    fb.pos = (t) => { const a = fb.from(), s = clamp((t - fb.t0) / (fb.t1 - fb.t0), 0, 1); return [lerp(a[0], fb.to[0], s), lerp(a[1], fb.to[1], s) + 0.25 * Math.sin(Math.PI * s), lerp(a[2], fb.to[2], s)]; };
    // the ball: a dense short-lived head and a thin trail
    EMIT.push({
      kind: 'fire', t0: fb.t0, t1: fb.t1, rate: 330, life: 0.07, seed: fb.seed,
      center: () => fb.pos(TLA.__t),
      spawn(i, te, r) { const p = fb.pos(te); return { p: [p[0] + (r() - 0.5) * 0.1, p[1] + (r() - 0.5) * 0.1, p[2] + (r() - 0.5) * 0.1], v: [0, 0.5, 0], a: [0, 0, 0], k: 0, s: 0.2 + r() * 0.07 }; },
    });
    EMIT.push({
      kind: 'fire', t0: fb.t0, t1: fb.t1, rate: 140, life: 0.16, seed: fb.seed + 40,
      center: () => fb.pos(TLA.__t),
      spawn(i, te, r) { const p = fb.pos(te); return { p: [p[0], p[1] + (r() - 0.5) * 0.08, p[2] + (r() - 0.5) * 0.08], v: [0.4 + r(), 0.6 + r() * 1.2, (r() - 0.5) * 0.5], a: [0, 2.5, 0], k: 3, s: 0.07 + r() * 0.05 }; },
    });
    EMIT.push({
      kind: 'fire', t0: fb.t1, t1: fb.t1 + 0.09, rate: 280, life: 0.6, seed: fb.seed + 10,
      center: () => [fb.to[0] + 0.4, fb.to[1], fb.to[2]],
      spawn(i, te, r) {
        const a = r() * Math.PI * 2, sp = 2.5 + r() * 3.5;
        return { p: fb.to.slice(), v: [0.8 + r() * 2.2, Math.sin(a) * sp * 0.8 + 1, Math.cos(a) * sp], a: [0, 2.2, 0], k: 3.2, s: 0.13 + r() * 0.1,
          post(x, y, z) { return [Math.max(fb.to[0] + 0.05, x), y, z]; } };
      },
    });
    EMIT.push(sparkBurst({ t0: fb.t1, p: fb.to, n: 16, speed: 7, dir: [1, 0.3, 0], spread: 1.3, seed: fb.seed + 20 }));
  }
  // Tanah's answer: two stones rise behind the sinking wall and fly at Api; the first is swatted, the second ducked
  const HIT1 = 16.28;
  const STONES = [
    { s: 0.21, seed: 701, rise: [15.6, 0.3], a: [-2.78, 0.07, -0.32], b: [-2.74, 1.36, -0.26], go: 16.06, hit: HIT1, tgt: () => { const h = poseAt(api, HIT1).aN.hand; return [h[0] - 0.08, h[1] + 0.06, 0]; } },
    { s: 0.19, seed: 702, rise: [15.68, 0.3], a: [-2.86, 0.07, 0.36], b: [-2.8, 1.7, 0.3], go: 16.2, over: 16.42, tgt: () => [2.02, 1.72, 0.08] },
  ];
  for (const st of STONES) {
    PEBBLES.push({ s: st.s, seed: st.seed, flying: (t) => t > st.go + 0.01 && t < (st.hit || st.over + 0.3), orbit(t) {
      if (t < st.rise[0]) return [st.a[0], st.a[1], st.a[2], 0];
      if (t < st.go) {
        const q = EASE.out2(clamp((t - st.rise[0]) / st.rise[1], 0, 1));
        return [lerp(st.a[0], st.b[0], q), lerp(st.a[1], st.b[1], q) + 0.03 * Math.sin(t * 9 + st.seed), lerp(st.a[2], st.b[2], q), (t - st.rise[0]) * 2];
      }
      const T = st.tgt(), t1 = st.hit || st.over;
      if (st.hit && t >= st.hit) return [0, -99, 0, 0];
      const s = (t - st.go) / (t1 - st.go);
      let y = lerp(st.b[1], T[1], s);
      if (s > 1) y -= 4.9 * (t - t1) * (t - t1);
      if (t > 17.2 || y < -1) return [0, -99, 0, 0];
      return [lerp(st.b[0], T[0], s), y, lerp(st.b[2], T[2], s), (t - st.go) * 16];
    } });
  }
  EMIT.push(debrisBurst({ t0: HIT1, u: STONES[0].tgt()[0], y: STONES[0].tgt()[1], z: 0, n: 12, speed: 3.2, up: 2.6, seed: 77, size: 0.06, r0: 0.05 }));
  EMIT.push(sparkBurst({ t0: HIT1, p: STONES[0].tgt(), n: 18, speed: 8, dir: [0.2, 0.5, 0], spread: 2.2, seed: 78 }));
  EMIT.push({
    kind: 'fire', t0: HIT1, t1: HIT1 + 0.07, rate: 260, life: 0.45, seed: 79,
    center: () => STONES[0].tgt(),
    spawn(i, te, r) { const p = STONES[0].tgt(), a = r() * 6.28, sp = 1.2 + r() * 2; return { p, v: [Math.cos(a) * sp, Math.sin(a) * sp + 0.8, (r() - 0.5) * 2], a: [0, 2, 0], k: 3.5, s: 0.06 + r() * 0.05, life: 0.3 }; },
  });
  EMIT.push(dustBurst({ t0: 16.36, dur: 0.08, u: 2.1, z: 0, rate: 120, life: 0.8, size: 0.14, spread: 0.9, up: 0.25, seed: 74, r0: 0.2 }));
  // three pillars
  [[Q1, 81], [Q2, 82], [Q3, 83]].forEach(([q, sd]) => {
    EMIT.push(debrisBurst({ t0: q.t0, u: q.u, y: 0.2, z: 0, n: 13, speed: 2.8, up: 5, seed: sd, size: 0.11, r0: 0.4 }));
    EMIT.push(dustBurst({ t0: q.t0, dur: 0.22, u: q.u, z: 0, rate: 80, life: 1.7, size: 0.38, spread: 2.0, up: 0.6, seed: sd + 10, r0: 0.5 }));
  });
  [[17.9, 3.2], [19.7, 4.4], [21.55, 5.57]].forEach(([t0, u], i) => EMIT.push(dustBurst({ t0, dur: 0.08, u, z: 0, rate: 120, life: 0.8, size: 0.13, spread: 0.9, up: 0.25, seed: 91 + i, r0: 0.2 })));
  // stomp on the crack
  EMIT.push(dustBurst({ t0: 30.7, dur: 0.1, u: 5.18, z: 0, rate: 120, life: 1.0, size: 0.14, spread: 1.0, up: 0.3, seed: 101, r0: 0.15 }));
  // the slab lifts: grit pours off its edges
  EMIT.push({
    kind: 'debris', t0: 32.0, t1: 38.3, rate: 14, life: 1.4, seed: 111,
    center: () => [5.38, pillarHeight(P4, TLA.__t), 0],
    spawn(i, te, r) {
      const h = pillarHeight(P4, te);
      const side = r() < 0.5 ? -1 : 1;
      const p0 = r() < 0.5 ? [5.38 + side * 0.5, h, (r() - 0.5) * 0.9] : [5.38 + (r() - 0.5) * 0.9, h, side * 0.52];
      const s = 0.04 + r() * 0.04;
      const g = 9.8, ta = Math.sqrt((2 * Math.max(0.01, h - s * 0.5)) / g);
      return { p: p0, v: [side * 0.2, 0, 0], a: [0, -g, 0], s, life: 1.4, post(x, y, z, age) { return age >= ta ? [p0[0] + side * 0.2 * ta, s * 0.5, p0[2]] : [x, y, z]; } };
    },
  });
  EMIT.push(dustBurst({ t0: 32.0, dur: 1.0, u: 5.38, z: 0, rate: 45, life: 1.6, size: 0.3, spread: 1.2, up: 0.25, seed: 112, r0: 0.6 }));
  EMIT.push(dustBurst({ t0: 37.0, dur: 0.5, u: 5.38, z: 0, rate: 110, life: 2.2, size: 0.55, spread: 2.6, up: 0.9, seed: 113, r0: 0.7 }));
  EMIT.push(debrisBurst({ t0: 37.0, u: 5.38, y: 0.3, z: 0, n: 18, speed: 3, up: 6, seed: 114, size: 0.13, r0: 0.55 }));
  EMIT.push({
    kind: 'debris', t0: 37.05, t1: 38.4, rate: 22, life: 2.4, seed: 115,
    center: () => [5.38, pillarHeight(P4, TLA.__t) * 0.6, 0],
    spawn(i, te, r) {
      const h = pillarHeight(P4, te) * (0.4 + r() * 0.6);
      const side = r() < 0.5 ? -1 : 1;
      const p0 = [5.38 + side * (0.5 + r() * 0.1), h, (r() - 0.5) * 0.9];
      const s = 0.05 + r() * 0.07;
      const g = 9.8, ta = Math.sqrt((2 * Math.max(0.01, h)) / g);
      const vx = side * (0.4 + r() * 0.8);
      return { p: p0, v: [vx, 0.5, 0], a: [0, -g, 0], s, life: 2.4, post(x, y, z, age) { return age >= ta ? [p0[0] + vx * ta, s * 0.5, p0[2]] : [x, y, z]; } };
    },
  });
  EMIT.push(dustBurst({ t0: 38.4, dur: 0.15, u: 5.3, y: P4H + 0.05, z: 0, rate: 120, life: 1.0, size: 0.22, spread: 1.4, up: 0.4, seed: 116, r0: 0.3, grav: -0.4 }));
  // flight trail
  for (const k of ['lN', 'lF']) EMIT.push({
    kind: 'fire', t0: 38.5, t1: 45.2, rate: 24, life: 0.45, seed: k === 'lN' ? 121 : 122,
    center: () => { const h = hipAt(api, TLA.__t); return [h[0], h[1], 0]; },
    spawn(i, te, r) { const a = poseAt(api, te)[k].ankle; return { p: [a[0], a[1], api.z], v: [0.6 + r(), 0.8 + r(), (r() - 0.5) * 0.4], a: [0, 2, 0], k: 3, s: 0.05 + r() * 0.04 }; },
  });
  // fire wave
  const TGT = [-3.0, 0.05, 0];
  for (const k of ['aN', 'aF']) EMIT.push({
    kind: 'fire', t0: 45.36, t1: 46.35, rate: 120, life: 0.85, seed: k === 'aN' ? 131 : 132,
    center: () => [-3.2, 3.0, 0],
    spawn(i, te, r) {
      const h = poseAt(api, te)[k].hand;
      const dx = TGT[0] - h[0] + (r() - 0.5) * 0.6, dy = TGT[1] - h[1], dz = (r() - 0.5) * 0.8;
      const d = Math.hypot(dx, dy, dz), sp = 13 + r() * 3;
      const ta = d / sp;
      const vx = (dx / d) * sp, vy = (dy / d) * sp, vz = (dz / d) * sp;
      const ang = r() * Math.PI * 2, spread = 3 + r() * 3.5;
      return {
        p: [h[0], h[1], api.z], v: [vx, vy, vz], s: 0.15 + r() * 0.12, life: 0.85,
        post(x, y, z, age) {
          if (age < ta) return [x, y, z];
          const a2 = age - ta;
          const g = 1 - Math.exp(-a2 * 2.2);
          return [h[0] + vx * ta + Math.cos(ang) * spread * 0.45 * g * 1.25, 0.06 + a2 * (0.6 + r() * 0) + 0.4 * g, h[2] + vz * ta + Math.sin(ang) * spread * 0.45 * g];
        },
      };
    },
  });
  // ground flames that linger in front of Tanah
  const GROUND_FIRE = { t0: 45.6, t1: 48.8, u: -2.85, z: 0, n: 10, len: 1.75, seed: 141 };
  // landings, crumble, settling dust
  EMIT.push(dustBurst({ t0: 47.3, dur: 0.12, u: -6.7, z: 0.25, rate: 150, life: 1.6, size: 0.3, spread: 1.8, up: 0.4, seed: 151, r0: 0.4 }));
  EMIT.push(dustBurst({ t0: AL, dur: 0.1, u: AU, z: 0, rate: 120, life: 1.2, size: 0.2, spread: 1.4, up: 0.35, seed: 152, r0: 0.3 }));
  [[Q1, 161], [Q2, 162], [Q3, 163]].forEach(([q, sd]) => {
    EMIT.push(debrisBurst({ t0: q.sink[0] + 0.1, u: q.u, y: q.H * 0.8, z: 0, n: 14, speed: 1.4, up: 1.5, seed: sd, size: 0.14, r0: 0.45, yr: q.H * 0.2 }));
    EMIT.push(dustBurst({ t0: q.sink[0], dur: q.sink[1], u: q.u, y: 0.5, z: 0, rate: 30, life: 2.6, size: 0.55, spread: 1.3, up: 0.6, seed: sd + 20, r0: 0.6 }));
  });
  EMIT.push(debrisBurst({ t0: 50.2, u: 5.38, y: 5.5, z: 0, n: 18, speed: 1.6, up: 1.5, seed: 171, size: 0.16, r0: 0.5, yr: 1.2 }));
  EMIT.push(dustBurst({ t0: 50.1, dur: 1.9, u: 5.38, y: 0.6, z: 0, rate: 30, life: 2.8, size: 0.6, spread: 1.4, up: 0.7, seed: 172, r0: 0.6 }));
  EMIT.push(dustBurst({ t0: 51.0, dur: 3.2, u: 3.6, y: 0.3, z: 0.5, rate: 10, life: 5.0, size: 0.75, spread: 0.7, up: 0.15, seed: 173, r0: 2.6, su: 1.6, grav: -0.08 }));
  // dust from the collapse drifts across the ring with the wind, then settles
  EMIT.push(Object.assign(dustBurst({ t0: 50.0, dur: 5.5, u: 0.5, y: 0.25, z: 1.5, rate: 9, life: 6.0, size: 0.6, spread: 0.35, up: 0.08, seed: 174, r0: 3.0, su: 1.8, grav: -0.05, wind: 0.9 }), { alpha: 0.42 }));
  EMIT.push(dustBurst({ t0: 55.3, dur: 0.12, u: -7.28, z: 0.25, rate: 100, life: 1.4, size: 0.2, spread: 1.0, up: 0.2, seed: 181, r0: 0.35 }));

  EMIT.push(dustBurst({ t0: STRIKE2, dur: 0.1, u: VU, z: VZ, rate: 130, life: 1.1, size: 0.2, spread: 2.8, up: 0.35, seed: 191, r0: 0.5 }));
  EMIT.push(sparkBurst({ t0: STRIKE2, p: [VU, 0.2, VZ], n: 26, speed: 7, dir: [0, 1, 0], spread: 1.4, seed: 192, colors: ['#132a55', '#9fdcff'] }));
  EMIT.push(sparkBurst({ t0: 59.62, p: [VU - 0.6, 1.05, VZ], n: 12, speed: 4, dir: [-0.3, 1, 0], spread: 1.2, seed: 193, life: 0.4, colors: ['#132a55', '#9fdcff'] }));
  EMIT.push(debrisBurst({ t0: STRIKE2, u: VU, y: 0.1, z: VZ, n: 12, speed: 1.6, up: 3.2, seed: 194, size: 0.06, r0: 0.3, spreadZ: 0.4 }));

  const SHAKES = [
    { t: 5.4, amp: 9, k: 9 }, { t: 6.6, amp: 18, k: 6 }, { t: 11.95, amp: 10, k: 8 }, { t: 12.3, amp: 22, k: 7 },
    { t: 17.5, amp: 12, k: 7 }, { t: 19.3, amp: 13, k: 7 }, { t: 21.1, amp: 15, k: 7 }, { t: 30.7, amp: 5, k: 10 },
    { t: 31.82, amp: 4, k: 10 }, { t: 37.0, amp: 18, k: 3 }, { t: 38.32, amp: 12, k: 7 }, { t: 45.45, amp: 14, k: 4 },
    { t: 47.3, amp: 14, k: 7 }, { t: 47.62, amp: 6, k: 8 }, { t: 49.3, amp: 7, k: 3 }, { t: 50.2, amp: 8, k: 3 }, { t: 55.3, amp: 3, k: 8 }, { t: STRIKE1, amp: 4, k: 8 }, { t: STRIKE2, amp: 16, k: 5 },
  ];

  /* ================= shots ================= */
  function camTrack(list) {
    const keys = [];
    let prev = {};
    for (const k of list) { const v = Object.assign({}, prev, k[1]); keys.push({ t: k[0], v, e: k[2] || 'io2' }); prev = v; }
    return (t) => { const { a, b, s } = sample(keys, t); const o = {}; for (const key in a.v) o[key] = lerp(a.v[key], b.v[key], s); return o; };
  }
  const SHOTS = [
    // S1a: Tanah close, the pebbles lift around him; S1b: Api ignites, then the camera cranes back over the ring
    { id: 'S1a', t0: 0, t1: 2.0, fg: null,
      cam: camTrack([[0, { x: -1.95, y: 1.0, z: -3.3, yaw: -23, pitch: 1, roll: 0, f: 1600, ox: 0, oy: -60 }], [2.0, { x: -2.02, y: 0.98, z: -3.1, f: 1760 }, 'lin']]) },
    { id: 'S1b', t0: 2.0, t1: 5, fg: [[100, 1870, 420, 300, 1], [1000, 1845, 380, 360, 2]], fgIn: 3.6,
      cam: camTrack([[2.0, { x: 1.95, y: 1.0, z: -3.3, yaw: 24, pitch: 1, roll: 0, f: 1650, ox: 0, oy: -60 }], [3.3, { x: 1.9, z: -3.1, f: 1780 }, 'out2'], [5, { x: 0.05, y: 4.1, z: -10.2, yaw: 0, pitch: -13, f: 1250, oy: 0 }, 'io3']]) },
    { id: 'S2', t0: 5, t1: 11, fg: [[1025, 1880, 330, 280, 4]],
      cam: camTrack([[5, { x: -4.5, y: 0.34, z: -1.9, yaw: 55, pitch: 14, roll: 0, f: 820, ox: 0, oy: 30 }], [5.55, { yaw: 56 }], [6.2, { yaw: 70, pitch: 8, f: 1250, oy: 120 }, 'io2'], [6.45, { yaw: 70.5, f: 1280 }], [6.95, { yaw: 57, pitch: 16, f: 830, oy: 30 }, 'out3'], [7.4, { x: -4.55, y: 0.38, z: -2.0, pitch: 16 }], [11, { x: -4.7, y: 0.45, z: -2.25, pitch: 12 }]]) },
    { id: 'S3', t0: 11, t1: 17, fg: [[1025, 1865, 320, 280, 5]],
      cam: camTrack([[11, { x: 0.4, y: 1.6, z: -9.2, yaw: 0, pitch: 2, roll: 0, f: 1050, ox: 0, oy: 60 }], [12.3, { x: -0.8, y: 1.9, z: -6.4, yaw: -8, pitch: 6 }, 'io2'], [13.2, { x: -0.6, z: -6.8 }], [14.5, { x: 0.25, y: 1.25, z: -4.9, yaw: 1, pitch: 2 }], [15.3, { x: 0.15, z: -4.6 }], [16.0, { x: -0.7, y: 1.4, z: -6.6, yaw: -1, pitch: 2 }, 'io2'], [17, { x: -0.6, z: -6.9 }]]) },
    { id: 'S4', t0: 17, t1: 24, fg: [[1015, 1865, 380, 300, 6, 0.6]], track: true,
      cam: camTrack([[17, { y: 1.05, z: -4.1, yaw: -15, pitch: 7, roll: 0, f: 1000, ox: 0, oy: 170, off: 0.95 }], [21.3, { y: 1.0, z: -3.9, off: 0.9 }], [22.6, { y: 0.62, z: -3.1, yaw: -6, pitch: 1, oy: 120, off: 0.42 }], [24, { y: 0.6, z: -2.95, off: 0.4 }]]) },
    { id: 'S5', t0: 24, t1: 30, fg: [[1045, 1905, 280, 220, 8]],
      cam: camTrack([[24, { x: 4.85, y: 0.17, z: -1.05, yaw: 22, pitch: 2, roll: 0, f: 1000, ox: 0, oy: -120 }], [27.6, { x: 4.84, y: 0.18, z: -1.1 }], [30, { x: 5.0, y: 1.12, z: -2.55, yaw: 10, pitch: -5, f: 1000, oy: 0 }, 'io3']]) },
    { id: 'S6', t0: 30, t1: 37, fg: [[1015, 1875, 340, 280, 9]],
      cam: camTrack([[30, { x: 7.3, y: 0.95, z: -2.1, yaw: -55, pitch: 3, roll: 0, f: 900, ox: 0, oy: 90 }], [37, { x: 7.05, y: 1.15, z: -1.9, pitch: 5 }]]), lift: 0.55 },
    { id: 'S7a', t0: 37, t1: 41.6, fg: null, aim: true,
      cam: camTrack([[37, { x: 8.8, y: 0.6, z: -5.6, roll: 0, f: 1100, ox: 0, oy: 0, lead: 0.55 }], [38.0, { f: 1250, lead: 0.3 }], [38.45, { f: 1650, lead: 0.12 }, 'io2'], [38.75, { f: 1600, lead: 0.1 }], [39.6, { f: 1100, lead: 0.15 }, 'io2'], [41.6, { f: 1050, lead: 0.15 }]]) },
    { id: 'S7b', t0: 41.6, t1: 45, fg: null,
      cam: camTrack([[41.6, { x: -4.9, y: 0.5, z: -2.1, yaw: 47, pitch: 43, roll: 0, f: 1200, ox: 0, oy: 0 }], [45, { x: -5.4, y: 0.55, z: -2.6, yaw: 45, pitch: 36, f: 1120 }]]) },
    { id: 'S8', t0: 45, t1: 54, fg: [[1025, 1870, 320, 280, 10]],
      cam: camTrack([[45, { x: -2.6, y: 2.5, z: -7.2, yaw: 0, pitch: -2, roll: 0, f: 1000, ox: 0, oy: -80 }], [46.35, { x: -3.0, y: 2.3, z: -7.0 }], [47.25, { x: -5.9, y: 1.1, z: -3.7, pitch: -5 }, 'io2'], [48.0, { x: -5.95 }], [49.3, { x: -4.3, y: 1.45, z: -5.5, pitch: -3, f: 1000 }, 'io3'], [54, { x: -4.25, z: -5.75 }]]) },
    { id: 'S9', t0: 54, t1: STRIKE2, fg: [[1035, 1865, 340, 300, 12]],
      cam: camTrack([[54, { x: -10.6, y: 2.1, z: -2.4, yaw: 62, pitch: -8, roll: 0, f: 1150, ox: 0, oy: 80 }], [60.01, { x: -10.57, z: -2.37 }]]) },
    // S10: the next challenger, low angle, slow push in
    { id: 'S10', t0: STRIKE2, t1: 60.01, fg: null,
      cam: camTrack([[STRIKE2, { x: VU - 2.05, y: 0.42, z: VZ - 3.15, yaw: 33, pitch: 9, roll: 0, f: 1350, ox: 0, oy: 40 }], [60.01, { x: VU - 1.9, y: 0.45, z: VZ - 2.95, f: 1520 }, 'out2']]) },
  ];
  function shotAt(t) { for (const s of SHOTS) if (t >= s.t0 && t < s.t1) return s; return SHOTS[SHOTS.length - 1]; }
  TLA.SHOTS = SHOTS;

  /* ================= frame ================= */
  function drawShadow(ctx, cam, u, z, h, r) {
    const a = 0.26 * clamp(1 - h / 7, 0.15, 1);
    const n = 20;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const ang = (i / n) * Math.PI * 2;
      const p = cam.proj(u + Math.cos(ang) * r, 0.004, z + Math.sin(ang) * r * 0.45);
      if (!p) return;
      if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
    }
    ctx.fillStyle = 'rgba(105,66,32,' + a.toFixed(3) + ')';
    ctx.fill();
  }

  function groundFire(ctx, cam, t) {
    const g = GROUND_FIRE;
    if (t < g.t0 || t > g.t1) return null;
    const grow = EASE.out3(clamp((t - g.t0) / 0.5, 0, 1)) * (1 - smooth(g.t1 - 1.2, g.t1, t));
    return () => {
      const items = [];
      for (let i = 0; i < g.n; i++) {
        const f = i / (g.n - 1) - 0.5;
        const u = g.u + f * g.len * grow + 0.12 * snoise(i, 3);
        const z = g.z + (hash2(i, 5) - 0.5) * 1.6 * grow;
        const p = cam.proj(u, 0.02, z);
        if (!p) continue;
        items.push([p, i]);
      }
      items.sort((a, b) => b[0][2] - a[0][2]);
      for (const [p, i] of items) {
        const mpx = cam.f / p[2];
        flameTongues(ctx, p[0], p[1], mpx, grow * (0.8 + 0.4 * hash2(i, 9)), t, 200 + i, -Math.PI / 2 + 0.25 * snoise(t * 0.8, i), 4, 0.75);
      }
    };
  }

  function camFor(shot, t) {
    const cp = shot.cam(t);
    if (shot.track) {
      const h = hipAt(api, t);
      const hs = hipAt(api, t - 0.25);
      cp.x = lerp(hs[0], h[0], 0.4) + cp.off;
    }
    if (shot.lift) cp.y += pillarHeight(P4, t) * shot.lift;
    if (shot.aim) {
      const h = hipAt(api, t);
      const tgt = [lerp(h[0], P4.u, cp.lead), lerp(h[1] + 0.2, pillarHeight(P4, t) * 0.6, cp.lead * 0.6), 0];
      const dx = tgt[0] - cp.x, dy = tgt[1] - cp.y, dz = tgt[2] - cp.z;
      cp.yaw = Math.atan2(dx, dz) / DEG;
      cp.pitch = Math.atan2(dy, Math.hypot(dx, dz)) / DEG;
    }
    return cp;
  }
  function render(ctx, t) {
    TLA.__t = t;
    const shot = shotAt(t);
    const cp = camFor(shot, t);
    const sh = shakeAt(SHAKES, t);
    cp.ox += sh[0]; cp.oy += sh[1]; cp.roll = (cp.roll || 0) + sh[2] * 60;
    const cam = makeCam(cp);

    ctx.save();
    ctx.fillStyle = '#efd8ae';
    ctx.fillRect(0, 0, W, H);
    drawSky(ctx, cam, t);
    drawMesas(ctx, cam, t);
    drawGround(ctx, cam, t);
    drawScorches(ctx, cam, t, SCORCH);
    drawCracks(ctx, cam, t, CRACKS);
    drawArenaLine(ctx, cam, t);
    // shadows
    for (const ch of [tanah, api]) {
      const h = hipAt(ch, t);
      const riding = ch === api && t >= 31.9 && t <= TL;
      if (!riding) drawShadow(ctx, cam, h[0], ch.z, Math.max(0, h[1] - 0.8), ch === tanah ? 0.62 : 0.5);
    }

    // painter's list
    const items = [];
    for (const pl of PILLARS) {
      const h = pillarHeight(pl, t);
      if (h < 0.02) continue;
      items.push({ d: cam.dist(pl.u, h * 0.5, pl.z), draw: () => drawPillar(ctx, cam, pl, t) });
    }
    for (const ch of [tanah, api]) {
      const h = hipAt(ch, t);
      let d = cam.dist(h[0], h[1], ch.z);
      if (ch === api && t >= 31.9 && t <= TL) d = cam.dist(P4.u, pillarHeight(P4, t) * 0.5, P4.z) - 0.01;
      items.push({ d, draw: () => { ch.__P = drawChar(ctx, cam, ch, t); } });
    }
    for (const pb of PEBBLES) {
      const pos = pebblePos(pb, t);
      items.push({ d: cam.dist(pos[0], pos[1], pos[2]), draw: () => drawPebble(ctx, cam, pb, pos, pb.flying && pb.flying(t) ? pebblePos(pb, t - 0.07) : null) });
    }
    for (const em of EMIT) {
      if (t < em.t0 || t > em.t1 + 3.2) continue;
      items.push({ d: emitterDepth(em, t, cam), draw: () => drawEmitter(ctx, cam, em, t) });
    }
    if (t >= STRIKE2) { const vh = hipAt(volt, t); items.push({ d: cam.dist(vh[0], vh[1], VZ), draw: () => drawVolt(ctx, cam, t) }); }
    const gf = groundFire(ctx, cam, t);
    if (gf) items.push({ d: cam.dist(GROUND_FIRE.u, 0.3, GROUND_FIRE.z) - 0.3, draw: gf });
    items.sort((a, b) => b.d - a.d);
    for (const it of items) it.draw();

    // comic accents
    if (t >= 12.3 && t < 12.5 && api.__P) {
      const fist = api.__P.aN.hand;
      const rx = cam.right[0], rz = cam.right[2], hu = api.__P.hip[0];
      const p = cam.proj(hu + (fist[0] - hu) * rx, fist[1], api.z + (fist[0] - hu) * rz);
      if (p) burstLines(ctx, p[0], p[1], 70, 210 + (t - 12.3) * 400, 16, 5, 6, '#3a2414');
    }
    if (t >= 28.55 && t < 29.15 && api.__P) {
      const hd = api.__P.head;
      const rx = cam.right[0], rz = cam.right[2], hu = api.__P.hip[0];
      const p = cam.proj(hu + (hd[0] - hu) * rx, hd[1], api.z + (hd[0] - hu) * rz);
      if (p) {
        const k = EASE.out3(clamp((t - 28.55) / 0.2, 0, 1));
        ctx.save(); ctx.globalAlpha = 1 - smooth(28.95, 29.15, t);
        const mpx = cam.f / p[2];
        burstLines(ctx, p[0], p[1], mpx * 0.26, mpx * (0.3 + 0.2 * k), 7, 9, Math.max(3, mpx * 0.018), '#3a2414');
        ctx.restore();
      }
    }
    // fingertip flame
    if (t > 57.0 && api.__P) {
      const P = api.__P;
      const hand = P.aN.hand, el = P.aN.elbow;
      const ang = Math.atan2(hand[1] - el[1], hand[0] - el[0]);
      const tip = [hand[0] + Math.cos(ang) * API_DIMS.fist * 2.3, hand[1] + Math.sin(ang) * API_DIMS.fist * 2.3];
      const rx = cam.right[0], rz = cam.right[2], hu = P.hip[0];
      const p = cam.proj(hu + (tip[0] - hu) * rx, tip[1], api.z + (tip[0] - hu) * rz);
      if (p) {
        const mpx = cam.f / p[2];
        // it gutters when the thunder cracks
        const k = EASE.outBack(clamp((t - 57.0) / 0.35, 0, 1)) * (1 - 0.65 * smooth(STRIKE1, STRIKE1 + 0.05, t) * (1 - smooth(STRIKE1 + 0.1, STRIKE1 + 0.5, t)));
        const dance = 0.2 * Math.sin(t * 7.3) + 0.12 * snoise(t * 4, 8);
        flameTongues(ctx, p[0], p[1], mpx, k * (0.85 + 0.15 * Math.sin(t * 11)), t, 300, -Math.PI / 2 + dance, 3, 0.16);
      }
    }
    const fgDy = shot.fgIn ? (1 - EASE.io3(clamp((t - shot.fgIn) / (shot.t1 - shot.fgIn), 0, 1))) * 460 : 0;
    drawFgRocks(ctx, shot.fg, -(cp.x - camFor(shot, shot.t0).x) * 30, t, fgDy);
    // lightning: a far strike behind Api, then the strike that brings the challenger
    if (t >= STRIKE1 && t < STRIKE1 + 0.2 && shot.id === 'S9') {
      const g = cam.proj(VU, 0, VZ), top = cam.proj(VU + 3, 40, VZ + 4);
      if (g && top) drawBolt(ctx, [top[0], Math.min(top[1], -20)], g, 9 * (1 - smooth(STRIKE1 + 0.1, STRIKE1 + 0.2, t)) + 2, 501, t, 2);
      if (t < STRIKE1 + 0.07) { ctx.fillStyle = 'rgba(238,246,255,0.38)'; ctx.fillRect(0, 0, W, H); }
    }
    if (shot.id === 'S10' && t < STRIKE2 + 0.18) {
      const g = cam.proj(VU, 0.3, VZ);
      if (t < STRIKE2 + 0.07) {
        // impact frame: the page goes pale blue, the figure stays ink
        ctx.fillStyle = 'rgba(234,244,255,0.82)'; ctx.fillRect(0, 0, W, H);
        drawVolt(ctx, cam, t);
      }
      if (g) drawBolt(ctx, [g[0] + 140, -30], g, 26 * (1 - smooth(STRIKE2 + 0.08, STRIKE2 + 0.18, t)) + 3, 502, t, 3);
    }
    if (shot.id === 'S7a') speedLines(ctx, t, smooth(37.0, 37.2, t) * (1 - smooth(38.3, 38.7, t)), 7);
    ctx.restore();
    TLA.drawPaper(ctx);
  }
  TLA.render = render;
  TLA.chars = { tanah, api, volt };
})();

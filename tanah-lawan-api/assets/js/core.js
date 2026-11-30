/* Tanah Lawan Api - core: deterministic helpers, easing, keyframes, camera, ink drawing.
   Everything here is a pure function of its inputs; nothing reads a clock. */
(function () {
  'use strict';
  const TLA = (window.TLA = window.TLA || {});
  const W = 1080, H = 1920;
  TLA.W = W; TLA.H = H;
  TLA.R = 6.0;          // arena radius (m)
  TLA.LINE_W = 0.16;    // arena line width (m)
  const DEG = Math.PI / 180;
  TLA.DEG = DEG;

  /* ---------- hashing, noise, PRNG ---------- */
  function hash(n) {
    n = Math.imul(n | 0, 0x27d4eb2d);
    n ^= n >>> 15; n = Math.imul(n, 0x85ebca6b);
    n ^= n >>> 13; n = Math.imul(n, 0xc2b2ae35);
    n ^= n >>> 16;
    return (n >>> 0) / 4294967296;
  }
  function hash2(a, b) { return hash(Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663)); }
  function rng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function vnoise(x, seed) {
    const i = Math.floor(x), f = x - i;
    const a = hash2(i, seed), b = hash2(i + 1, seed);
    const u = f * f * (3 - 2 * f);
    return a + (b - a) * u;
  }
  const snoise = (x, seed) => vnoise(x, seed) * 2 - 1;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const lerp = (a, b, s) => a + (b - a) * s;
  const smooth = (a, b, x) => { const s = clamp((x - a) / (b - a), 0, 1); return s * s * (3 - 2 * s); };
  const win = (t, a, b) => t >= a && t < b;
  Object.assign(TLA, { hash, hash2, rng, vnoise, snoise, clamp, lerp, smooth, win });

  /* ---------- easing ---------- */
  const EASE = {
    lin: (s) => s,
    in2: (s) => s * s,
    out2: (s) => 1 - (1 - s) * (1 - s),
    io2: (s) => (s < 0.5 ? 2 * s * s : 1 - 2 * (1 - s) * (1 - s)),
    in3: (s) => s * s * s,
    out3: (s) => 1 - Math.pow(1 - s, 3),
    io3: (s) => (s < 0.5 ? 4 * s * s * s : 1 - Math.pow(-2 * s + 2, 3) / 2),
    in4: (s) => s * s * s * s,
    out4: (s) => 1 - Math.pow(1 - s, 4),
    outExpo: (s) => (s >= 1 ? 1 : 1 - Math.pow(2, -10 * s)),
    inExpo: (s) => (s <= 0 ? 0 : Math.pow(2, 10 * s - 10)),
    outBack: (s) => { const c = 1.9, c3 = c + 1; return 1 + c3 * Math.pow(s - 1, 3) + c * Math.pow(s - 1, 2); },
    outBackS: (s) => { const c = 1.2, c3 = c + 1; return 1 + c3 * Math.pow(s - 1, 3) + c * Math.pow(s - 1, 2); },
    sine: (s) => -(Math.cos(Math.PI * s) - 1) / 2,
    step: (s) => (s >= 1 ? 1 : 0),
  };
  TLA.EASE = EASE;

  /* Keys: [{t, v, e}] sorted by t. Returns {a, b, s} with s already eased. */
  function sample(keys, t) {
    const n = keys.length;
    if (t <= keys[0].t) return { a: keys[0], b: keys[0], s: 0 };
    for (let i = 1; i < n; i++) {
      if (t < keys[i].t) {
        const a = keys[i - 1], b = keys[i];
        const raw = (t - a.t) / (b.t - a.t);
        return { a, b, s: (EASE[b.e] || EASE.io2)(raw), raw };
      }
    }
    return { a: keys[n - 1], b: keys[n - 1], s: 0 };
  }
  TLA.sample = sample;

  /* Scalar track from [[t, value, ease], ...] */
  function track(list) {
    const keys = list.map((k) => ({ t: k[0], v: k[1], e: k[2] || 'io2' }));
    return function (t) { const { a, b, s } = sample(keys, t); return lerp(a.v, b.v, s); };
  }
  TLA.track = track;

  /* ---------- camera ---------- */
  // p: {x,y,z, yaw, pitch, roll (deg), f (px), ox, oy (principal point shift px)}
  function makeCam(p) {
    const cy = Math.cos(p.yaw * DEG), sy = Math.sin(p.yaw * DEG);
    const cp = Math.cos(p.pitch * DEG), sp = Math.sin(p.pitch * DEG);
    const cr = Math.cos((p.roll || 0) * DEG), sr = Math.sin((p.roll || 0) * DEG);
    const cxs = W / 2 + (p.ox || 0), cys = H / 2 + (p.oy || 0);
    const cam = {
      p, x: p.x, y: p.y, z: p.z, f: p.f,
      right: [cy, 0, -sy], fwd: [sy * cp, sp, cy * cp],
      near: 0.08,
      // returns [sx, sy, depth] or null when behind the near plane
      proj(x, y, z) {
        const dx = x - p.x, dy = y - p.y, dz = z - p.z;
        const x1 = dx * cy - dz * sy;
        const z1 = dx * sy + dz * cy;
        const y2 = dy * cp - z1 * sp;
        const z2 = dy * sp + z1 * cp;
        if (z2 < this.near) return null;
        let u = (p.f * x1) / z2, v = (-p.f * y2) / z2;
        const ur = u * cr - v * sr, vr = u * sr + v * cr;
        return [cxs + ur, cys + vr, z2];
      },
      // camera-space depth only (for culling)
      depth(x, y, z) {
        const dx = x - p.x, dy = y - p.y, dz = z - p.z;
        const z1 = dx * sy + dz * cy;
        return dy * sp + z1 * cp;
      },
      dist(x, y, z) { return Math.hypot(x - p.x, y - p.y, z - p.z); },
      // screen y of the horizon at screen x (ground plane at infinity)
      horizonY() { return cys + p.f * Math.tan(p.pitch * DEG); },
    };
    return cam;
  }
  TLA.makeCam = makeCam;

  /* ---------- ink helpers ---------- */
  // 12 fps line boil: a stable small offset for a vertex id
  function boil(t, id, amp) {
    const k = Math.floor(t * 12);
    return [(hash2(k * 131 + id, 7) - 0.5) * 2 * amp, (hash2(k * 131 + id, 11) - 0.5) * 2 * amp];
  }
  TLA.boil = boil;

  function poly(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }
  TLA.poly = poly;

  // parallel hatching inside the current clip region, over a bounding box
  function hatch(ctx, x0, y0, x1, y1, gap, ang, color, lw) {
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = lw;
    const c = Math.cos(ang), s = Math.sin(ang);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const r = Math.hypot(x1 - x0, y1 - y0) / 2 + gap;
    ctx.beginPath();
    for (let d = -r; d <= r; d += gap) {
      const px = cx - s * d, py = cy + c * d;
      ctx.moveTo(px - c * r, py - s * r);
      ctx.lineTo(px + c * r, py + s * r);
    }
    ctx.stroke();
    ctx.restore();
  }
  TLA.hatch = hatch;

  // blobs drawn in layered passes so overlapping blobs merge into one outlined mass
  // items: [{x, y, r, rx?, ry?, rot?, heat}] ; passes: [{color, k (radius scale), pad (px), min heat}]
  function blobPasses(ctx, items, passes) {
    for (const ps of passes) {
      ctx.fillStyle = ps.color;
      ctx.beginPath();
      for (const it of items) {
        if (it.heat !== undefined && ps.minHeat !== undefined && it.heat < ps.minHeat) continue;
        const k = typeof ps.k === 'function' ? ps.k(it) : ps.k;
        const rx = (it.rx || it.r) * k + (ps.pad || 0), ry = (it.ry || it.r) * k + (ps.pad || 0);
        if (rx <= 0.3 || ry <= 0.3) continue;
        const ox = ps.ox ? ps.ox * it.r : 0, oy = ps.oy ? ps.oy * it.r : 0;
        ctx.moveTo(it.x + ox + rx * Math.cos(it.rot || 0), it.y + oy + rx * Math.sin(it.rot || 0));
        ctx.ellipse(it.x + ox, it.y + oy, rx, ry, it.rot || 0, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  }
  TLA.blobPasses = blobPasses;

  // a little rock chip polygon (unit size), seeded
  function chipShape(seed, n) {
    const r = rng(seed * 977 + 3);
    n = n || 5 + Math.floor(r() * 3);
    const pts = [];
    const a0 = r() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * Math.PI * 2 + (r() - 0.5) * 0.5;
      const rr = 0.75 + r() * 0.35;
      pts.push([Math.cos(a) * rr, Math.sin(a) * rr * (0.75 + r() * 0.2)]);
    }
    return pts;
  }
  TLA.chipShape = chipShape;

  // draw a rock chip at screen (x,y), radius px, rotation
  function drawChip(ctx, shape, x, y, rpx, rot, fill, shade, ink, lw) {
    if (rpx < 0.8) return;
    const c = Math.cos(rot), s = Math.sin(rot);
    const pts = shape.map((p) => [x + (p[0] * c - p[1] * s) * rpx, y + (p[0] * s + p[1] * c) * rpx]);
    poly(ctx, pts);
    ctx.fillStyle = fill; ctx.fill();
    if (rpx > 3) {
      // shaded lower-right half
      ctx.save(); ctx.clip();
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.moveTo(x - rpx * 1.5, y + rpx * 0.15); ctx.lineTo(x + rpx * 1.5, y - rpx * 0.35);
      ctx.lineTo(x + rpx * 1.5, y + rpx * 1.5); ctx.lineTo(x - rpx * 1.5, y + rpx * 1.5); ctx.closePath();
      ctx.fill();
      ctx.restore();
      poly(ctx, pts);
    }
    ctx.strokeStyle = ink; ctx.lineWidth = lw || Math.max(1, rpx * 0.16);
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  TLA.drawChip = drawChip;

  /* camera shake: sum of decaying noise from impact events [{t, amp(px), k}] */
  function shakeAt(events, t) {
    let dx = 0, dy = 0, rot = 0;
    for (let i = 0; i < events.length; i++) {
      const e = events[i];
      const a = t - e.t;
      if (a < 0 || a > 2.5) continue;
      const env = e.amp * Math.exp(-a * (e.k || 6));
      dx += env * snoise(t * 28, i * 13 + 1);
      dy += env * snoise(t * 31, i * 13 + 5);
      rot += env * 0.0009 * snoise(t * 17, i * 13 + 9);
    }
    return [dx, dy, rot];
  }
  TLA.shakeAt = shakeAt;
})();

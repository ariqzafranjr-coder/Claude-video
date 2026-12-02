/* Tanah Lawan Api - world: paper, sky, mesas, ground plates, arena line, pillars, pebbles,
   fire / dust / debris particles, foreground rocks. All drawing is a function of (camera, t). */
(function () {
  'use strict';
  const TLA = window.TLA;
  const { W, H, hash2, rng, snoise, vnoise, clamp, lerp, EASE, poly, hatch, blobPasses, chipShape, drawChip, boil } = TLA;

  const INK = '#3a2414';
  const C = {
    skyTop: '#f4e6c8', skyLow: '#efd8ae',
    groundFar: '#ecd5a8', groundNear: '#e0bd86',
    crack: '#8a6440', crackLite: 'rgba(255,244,220,0.55)',
    rockTop: '#ecc68a', rockLite: '#e2b273', rockMid: '#d49c58', rockDark: '#b37540',
    mesa: '#d9a462', mesaShade: '#bd8749', mesaInk: '#7a5230',
    line: '#15110e',
  };
  TLA.C = C; TLA.INK = INK;

  /* ---------- texture tiles (baked in Blender by tools/make_textures.py) ---------- */
  // Seamless greyscale noise tiles, thresholded here into flat comic tones: dark tongues and hot licks
  // for fire, lit/shadow crescents and a dot screen for dust and smoke. TLA.ready resolves once loaded.
  const TEX = {};
  // HyperFrames inlines composition scripts, so fall back to the project root when there is no script URL
  const scriptSrc = (document.currentScript && document.currentScript.src) || '';
  const texBase = /\/assets\/js\//.test(scriptSrc) ? new URL('../tex/', scriptSrc).href : new URL('assets/tex/', location.href).href;
  function loadImg(name) {
    return new Promise((res) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => res(null); // the film still renders, untextured
      im.src = new URL(name + '.png', texBase).href;
    });
  }
  function grey(im) {
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const v = new Float32Array(c.width * c.height);
    for (let i = 0; i < v.length; i++) v[i] = d[i * 4] / 255;
    return { v, w: c.width, h: c.height };
  }
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  function tile(src, fn) {
    const c = document.createElement('canvas'); c.width = src.w; c.height = src.h;
    const g = c.getContext('2d'); const img = g.createImageData(src.w, src.h);
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
      const o = fn(x, y);
      if (!o) continue;
      const i = (y * src.w + x) * 4;
      img.data[i] = o[0]; img.data[i + 1] = o[1]; img.data[i + 2] = o[2]; img.data[i + 3] = o[3];
    }
    g.putImageData(img, 0, 0);
    return c;
  }
  const edge = (x, a, b) => clamp((x - a) / (b - a), 0, 1);
  function fireTile(src) {
    const dark = hex('#cf4215'), hot = hex('#ffbe3c');
    return tile(src, (x, y) => {
      const v = src.v[y * src.w + x];
      const d = 1 - edge(v, 0.625, 0.645), h = edge(v, 0.845, 0.865);
      if (d > 0) return [dark[0], dark[1], dark[2], 255 * d];
      if (h > 0) return [hot[0], hot[1], hot[2], 255 * h];
      return null;
    });
  }
  function puffTile(src, lite, shade, deep) {
    lite = hex(lite); shade = hex(shade); deep = hex(deep);
    const W2 = src.w, H2 = src.h, at = (x, y) => 1 - src.v[((y + H2) % H2) * W2 + ((x + W2) % W2)];
    return tile(src, (x, y) => {
      // light from the upper left: compare each billow with its neighbour towards the light
      const sl = at(x, y) - at(x - 5, y - 6);
      const sh = 1 - edge(sl, -0.034, -0.026), dp = 1 - edge(sl, -0.085, -0.077);
      if (dp > 0) {
        // dot screen in the deepest shadow
        const gx = ((x % 8) + 8) % 8 - 3.5, gy = ((y % 8) + 8) % 8 - 3.5;
        const on = gx * gx + gy * gy < 5.5 ? 1 : 0;
        if (on) return [deep[0], deep[1], deep[2], 255 * dp];
      }
      if (sh > 0) return [shade[0], shade[1], shade[2], 255 * sh];
      const li = edge(sl, 0.045, 0.053);
      if (li > 0) return [lite[0], lite[1], lite[2], 255 * li];
      return null;
    });
  }
  TLA.ready = Promise.all([loadImg('fire'), loadImg('dust')]).then(([f, d]) => {
    if (f) TEX.fire = fireTile(grey(f));
    if (d) { const g = grey(d); TEX.dust = puffTile(g, '#fbf3e0', '#d6b98a', '#a07f52'); TEX.smoke = puffTile(g, '#c9bfae', '#8b7d6b', '#5d5043'); }
  });
  const patCache = new Map();
  let texId = 0;
  function texFill(g, name, x0, y0, x1, y1, scale, ox, oy) {
    const tl = TEX[name];
    if (!tl) return;
    let pat = patCache.get(g.canvas.__id + name);
    if (!pat) { g.canvas.__id = g.canvas.__id || 'c' + ++texId; pat = g.createPattern(tl, 'repeat'); patCache.set(g.canvas.__id + name, pat); }
    pat.setTransform(new DOMMatrix([scale, 0, 0, scale, ox, oy]));
    g.save();
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = pat;
    g.fillRect(x0, y0, x1 - x0, y1 - y0);
    g.restore();
  }

  /* ---------- paper grain (static, generated once) ---------- */
  let paper = null;
  function makePaper() {
    const pw = 540, ph = 960;
    const cv = document.createElement('canvas');
    cv.width = pw; cv.height = ph;
    const g = cv.getContext('2d');
    const img = g.createImageData(pw, ph);
    const r = rng(4242);
    for (let y = 0; y < ph; y++) {
      for (let x = 0; x < pw; x++) {
        const lo = vnoise(x * 0.018 + y * 0.004, 3) * 0.5 + vnoise(y * 0.021 - x * 0.003, 9) * 0.5;
        const v = 255 - (r() * 26 + lo * 22);
        const i = (y * pw + x) * 4;
        img.data[i] = v; img.data[i + 1] = v - 3; img.data[i + 2] = v - 10; img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    // fibres
    g.globalAlpha = 0.18; g.strokeStyle = '#8a6a48'; g.lineWidth = 0.6;
    for (let i = 0; i < 420; i++) {
      const x = r() * pw, y = r() * ph, a = r() * Math.PI, l = 3 + r() * 9;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (r() - 0.5) * 3, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    paper = cv;
  }
  function drawPaper(ctx) {
    if (!paper) makePaper();
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.42;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(paper, 0, 0, W, H);
    ctx.restore();
  }
  TLA.drawPaper = drawPaper;

  /* ---------- sky, clouds ---------- */
  const clouds = [];
  (function () {
    const r = rng(77);
    for (let i = 0; i < 12; i++) {
      clouds.push({ x: -900 + i * 165 + (r() - 0.5) * 120, y: 180 + r() * 380, z: 1100 + r() * 300, w: 170 + r() * 220, seed: 100 + i, bumps: 4 + Math.floor(r() * 4) });
    }
  })();
  function drawSky(ctx, cam, t) {
    const hy = cam.horizonY();
    const g = ctx.createLinearGradient(0, Math.min(hy - 1400, -200), 0, hy);
    g.addColorStop(0, C.skyTop); g.addColorStop(1, C.skyLow);
    ctx.fillStyle = g;
    ctx.fillRect(-200, -200, W + 400, H + 400);
    // clouds
    for (const c of clouds) {
      const x = c.x + t * 5.5;
      const p = cam.proj(x, c.y, c.z);
      if (!p) continue;
      const s = cam.f / p[2];
      const w = c.w * s;
      if (p[0] < -w * 1.2 || p[0] > W + w * 1.2 || p[1] < -w || p[1] > H + w) continue;
      drawCloud(ctx, p[0], p[1], w, c, t);
    }
  }
  function drawCloud(ctx, x, y, w, c, t) {
    const r = rng(c.seed);
    const n = c.bumps;
    const h = w * 0.32;
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y);
    let px = x - w / 2;
    for (let i = 0; i < n; i++) {
      const bw = (w / n) * (0.8 + r() * 0.5);
      const bh = h * (0.55 + r() * 0.6) * (i === 0 || i === n - 1 ? 0.65 : 1);
      const nx = Math.min(x + w / 2, px + bw);
      ctx.bezierCurveTo(px, y - bh * 1.25, nx, y - bh * 1.25, nx, y - bh * 0.15);
      px = nx;
    }
    ctx.lineTo(x + w / 2, y);
    ctx.quadraticCurveTo(x, y + h * 0.12, x - w / 2, y);
    ctx.closePath();
    ctx.fillStyle = 'rgba(250,243,226,0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(150,118,80,0.75)';
    ctx.lineWidth = Math.max(1.2, w * 0.012);
    ctx.stroke();
    // streaks under the cloud
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const sx = x - w * (0.35 - i * 0.12) + r() * 10, sy = y + h * (0.08 + i * 0.1);
      ctx.moveTo(sx, sy); ctx.lineTo(sx + w * (0.35 + r() * 0.3), sy);
    }
    ctx.strokeStyle = 'rgba(150,118,80,0.45)';
    ctx.lineWidth = Math.max(1, w * 0.008);
    ctx.stroke();
    ctx.restore();
  }

  /* ---------- mesas on the horizon ---------- */
  const mesas = [];
  (function () {
    const r = rng(31);
    const defs = [
      [-260, 330, 120, 34], [-120, 300, 95, 46], [-10, 360, 70, 30], [80, 310, 130, 52], [230, 340, 110, 40],
      [-420, 400, 160, 30], [380, 420, 150, 36], [10, 470, 200, 22], [-200, 520, 220, 26], [300, 540, 240, 24],
    ];
    for (let i = 0; i < defs.length; i++) {
      const [cx, z, w, h] = defs[i];
      const pts = [];
      const x0 = cx - w / 2, x1 = cx + w / 2;
      const tl = 0.18 + r() * 0.12, tr = 0.62 + r() * 0.15;
      pts.push([x0 - w * 0.12, 0]);
      pts.push([x0 + w * 0.05, h * (0.28 + r() * 0.1)]);
      pts.push([x0 + w * (tl - 0.04), h * (0.55 + r() * 0.1)]);
      pts.push([x0 + w * tl, h * (0.96 + r() * 0.06)]);
      const steps = 3 + Math.floor(r() * 3);
      for (let k = 1; k < steps; k++) pts.push([x0 + w * (tl + ((tr - tl) * k) / steps), h * (0.97 + (r() - 0.5) * 0.06)]);
      pts.push([x0 + w * tr, h]);
      pts.push([x0 + w * (tr + 0.05), h * (0.6 + r() * 0.12)]);
      pts.push([x0 + w * (tr + 0.12), h * (0.45 + r() * 0.1)]);
      pts.push([x1, h * (0.18 + r() * 0.1)]);
      pts.push([x1 + w * 0.15, 0]);
      mesas.push({ pts, z, h, w, cx, seed: 200 + i, tr, x0 });
    }
    mesas.sort((a, b) => b.z - a.z);
  })();
  function mixHex(a, b, s) {
    const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    const r = Math.round(lerp((pa >> 16) & 255, (pb >> 16) & 255, s));
    const g = Math.round(lerp((pa >> 8) & 255, (pb >> 8) & 255, s));
    const bl = Math.round(lerp(pa & 255, pb & 255, s));
    return 'rgb(' + r + ',' + g + ',' + bl + ')';
  }
  TLA.mixHex = mixHex;
  function drawMesas(ctx, cam, t) {
    for (const m of mesas) {
      const sp = m.pts.map((q, i) => {
        const p = cam.proj(q[0], q[1] - 3, m.z);
        if (!p) return null;
        const b = boil(t, m.seed * 50 + i, 0.6);
        return [p[0] + b[0], p[1] + b[1]];
      });
      if (sp.some((p) => !p)) continue;
      let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
      for (const p of sp) { minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]); miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); }
      if (maxx < -50 || minx > W + 50 || miny > H + 50 || maxy < -50) continue;
      const far = clamp((m.z - 300) / 260, 0, 1) * 0.55;
      ctx.save();
      poly(ctx, sp);
      ctx.fillStyle = mixHex(C.mesa, C.skyLow, far);
      ctx.fill();
      ctx.clip();
      // shadow side (right of the top-right shoulder)
      const sh = cam.proj(m.x0 + m.w * m.tr, m.h, m.z);
      if (sh) {
        ctx.fillStyle = mixHex(C.mesaShade, C.skyLow, far);
        ctx.beginPath();
        ctx.moveTo(sh[0] - 2, sh[1] - 4);
        ctx.lineTo(maxx + 20, miny - 10); ctx.lineTo(maxx + 20, maxy + 10);
        ctx.lineTo(sh[0] - (maxx - minx) * 0.08, maxy + 10); ctx.closePath();
        ctx.fill();
      }
      // strata
      const s = cam.f / Math.max(1, cam.depth(m.cx, m.h / 2, m.z));
      ctx.strokeStyle = mixHex(C.mesaInk, C.skyLow, far + 0.25);
      ctx.lineWidth = Math.max(0.7, 0.6 * s);
      ctx.beginPath();
      for (let k = 1; k < 5; k++) {
        const yy = lerp(maxy, miny, k / 5.5);
        ctx.moveTo(minx, yy + Math.sin(k * 3.1) * 2); ctx.lineTo(maxx, yy - Math.cos(k * 2.3) * 2);
      }
      // gullies
      const rr = rng(m.seed);
      for (let k = 0; k < 7; k++) {
        const gx = lerp(minx, maxx, 0.12 + rr() * 0.76);
        ctx.moveTo(gx, miny + (maxy - miny) * (0.05 + rr() * 0.2));
        ctx.lineTo(gx + (rr() - 0.5) * 6, miny + (maxy - miny) * (0.45 + rr() * 0.4));
      }
      ctx.stroke();
      ctx.restore();
      poly(ctx, sp);
      ctx.strokeStyle = mixHex(C.mesaInk, C.skyLow, far);
      ctx.lineWidth = Math.max(1, 0.9 * s);
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
  }

  /* ---------- ground ---------- */
  const GRID = { c: 2.4, x0: -40, x1: 40, z0: -26, z1: 80 };
  const gpts = [], gedges = [], gcells = [];
  const stones = [];
  (function () {
    const r = rng(9001);
    const nx = Math.round((GRID.x1 - GRID.x0) / GRID.c) + 1;
    const nz = Math.round((GRID.z1 - GRID.z0) / GRID.c) + 1;
    GRID.nx = nx; GRID.nz = nz;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      gpts.push([GRID.x0 + i * GRID.c + (r() - 0.5) * 1.5, GRID.z0 + j * GRID.c + (r() - 0.5) * 1.5]);
    }
    const id = (i, j) => j * nx + i;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      if (i < nx - 1 && r() < 0.9) gedges.push([id(i, j), id(i + 1, j), (r() - 0.5) * 0.5]);
      if (j < nz - 1 && r() < 0.9) gedges.push([id(i, j), id(i, j + 1), (r() - 0.5) * 0.5]);
      if (i < nx - 1 && j < nz - 1) gcells.push([id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1), (r() - 0.5)]);
    }
    for (let i = 0; i < 700; i++) {
      const x = -16 + r() * 32, z = -12 + r() * 34;
      stones.push({ x, z, s: 0.025 + r() * r() * 0.08, seed: i + 50, rot: r() * 6.28 });
    }
  })();
  const pcache = new Array(gpts.length);

  function drawGround(ctx, cam, t) {
    const hy = cam.horizonY();
    if (hy > H + 50) return;
    const g = ctx.createLinearGradient(0, Math.max(hy, -400), 0, H);
    g.addColorStop(0, C.groundFar); g.addColorStop(1, C.groundNear);
    ctx.fillStyle = g;
    ctx.fillRect(-200, Math.max(-200, hy), W + 400, H + 400);

    for (let i = 0; i < gpts.length; i++) {
      const q = gpts[i];
      const d = cam.depth(q[0], 0, q[1]);
      pcache[i] = d > 0.15 && d < 90 ? cam.proj(q[0], 0, q[1]) : null;
    }
    // plate tones
    for (const c of gcells) {
      const a = pcache[c[0]], b = pcache[c[1]], cc = pcache[c[2]], d = pcache[c[3]];
      if (!a || !b || !cc || !d) continue;
      if (a[2] > 40) continue;
      const v = c[4];
      ctx.fillStyle = v < 0 ? 'rgba(150,100,50,' + (-v * 0.09).toFixed(3) + ')' : 'rgba(255,246,222,' + (v * 0.16).toFixed(3) + ')';
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(cc[0], cc[1]); ctx.lineTo(d[0], d[1]); ctx.closePath(); ctx.fill();
    }
    // cracks between plates, bucketed by width and fade
    const buckets = new Map();
    for (const e of gedges) {
      const pa = pcache[e[0]], pb = pcache[e[1]];
      if (!pa || !pb) continue;
      const qa = gpts[e[0]], qb = gpts[e[1]];
      const mx = (qa[0] + qb[0]) / 2 + (qb[1] - qa[1]) * e[2] * 0.3, mz = (qa[1] + qb[1]) / 2 - (qb[0] - qa[0]) * e[2] * 0.3;
      const pm = cam.proj(mx, 0, mz);
      if (!pm) continue;
      const dep = (pa[2] + pb[2]) / 2;
      const wpx = clamp((0.03 * cam.f) / dep, 0.5, 4.5);
      const fade = clamp(1.15 - dep / 38, 0.0, 1);
      if (fade < 0.08) continue;
      const key = Math.round(wpx * 2) + ':' + Math.round(fade * 5);
      let arr = buckets.get(key);
      if (!arr) { arr = []; buckets.set(key, arr); }
      arr.push(pa, pm, pb);
    }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const [key, arr] of buckets) {
      const [w2, f5] = key.split(':').map(Number);
      const w = w2 / 2, fade = f5 / 5;
      ctx.beginPath();
      for (let i = 0; i < arr.length; i += 3) { ctx.moveTo(arr[i][0], arr[i][1]); ctx.lineTo(arr[i + 1][0], arr[i + 1][1]); ctx.lineTo(arr[i + 2][0], arr[i + 2][1]); }
      ctx.globalAlpha = fade * 0.75;
      ctx.strokeStyle = C.crack; ctx.lineWidth = w; ctx.stroke();
      if (w >= 1.5) {
        ctx.save(); ctx.translate(0, Math.max(1, w * 0.6));
        ctx.globalAlpha = fade * 0.7; ctx.strokeStyle = C.crackLite; ctx.lineWidth = w * 0.55; ctx.stroke();
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    // small stones
    for (const s of stones) {
      const d = cam.depth(s.x, s.s, s.z);
      if (d < 0.2 || d > 26) continue;
      const p = cam.proj(s.x, s.s * 0.5, s.z);
      if (!p || p[0] < -20 || p[0] > W + 20 || p[1] < -20 || p[1] > H + 20) continue;
      const rpx = (s.s * cam.f) / p[2];
      if (rpx < 1.1) continue;
      drawChip(ctx, chipShape(s.seed), p[0], p[1], rpx, s.rot, C.rockLite, C.rockDark, INK, Math.max(0.8, rpx * 0.18));
    }
  }

  // filled ring on the ground (arena line, scorch marks)
  function groundRing(ctx, cam, cx, cz, r0, r1, n, jitterSeed, t) {
    ctx.beginPath();
    let prev = null;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const j = jitterSeed ? (hash2(i % n, jitterSeed) - 0.5) * 0.03 + boil(t, (i % n) + jitterSeed, 0.006)[0] : 0;
      const ca = Math.cos(a), sa = Math.sin(a);
      const pi = cam.proj(cx + ca * (r0 + j), 0, cz + sa * (r0 + j));
      const po = cam.proj(cx + ca * (r1 + j), 0, cz + sa * (r1 + j));
      if (prev && pi && po && prev[0] && prev[1]) {
        ctx.moveTo(prev[0][0], prev[0][1]); ctx.lineTo(prev[1][0], prev[1][1]); ctx.lineTo(po[0], po[1]); ctx.lineTo(pi[0], pi[1]); ctx.closePath();
      }
      prev = [pi, po];
    }
  }
  function drawArenaLine(ctx, cam, t) {
    const R = TLA.R, w = TLA.LINE_W;
    groundRing(ctx, cam, 0, 0, R - w / 2, R + w / 2, 220, 5, t);
    ctx.fillStyle = C.line;
    ctx.fill();
  }

  /* ---------- ground decals: growing cracks, scorch ---------- */
  function makeCrack(def) {
    const r = rng(def.seed);
    const branches = [];
    for (let b = 0; b < def.n; b++) {
      let a = def.a0 !== undefined ? def.a0 + (b - (def.n - 1) / 2) * (def.spread || 2.4) : (b / def.n) * Math.PI * 2 + (r() - 0.5) * 0.6;
      const pts = [[0, 0]];
      const len = def.len * (0.6 + r() * 0.5);
      const segs = 7;
      let x = 0, z = 0;
      for (let s = 0; s < segs; s++) {
        a += (r() - 0.5) * 0.9;
        x += (Math.cos(a) * len) / segs; z += (Math.sin(a) * len) / segs;
        pts.push([x, z]);
      }
      branches.push(pts);
    }
    return Object.assign({ branches }, def);
  }
  function drawCracks(ctx, cam, t, cracks) {
    for (const c of cracks) {
      if (t < c.t0) continue;
      if (c.t1 !== undefined && t > c.t1) continue;
      const g = EASE.out3(clamp((t - c.t0) / c.dur, 0, 1));
      for (const br of c.branches) {
        const n = br.length - 1;
        const upto = g * n;
        const sp = [];
        for (let i = 0; i <= Math.ceil(upto); i++) {
          let q = br[Math.min(i, n)];
          if (i > upto) { const a = br[i - 1], b = br[Math.min(i, n)], f = upto - (i - 1); q = [lerp(a[0], b[0], f), lerp(a[1], b[1], f)]; }
          const p = cam.proj(c.u + q[0], 0, c.z + q[1]);
          if (!p) { sp.length = 0; break; }
          sp.push(p);
        }
        if (sp.length < 2) continue;
        const dep = sp[0][2];
        ctx.beginPath();
        ctx.moveTo(sp[0][0], sp[0][1]);
        for (let i = 1; i < sp.length; i++) ctx.lineTo(sp[i][0], sp[i][1]);
        ctx.strokeStyle = c.color || '#4a2f18';
        ctx.lineWidth = clamp(((c.w || 0.05) * cam.f) / dep, 1, 9);
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,240,210,0.6)';
        ctx.lineWidth = Math.max(0.6, ctx.lineWidth * 0.35);
        ctx.save(); ctx.translate(0, ctx.lineWidth * 1.6); ctx.stroke(); ctx.restore();
      }
    }
  }
  function drawScorches(ctx, cam, t, scorches) {
    for (const s of scorches) {
      const a = clamp((t - s.t0) / 0.5, 0, 1) * (1 - clamp((t - s.t1) / 2.5, 0, 1));
      if (a <= 0) continue;
      ctx.save();
      ctx.globalAlpha = a * 0.5;
      ctx.beginPath();
      const n = 40;
      for (let i = 0; i <= n; i++) {
        const ang = (i / n) * Math.PI * 2;
        const rr = s.r * (0.8 + 0.3 * hash2(i % n, 77));
        const p = cam.proj(s.u + Math.cos(ang) * rr * s.ru, 0.005, s.z + Math.sin(ang) * rr);
        if (!p) continue;
        if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
      }
      ctx.closePath();
      ctx.fillStyle = '#5a3418';
      ctx.fill();
      ctx.restore();
    }
  }

  /* ---------- pillars ---------- */
  const LIGHT = (function () { const v = [-0.55, 0.72, -0.42]; const l = Math.hypot(...v); return v.map((x) => x / l); })();
  function faceColor(n) {
    const b = n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2];
    if (n[1] > 0.5) return [C.rockTop, b];
    if (b > 0.45) return [C.rockLite, b];
    if (b > 0.05) return [C.rockMid, b];
    return [C.rockDark, b];
  }
  function pillarHeight(pl, t) {
    if (pl.hFn) return pl.hFn(t);
    if (t < pl.t0) return 0;
    let h;
    const s = clamp((t - pl.t0) / pl.dur, 0, 1);
    h = pl.H * (EASE[pl.ease || 'outBack'])(s);
    if (pl.sink && t > pl.sink[0]) {
      const k = clamp((t - pl.sink[0]) / pl.sink[1], 0, 1);
      h *= 1 - (pl.crumble ? EASE.in2(k) : EASE.io2(k));
    }
    return Math.max(0, h);
  }
  TLA.pillarHeight = pillarHeight;
  function pillarShake(pl, t) {
    let a = 0;
    if (t >= pl.t0 && t < pl.t0 + pl.dur + 0.35) a = 0.035;
    if (pl.sink && t >= pl.sink[0] && t < pl.sink[0] + pl.sink[1]) a = pl.crumble ? 0.06 : 0.025;
    if (pl.shakeFn) a = Math.max(a, pl.shakeFn(t));
    return a ? [a * snoise(t * 40, pl.seed), a * snoise(t * 43, pl.seed + 1)] : [0, 0];
  }
  function drawPillar(ctx, cam, pl, t) {
    const h = pillarHeight(pl, t);
    if (h < 0.02) return;
    const sh = pillarShake(pl, t);
    const x0 = pl.u - pl.w / 2 + sh[0], x1 = pl.u + pl.w / 2 + sh[0];
    const z0 = pl.z - pl.d / 2 + sh[1], z1 = pl.z + pl.d / 2 + sh[1];
    const y0 = -0.02, y1 = h;
    const faces = [
      { n: [0, 0, -1], c: [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], axis: 'x' },
      { n: [0, 0, 1], c: [[x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1]], axis: 'x' },
      { n: [-1, 0, 0], c: [[x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1]], axis: 'z' },
      { n: [1, 0, 0], c: [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], axis: 'z' },
      { n: [0, 1, 0], c: [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], axis: 'top' },
    ];
    const dist = cam.dist(pl.u, h / 2, pl.z);
    const lw = clamp((0.035 * cam.f) / Math.max(0.5, cam.depth(pl.u, h / 2, pl.z)), 1.4, 6);
    for (const fc of faces) {
      const cx = (fc.c[0][0] + fc.c[2][0]) / 2, cy = (fc.c[0][1] + fc.c[2][1]) / 2, cz = (fc.c[0][2] + fc.c[2][2]) / 2;
      const vis = fc.n[0] * (cam.x - cx) + fc.n[1] * (cam.y - cy) + fc.n[2] * (cam.z - cz);
      if (vis <= 0) continue;
      const sp = fc.c.map((q) => cam.proj(q[0], q[1], q[2]));
      if (sp.some((p) => !p)) continue;
      const [col, bright] = faceColor(fc.n);
      ctx.save();
      poly(ctx, sp);
      ctx.fillStyle = col; ctx.fill();
      ctx.clip();
      let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
      for (const p of sp) { minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]); miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); }
      if (bright < 0.1 && fc.axis !== 'top') hatch(ctx, minx, miny, maxx, maxy, clamp(lw * 3.2, 7, 16), -1.05, 'rgba(90,52,24,0.55)', Math.max(0.8, lw * 0.35));
      // block seams and joints
      ctx.strokeStyle = 'rgba(70,40,18,0.75)';
      ctx.lineWidth = Math.max(0.9, lw * 0.5);
      ctx.beginPath();
      if (fc.axis !== 'top') {
        const r = rng(pl.seed * 7 + (fc.n[0] + 2) * 3 + fc.n[2]);
        const rowH = 0.85;
        const a0 = fc.c[0], a1 = fc.c[1];
        for (let yy = rowH * (0.7 + r() * 0.4), row = 0; yy < h - 0.15; yy += rowH * (0.85 + r() * 0.3), row++) {
          const p0 = cam.proj(a0[0], yy, a0[2]), p1 = cam.proj(a1[0], yy + (r() - 0.5) * 0.06, a1[2]);
          if (p0 && p1) { ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); }
          const jf = row % 2 ? 0.35 + r() * 0.1 : 0.62 + r() * 0.1;
          const jx = lerp(a0[0], a1[0], jf), jz = lerp(a0[2], a1[2], jf);
          const q0 = cam.proj(jx, yy, jz), q1 = cam.proj(jx + (r() - 0.5) * 0.05, Math.min(h, yy + rowH * 0.95), jz);
          if (q0 && q1) { ctx.moveTo(q0[0], q0[1]); ctx.lineTo(q1[0], q1[1]); }
        }
        ctx.stroke();
        // a zig-zag crack
        ctx.beginPath();
        const cf = 0.25 + r() * 0.5;
        let yy = h * (0.25 + r() * 0.3);
        let p = cam.proj(lerp(a0[0], a1[0], cf), yy, lerp(a0[2], a1[2], cf));
        if (p) ctx.moveTo(p[0], p[1]);
        for (let k = 0; k < 5; k++) {
          yy += h * 0.07;
          const f2 = cf + (k % 2 ? 0.06 : -0.05);
          p = cam.proj(lerp(a0[0], a1[0], f2), Math.min(h, yy), lerp(a0[2], a1[2], f2));
          if (p) ctx.lineTo(p[0], p[1]);
        }
        ctx.lineWidth = Math.max(0.8, lw * 0.4);
        ctx.stroke();
        if (pl.marks && fc.n[0] === 1) {
          for (const mk of pl.marks) {
            const g = EASE.out3(clamp((t - mk.t0) / 0.18, 0, 1));
            if (g <= 0) continue;
            const yc = mk.y - (pl.H - h);
            for (const [col, sc] of [['rgba(90,52,24,0.72)', 1], ['rgba(40,22,10,0.6)', 0.55]]) {
              ctx.beginPath();
              for (let i = 0; i <= 14; i++) {
                const a = (i / 14) * Math.PI * 2, rr = mk.r * sc * g * (0.7 + 0.45 * hash2(i % 14, mk.seed * 7 + sc * 10));
                const q = cam.proj(x1 + 0.002, yc + Math.sin(a) * rr, pl.z + mk.z + Math.cos(a) * rr * 1.2);
                if (q) { if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); }
              }
              ctx.closePath(); ctx.fillStyle = col; ctx.fill();
            }
          }
        }
      } else {
        // broken ground on the top
        const r = rng(pl.seed * 11);
        for (let k = 0; k < 3; k++) {
          const ax = lerp(x0, x1, r()), az = lerp(z0, z1, r());
          const bx = lerp(x0, x1, r()), bz = lerp(z0, z1, r());
          const p0 = cam.proj(ax, y1, az), p1 = cam.proj((ax + bx) / 2 + 0.05, y1, (az + bz) / 2), p2 = cam.proj(bx, y1, bz);
          if (p0 && p1 && p2) { ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); }
        }
        ctx.stroke();
      }
      ctx.restore();
      poly(ctx, sp);
      ctx.strokeStyle = INK; ctx.lineWidth = lw; ctx.lineJoin = 'round';
      ctx.stroke();
    }
    // chunky lip at the top edge (front face), reads as broken rock
    const r = rng(pl.seed * 13);
    const chips = Math.round(pl.w * 4);
    for (let k = 0; k < chips; k++) {
      const cx = lerp(x0 + 0.08, x1 - 0.08, (k + 0.5) / chips);
      const p = cam.proj(cx, y1 + 0.03, z0 + 0.06);
      if (!p) continue;
      const rpx = (0.07 * cam.f) / p[2];
      if (rpx > 2) drawChip(ctx, chipShape(pl.seed * 31 + k), p[0], p[1], rpx * (0.7 + r() * 0.5), r() * 6, C.rockTop, C.rockMid, INK, lw * 0.6);
    }
    return dist;
  }

  /* ---------- pebbles ---------- */
  // pb: {u, z, s, seed, vib:[t0,t1], rise:[t0,dur,height], drop?:[t0, du, dz], orbit?, t0?, t1?}
  function pebblePos(pb, t, ctxObj) {
    if (pb.orbit) return pb.orbit(t, pb, ctxObj);
    let x = pb.u, y = pb.s * 0.55, z = pb.z, rot = pb.rot || 0;
    if (pb.vib && t >= pb.vib[0] && t < pb.vib[1] + (pb.rise ? pb.rise[1] : 0)) {
      const k = Math.floor(t * 30);
      const amp = 0.012 * Math.min(1, (t - pb.vib[0]) / 0.3);
      x += (hash2(k, pb.seed) - 0.5) * 2 * amp;
      z += (hash2(k, pb.seed + 3) - 0.5) * 2 * amp;
      y += hash2(k, pb.seed + 5) * amp * 0.9;
      rot += (hash2(k, pb.seed + 7) - 0.5) * 0.25;
    }
    if (pb.rise && t >= pb.rise[0]) {
      const s = clamp((t - pb.rise[0]) / pb.rise[1], 0, 1);
      const hov = pb.rise[2] * EASE.out2(s);
      const bob = s >= 1 ? 0.03 * Math.sin((t - pb.rise[0] - pb.rise[1]) * 2.4 + pb.seed) : 0;
      y += hov + bob * Math.min(1, (t - pb.rise[0] - pb.rise[1]) * 2);
      rot += (t - pb.rise[0]) * (0.6 + (pb.seed % 5) * 0.2);
      x += 0.04 * Math.sin(t * 1.3 + pb.seed) * s;
    }
    if (pb.drop && t >= pb.drop[0]) {
      const s = clamp((t - pb.drop[0]) / 0.55, 0, 1);
      const y0 = y;
      const fall = y0 - pb.s * 0.55;
      const hop = s < 1 ? Math.abs(Math.sin(s * Math.PI * 2.0)) * (1 - s) * 0.12 : 0;
      y = pb.s * 0.55 + fall * (1 - EASE.in2(Math.min(1, s * 1.6))) * (s < 0.62 ? 1 : 0) + hop;
      x += pb.drop[1] * EASE.out2(s);
      z += pb.drop[2] * EASE.out2(s);
    }
    if (pb.ride) y += pb.ride(t);
    return [x, y, z, rot];
  }
  function drawPebble(ctx, cam, pb, pos, prev) {
    if (pos[1] < -50) return; // thrown and gone
    const p = cam.proj(pos[0], pos[1], pos[2]);
    if (!p) return;
    const rpx = (pb.s * cam.f) / p[2];
    if (rpx < 1) return;
    if (prev && prev[1] > -50) {
      // a thrown stone trails three ink speed lines
      const q = cam.proj(prev[0], prev[1], prev[2]);
      if (q) {
        const dx = p[0] - q[0], dy = p[1] - q[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
        ctx.save(); ctx.strokeStyle = INK; ctx.lineCap = 'round';
        for (let k = -1; k <= 1; k++) {
          ctx.lineWidth = Math.max(1.5, rpx * (k ? 0.12 : 0.18));
          const o = k * rpx * 0.55, back = k ? 0.75 : 1.1;
          ctx.beginPath(); ctx.moveTo(p[0] - dx / L * rpx * 1.2 + nx * o, p[1] - dy / L * rpx * 1.2 + ny * o);
          ctx.lineTo(p[0] - dx * back + nx * o, p[1] - dy * back + ny * o); ctx.stroke();
        }
        ctx.restore();
      }
    }
    // contact shadow when floating
    if (pos[1] > pb.s * 0.8) {
      const g = cam.proj(pos[0], 0.003, pos[2]);
      if (g) {
        const gr = (pb.s * cam.f) / g[2];
        ctx.fillStyle = 'rgba(110,70,35,' + (0.28 * clamp(1 - pos[1] / 2.5, 0.15, 1)).toFixed(3) + ')';
        ctx.beginPath(); ctx.ellipse(g[0], g[1], gr * 0.9, gr * 0.3, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    drawChip(ctx, chipShape(pb.seed), p[0], p[1], rpx, pos[3], '#d29a56', '#a86a36', INK, clamp(rpx * 0.16, 1, 4));
  }

  /* ---------- particles ---------- */
  // emitter: {kind, t0, t1, rate, life, seed, spawn(i, te, r) -> {p, v, a, k, s}}
  function particles(em, t, cam) {
    const out = [];
    const last = Math.floor((Math.min(t, em.t1) - em.t0) * em.rate);
    if (last < 0) return out;
    const first = Math.max(0, Math.floor((t - em.life - em.t0) * em.rate));
    for (let i = first; i <= last; i++) {
      const te = em.t0 + i / em.rate;
      const age = t - te;
      if (age < 0) continue;
      const r = rng(em.seed * 7919 + i * 31);
      const sp = em.spawn(i, te, r);
      const life = sp.life || em.life;
      if (age > life) continue;
      const x = age / life;
      const k = sp.k || 0;
      const f = k > 0 ? (1 - Math.exp(-k * age)) / k : age;
      let px = sp.p[0] + sp.v[0] * f + 0.5 * (sp.a ? sp.a[0] : 0) * age * age;
      let py = sp.p[1] + sp.v[1] * f + 0.5 * (sp.a ? sp.a[1] : 0) * age * age;
      let pz = sp.p[2] + sp.v[2] * f + 0.5 * (sp.a ? sp.a[2] : 0) * age * age;
      if (sp.post) { const q = sp.post(px, py, pz, age, life); px = q[0]; py = q[1]; pz = q[2]; }
      if (py < (sp.floor || 0.04)) py = sp.floor || 0.04;
      const pr = cam.proj(px, py, pz);
      if (!pr) continue;
      let env;
      if (em.kind === 'fire') env = Math.min(1, x / 0.12) * (1 - x * x) * (0.75 + 0.5 * x);
      else if (em.kind === 'dust') env = Math.min(1, x / 0.18) * (1 - Math.pow(x, 1.6));
      else if (em.kind === 'smoke') env = Math.min(1, 0.35 + x * 1.6) * (1 - Math.pow(x, 2.2));
      else if (em.kind === 'spark') env = 1 - x;
      else env = 1;
      const r0 = (sp.s * env * cam.f) / pr[2];
      if (r0 < 0.6) continue;
      // screen-space stretch along motion
      let rot = 0, rx = r0, ry = r0, ta, tail;
      if (em.kind === 'fire') {
        const f2 = k > 0 ? (1 - Math.exp(-k * Math.max(0, age - 0.04))) / k : Math.max(0, age - 0.04);
        const prv = cam.proj(sp.p[0] + sp.v[0] * f2, sp.p[1] + sp.v[1] * f2 + 0.5 * (sp.a ? sp.a[1] : 0) * (age - 0.04) * (age - 0.04), sp.p[2] + sp.v[2] * f2);
        if (prv) {
          const dx = pr[0] - prv[0], dy = pr[1] - prv[1];
          const sp2 = Math.hypot(dx, dy);
          rot = Math.atan2(dy, dx);
          rx = r0 * (1 + clamp(sp2 / (r0 + 1), 0, 1.2) * 0.55);
          ry = r0 * 0.92;
          // trailing tail: opposite the motion, pulled upward
          let tx = -dx / (sp2 + 1e-3) * clamp(sp2 / 6, 0, 1) * 0.9, ty = -dy / (sp2 + 1e-3) * clamp(sp2 / 6, 0, 1) * 0.9 - 0.85;
          ta = Math.atan2(ty, tx); tail = r0 * (0.7 + 0.9 * (1 - x)) * (0.8 + 0.4 * hash2(i, 3)) + clamp(sp2 * 0.35, 0, r0 * 1.6);
        }
      }
      let x0, y0;
      if (em.kind === 'spark') {
        // the streak runs back along the path 0.035 s
        const ab = Math.max(0, age - 0.035), fb = k > 0 ? (1 - Math.exp(-k * ab)) / k : ab;
        const pb = cam.proj(sp.p[0] + sp.v[0] * fb + 0.5 * sp.a[0] * ab * ab, Math.max(0.03, sp.p[1] + sp.v[1] * fb + 0.5 * sp.a[1] * ab * ab), sp.p[2] + sp.v[2] * fb + 0.5 * sp.a[2] * ab * ab);
        if (!pb) continue;
        x0 = pb[0]; y0 = pb[1];
      }
      out.push({ x: pr[0], y: pr[1], d: pr[2], r: r0, rx, ry, rot, heat: 1 - x, seed: i, w: [px, py, pz], ta: ta === undefined ? -Math.PI / 2 : ta, tail: tail || r0, x0, y0 });
    }
    return out;
  }
  TLA.particles = particles;

  const FIRE_PASSES = [
    { color: '#9c2a0c', k: 1, pad: 2.5 },
    { color: '#f36a1d', k: 1 },
    { color: '#ff9a2e', k: 0.7, minHeat: 0.28 },
    { color: '#ffd85e', k: 0.4, minHeat: 0.55 },
  ];
  const DUST_PASSES = [
    { color: '#b8956a', k: 1, pad: 1.6 },
    { color: '#e8d3a9', k: 1 },
    { color: '#f2e4c6', k: 0.5, ox: -0.25, oy: -0.28 },
  ];
  TLA.FIRE_PASSES = FIRE_PASSES; TLA.DUST_PASSES = DUST_PASSES;
  const FIRE_P = [
    { c: '#9c2a0c', k: 1, pad: 2.5 }, { c: '#f36a1d', k: 1, pad: 0 },
    { c: '#ff9a2e', k: 0.68, pad: 0, h: 0.25 }, { c: '#ffd85e', k: 0.38, pad: 0, h: 0.52 },
  ];
  function firePasses(ctx, items, passes) {
    for (const ps of passes || FIRE_P) {
      ctx.fillStyle = ps.c;
      ctx.beginPath();
      for (const it of items) {
        if (ps.h && it.heat < ps.h) continue;
        const r = it.r * ps.k + ps.pad;
        if (r < 0.5) continue;
        const tl = it.tail * ps.k + ps.pad * 1.6;
        const ta = it.ta;
        const tx = it.x + Math.cos(ta) * (r + tl), ty = it.y + Math.sin(ta) * (r + tl);
        const a1 = ta + 1.92;
        ctx.moveTo(tx, ty);
        ctx.lineTo(it.x + Math.cos(a1) * r, it.y + Math.sin(a1) * r);
        ctx.arc(it.x, it.y, r, a1, a1 + 2.44);
        ctx.closePath();
      }
      ctx.fill();
    }
  }
  TLA.firePasses = firePasses;
  // fire, dust and smoke are drawn opaque on a layer, textured there, then laid onto the frame
  let layer = null, lctx = null;
  function layerBox(ps, pad) {
    if (!layer) { layer = document.createElement('canvas'); layer.width = W; layer.height = H; lctx = layer.getContext('2d'); }
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const q of ps) { const r = q.r + (q.tail || 0) + pad; x0 = Math.min(x0, q.x - r); y0 = Math.min(y0, q.y - r); x1 = Math.max(x1, q.x + r); y1 = Math.max(y1, q.y + r); }
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(W, Math.ceil(x1)); y1 = Math.min(H, Math.ceil(y1));
    if (x1 <= x0 || y1 <= y0) return null;
    lctx.clearRect(x0, y0, x1 - x0, y1 - y0);
    return [x0, y0, x1, y1];
  }
  function blit(ctx, b, alpha) {
    ctx.save(); if (alpha < 1) ctx.globalAlpha = alpha;
    ctx.drawImage(layer, b[0], b[1], b[2] - b[0], b[3] - b[1], b[0], b[1], b[2] - b[0], b[3] - b[1]);
    ctx.restore();
  }
  // texture scale follows the size of the mass, so fist flames and the fire wave both read
  const texScale = (ps, base) => { let r = 0; for (const q of ps) r += q.r; return clamp((r / ps.length) / base, 0.38, 1.3); };
  function drawFire(ctx, ps, t, seed) {
    const b = layerBox(ps, 6);
    if (!b) return;
    firePasses(lctx, ps, [FIRE_P[1]]);
    const k = texScale(ps, 24);
    // tongues climb through the body; the dark rim goes in behind, the hot core on top
    texFill(lctx, 'fire', b[0], b[1], b[2], b[3], k, (seed * 97) % 512, -t * 330 * k);
    lctx.save(); lctx.globalCompositeOperation = 'destination-over'; firePasses(lctx, ps, [FIRE_P[0]]); lctx.restore();
    firePasses(lctx, ps, [FIRE_P[2], FIRE_P[3]]);
    blit(ctx, b, 1);
  }
  TLA.drawFire = drawFire;
  const PUFF = {
    dust: { ink: '#8a6440', body: '#efdfbd', lite: '#fbf3e0' },
    smoke: { ink: '#4f4338', body: '#a49684', lite: '#c2b7a5' },
  };
  function drawPuffs(ctx, ps, alpha, kind, t, seed) {
    const b = layerBox(ps, 6);
    if (!b) return;
    const P = PUFF[kind];
    blobPasses(lctx, ps, [{ color: P.body, k: 1 }]);
    const k = texScale(ps, 42);
    texFill(lctx, kind, b[0], b[1], b[2], b[3], k * 0.9, (seed * 53) % 512 - t * 18, (seed * 29) % 512 - t * (kind === 'smoke' ? 40 : 10));
    lctx.save(); lctx.globalCompositeOperation = 'destination-over'; blobPasses(lctx, ps, [{ color: P.ink, k: 1, pad: 2.2 }]); lctx.restore();
    blit(ctx, b, alpha);
  }
  function drawSparks(ctx, ps, em) {
    const c = em.colors || ['#7a1c08', '#ffd85e'];
    ctx.save(); ctx.lineCap = 'round';
    for (let pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = c[pass];
      for (const q of ps) {
        const w = clamp(q.r, 1, 9) * (pass ? 0.45 : 1) * (0.4 + 0.6 * q.heat);
        if (w < 0.5) continue;
        ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(q.x0, q.y0); ctx.lineTo(q.x, q.y); ctx.stroke();
      }
    }
    ctx.restore();
  }
  function drawEmitter(ctx, cam, em, t) {
    const ps = particles(em, t, cam);
    if (!ps.length) return;
    if (em.kind === 'fire') drawFire(ctx, ps, t, em.seed);
    else if (em.kind === 'spark') drawSparks(ctx, ps, em);
    else if (em.kind === 'dust' || em.kind === 'smoke') drawPuffs(ctx, ps, em.alpha || 0.94, em.kind, t, em.seed);
    else if (em.kind === 'debris') {
      for (const q of ps) drawChip(ctx, chipShape(em.seed * 13 + q.seed), q.x, q.y, q.r, q.seed + (t - em.t0) * 6, '#d39a56', '#a96b37', INK, clamp(q.r * 0.17, 1, 4));
    }
  }
  function emitterDepth(em, t, cam) {
    const c = em.center ? em.center(t) : null;
    if (!c) return 50;
    return cam.dist(c[0], c[1], c[2]);
  }

  /* debris: ballistic chips that come to rest on the ground */
  function debrisBurst(o) {
    // o: {t0, u, y, z, n, speed, up, seed, size, spreadU, spreadZ, life}
    return {
      kind: 'debris', t0: o.t0, t1: o.t0 + 0.0001 + (o.n - 1) / 1000, rate: 1000, life: o.life || 2.2, seed: o.seed,
      center: () => [o.u, o.y, o.z],
      spawn(i, te, r) {
        const a = r() * Math.PI * 2;
        const sp = o.speed * (0.5 + r() * 0.7);
        const v = [Math.cos(a) * sp * (o.spreadU || 1), o.up * (0.6 + r() * 0.7), Math.sin(a) * sp * (o.spreadZ || 1)];
        const p0 = [o.u + Math.cos(a) * (o.r0 || 0.3), o.y + r() * (o.yr || 0.2), o.z + Math.sin(a) * (o.r0 || 0.3)];
        const s = o.size * (0.5 + r() * 0.8);
        const g = 9.8;
        // time to reach ground
        const disc = v[1] * v[1] + 2 * g * (p0[1] - s * 0.5);
        const ta = (v[1] + Math.sqrt(Math.max(0, disc))) / g;
        return {
          p: p0, v, a: [0, -g, 0], s, life: (o.life || 2.2) * (0.8 + r() * 0.4),
          post(px, py, pz, age) {
            if (age >= ta) return [p0[0] + v[0] * ta, s * 0.5, p0[2] + v[2] * ta];
            return [px, py, pz];
          },
          floor: s * 0.5,
        };
      },
    };
  }
  TLA.debrisBurst = debrisBurst;

  function dustBurst(o) {
    // o: {t0, dur, u, y, z, rate, life, size, spread, up, seed, ring?}
    return {
      kind: 'dust', t0: o.t0, t1: o.t0 + (o.dur || 0.25), rate: o.rate || 60, life: o.life || 1.8, seed: o.seed,
      center: () => [o.u, o.y || 0.3, o.z],
      spawn(i, te, r) {
        const a = r() * Math.PI * 2;
        const rr = (o.r0 || 0.4) * (0.6 + r() * 0.6);
        const sp = (o.spread || 1.5) * (0.4 + r() * 0.8);
        return {
          p: [o.u + Math.cos(a) * rr * (o.su || 1), (o.y || 0.15) + r() * 0.2, o.z + Math.sin(a) * rr],
          v: [Math.cos(a) * sp * (o.su || 1) - (o.wind || 0.3), (o.up || 0.6) * (0.4 + r()), Math.sin(a) * sp * 0.6],
          a: [0, o.grav !== undefined ? o.grav : -0.15, 0], k: 2.2, s: (o.size || 0.35) * (0.6 + r() * 0.7), life: (o.life || 1.8) * (0.7 + r() * 0.5),
        };
      },
    };
  }
  TLA.dustBurst = dustBurst;
  // smoke: dust that rises and drifts with the wind
  function smokeBurst(o) {
    return Object.assign(dustBurst(Object.assign({ grav: 0.5, wind: 0.5 }, o)), { kind: 'smoke' });
  }
  // sparks: short inked streaks flung from an impact, falling under gravity
  function sparkBurst(o) {
    const d = o.dir || [0, 1, 0], dl = Math.hypot(d[0], d[1], d[2]) || 1;
    return {
      kind: 'spark', t0: o.t0, t1: o.t0 + 0.0001 + (o.n - 1) / 1000, rate: 1000, life: o.life || 0.5, seed: o.seed, colors: o.colors,
      center: () => o.p,
      spawn(i, te, r) {
        const sp = (o.speed || 6) * (0.45 + r() * 0.75);
        const v = [d[0] / dl + (r() - 0.5) * 2 * o.spread, d[1] / dl + (r() - 0.5) * 2 * o.spread, d[2] / dl + (r() - 0.5) * 2 * o.spread];
        const vl = Math.hypot(v[0], v[1], v[2]) || 1;
        return { p: o.p.slice(), v: [v[0] / vl * sp, v[1] / vl * sp, v[2] / vl * sp], a: [0, -7, 0], k: 1.4, s: o.size || 0.03, life: (o.life || 0.5) * (0.6 + r() * 0.6) };
      },
    };
  }

  /* ---------- foreground rocks (screen space) ---------- */
  // a chunky sandstone boulder: jagged outline, lit top band, shadowed right flank, strata and cracks
  function drawFgRock(ctx, x, y, w, h, seed, t) {
    const r = rng(seed);
    const lw = Math.max(2.4, w * 0.017);
    const b = (i) => boil(t, seed * 40 + i, 0.8);
    const pts = [];
    const n = 11;
    const top = y - h;
    // outline: left flank up, ragged top, right flank down; bottom runs off-frame
    pts.push([x - w * 0.55, y + h * 0.6]);
    pts.push([x - w * (0.52 + r() * 0.05), y - h * (0.35 + r() * 0.15)]);
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      const xx = x - w * 0.45 + w * 0.9 * f;
      const dome = Math.sin(f * Math.PI) * h * 0.12;
      const step = (i % 4 === 2 ? 1 : 0) * h * 0.06;
      pts.push([xx + (r() - 0.5) * w * 0.03, top + h * 0.12 - dome + step + (r() - 0.5) * h * 0.07]);
    }
    pts.push([x + w * (0.52 + r() * 0.05), y - h * (0.4 + r() * 0.15)]);
    pts.push([x + w * 0.58, y + h * 0.6]);
    const P = pts.map((p, i) => [p[0] + b(i)[0], p[1] + b(i)[1]]);
    poly(ctx, P);
    ctx.fillStyle = C.rockMid; ctx.fill();
    ctx.save(); poly(ctx, P); ctx.clip();
    // lit top band follows the ragged top edge
    ctx.beginPath();
    ctx.moveTo(P[1][0], P[1][1]);
    for (let i = 2; i < n + 3; i++) ctx.lineTo(P[i][0], P[i][1]);
    ctx.lineTo(P[n + 3][0], P[n + 3][1]);
    for (let i = n + 2; i >= 2; i--) ctx.lineTo(P[i][0] + w * 0.02, P[i][1] + h * (0.16 + 0.06 * Math.sin(i * 1.7)));
    ctx.closePath();
    ctx.fillStyle = C.rockTop; ctx.fill();
    ctx.strokeStyle = 'rgba(80,46,20,0.8)'; ctx.lineWidth = lw * 0.6; ctx.stroke();
    // shadowed right flank
    const sx = x + w * (0.12 + r() * 0.12);
    ctx.beginPath();
    ctx.moveTo(sx, top + h * 0.2); ctx.quadraticCurveTo(sx - w * 0.06, y - h * 0.3, sx - w * 0.02, y + h);
    ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, top); ctx.closePath();
    ctx.fillStyle = C.rockDark; ctx.fill();
    hatch(ctx, sx - w * 0.1, top, x + w, y + h, Math.max(9, w * 0.04), -1.05, 'rgba(90,52,24,0.5)', lw * 0.42);
    // strata and cracks
    ctx.strokeStyle = 'rgba(80,46,20,0.7)'; ctx.lineWidth = lw * 0.55;
    ctx.beginPath();
    for (let k = 0; k < 3; k++) {
      const yy = top + h * (0.42 + k * 0.2) + (r() - 0.5) * 8;
      ctx.moveTo(x - w * 0.6, yy); ctx.quadraticCurveTo(x, yy + (r() - 0.5) * 18, x + w * 0.6, yy + (r() - 0.5) * 14);
    }
    for (let k = 0; k < 4; k++) {
      let cx = x - w * 0.4 + w * 0.8 * r(), cy = top + h * (0.25 + r() * 0.2);
      ctx.moveTo(cx, cy);
      for (let j = 0; j < 3; j++) { cx += (r() - 0.5) * w * 0.08; cy += h * (0.08 + r() * 0.08); ctx.lineTo(cx, cy); }
    }
    ctx.stroke();
    ctx.restore();
    poly(ctx, P);
    ctx.strokeStyle = INK; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke();
    // a couple of loose chips at the foot
    for (let k = 0; k < 3; k++) {
      const cx = x - w * 0.5 + r() * w * 0.3 - (k === 2 ? w * 0.2 : 0), cy = y - h * 0.05 + r() * h * 0.2;
      drawChip(ctx, chipShape(seed * 9 + k), cx, cy, w * (0.025 + r() * 0.03), r() * 6, C.rockLite, C.rockDark, INK, lw * 0.7);
    }
  }
  function drawFgRocks(ctx, set, dx, t, dy) {
    if (!set) return;
    for (const rk of set) drawFgRock(ctx, rk[0] + dx * (rk[5] || 1), rk[1] + (dy || 0), rk[2], rk[3], rk[4], t);
  }

  /* ---------- comic lines ---------- */
  function speedLines(ctx, t, amt, seed) {
    if (amt <= 0) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(40,24,12,0.8)';
    ctx.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      const side = i % 2 ? 1 : 0;
      const x = side ? W - 20 - hash2(i, seed) * 230 : 20 + hash2(i, seed) * 230;
      const len = 260 + hash2(i, seed + 1) * 420;
      const y = ((hash2(i, seed + 2) * H + t * 2600 * (0.8 + hash2(i, seed + 3) * 0.4)) % (H + len)) - len;
      const tilt = side ? -0.12 : 0.12;
      ctx.lineWidth = (2 + hash2(i, seed + 4) * 4) * amt;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + tilt * len, y + len); ctx.stroke();
    }
    ctx.restore();
  }
  function burstLines(ctx, x, y, r0, r1, n, seed, lw, color) {
    ctx.save();
    ctx.strokeStyle = color || INK; ctx.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + hash2(i, seed) * 0.4;
      const a0 = r0 * (0.9 + hash2(i, seed + 1) * 0.3), a1 = r1 * (0.7 + hash2(i, seed + 2) * 0.5);
      ctx.lineWidth = lw * (0.6 + hash2(i, seed + 3) * 0.8);
      ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * a0, y + Math.sin(a) * a0); ctx.lineTo(x + Math.cos(a) * a1, y + Math.sin(a) * a1); ctx.stroke();
    }
    ctx.restore();
  }

  Object.assign(TLA, {
    drawSky, drawMesas, drawGround, drawArenaLine, groundRing, makeCrack, drawCracks, drawScorches,
    drawPillar, pebblePos, drawPebble, drawEmitter, emitterDepth, drawFgRocks, speedLines, burstLines, smokeBurst, sparkBurst,
  });
})();

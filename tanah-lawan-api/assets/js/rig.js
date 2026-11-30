/* Tanah Lawan Api - stickman rig: keyed poses, two-bone IK, scarf, flame tongues. */
(function () {
  'use strict';
  const TLA = window.TLA;
  const { sample, lerp, clamp, smooth, DEG, snoise, vnoise, hash2, boil } = TLA;

  // shortest-path angle blend, so dense keys can spin a full flip
  const lerpAng = (a, b, s) => { let d = ((((b - a) % 360) + 540) % 360) - 180; return a + d * s; };
  const DEFAULT = { hip: [0, 0.9], lean: 0, hd: 0, aN: [0.2, -0.3, 0], aF: [0.1, -0.35, 0], faN: 0, faF: 0, hsN: 0, hsF: 0, bN: 1, bF: 1, dir: 1, sq: 0 };

  function makeChar(def) {
    // def.keys: [[t, partialPose, ease]]
    const K = [];
    let prev = Object.assign({}, DEFAULT, { dir: def.dir0 || 1 });
    for (const k of def.keys) {
      const v = Object.assign({}, prev, k[1]);
      K.push({ t: k[0], v, e: k[2] || 'io2' });
      prev = v;
    }
    K.sort((a, b) => a.t - b.t);
    return Object.assign({ K, jumps: [], z: 0 }, def);
  }
  TLA.makeChar = makeChar;

  function jumpY(ch, t) {
    let jy = 0;
    for (const j of ch.jumps) if (t > j.t0 && t < j.t1) { const q = (t - j.t0) / (j.t1 - j.t0); jy += 4 * j.h * q * (1 - q); }
    return jy;
  }

  function ik(a, tg, l1, l2, bend) {
    let dx = tg[0] - a[0], dy = tg[1] - a[1];
    let d = Math.hypot(dx, dy);
    const maxd = (l1 + l2) * 0.998;
    if (d > maxd) { dx *= maxd / d; dy *= maxd / d; d = maxd; }
    if (d < 1e-4) d = 1e-4;
    const cosA = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
    const A = Math.acos(clamp(cosA, -1, 1));
    const base = Math.atan2(dy, dx);
    const ang = base + bend * A;
    return [[a[0] + l1 * Math.cos(ang), a[1] + l1 * Math.sin(ang)], [a[0] + dx, a[1] + dy]];
  }

  // pose in fight-plane coordinates (u, y)
  function evalPose(ch, t) {
    const { a, b, s } = sample(ch.K, t);
    const A = a.v, B = b.v;
    const D = ch.dims;
    const dir = A.dir;
    const lift = ch.lift ? ch.lift(t) : 0;
    const jy = jumpY(ch, t);
    const P = { dir, t };
    P.hip = [lerp(A.hip[0], B.hip[0], s), lerp(A.hip[1], B.hip[1], s) + jy + lift];
    P.lean = lerpAng(A.lean, B.lean, s);
    P.hd = lerp(A.hd, B.hd, s);
    P.faN = lerp(A.faN, B.faN, s); P.faF = lerp(A.faF, B.faF, s);
    P.hsN = s < 1 && b !== a && b.t - t < 0.06 ? B.hsN : A.hsN;
    P.hsF = s < 1 && b !== a && b.t - t < 0.06 ? B.hsF : A.hsF;
    P.bN = lerp(A.bN, B.bN, s); P.bF = lerp(A.bF, B.bF, s);
    if (ch.mod) ch.mod(t, P);
    const la = P.lean * DEG;
    const spine = [dir * Math.sin(la), Math.cos(la)];
    P.spine = spine;
    P.chest = [P.hip[0] + spine[0] * D.torso, P.hip[1] + spine[1] * D.torso];
    P.shoulder = [P.hip[0] + spine[0] * (D.torso - 0.08), P.hip[1] + spine[1] * (D.torso - 0.08)];
    const na = (P.lean - P.hd) * DEG;
    P.head = [P.chest[0] + dir * Math.sin(na) * D.neck, P.chest[1] + Math.cos(na) * D.neck];
    P.neck = [P.chest[0] + spine[0] * 0.03, P.chest[1] + spine[1] * 0.03];
    const target = (spec, origin, foot) => {
      if (spec[2] === 1) return [spec[0], spec[1] + jy + lift + (foot ? D.footLift : 0)];
      return [origin[0] + dir * spec[0], origin[1] + spec[1]];
    };
    const mix = (key, origin, foot) => {
      const ta = target(A[key], origin, foot), tb = target(B[key], origin, foot);
      return [lerp(ta[0], tb[0], s), lerp(ta[1], tb[1], s)];
    };
    const legs = ['lN', 'lF'], arms = ['aN', 'aF'];
    for (const k of legs) {
      let tg = mix(k, P.hip, true);
      if (ch.footMod) tg = ch.footMod(t, k, tg, P);
      const r = ik(P.hip, tg, D.thigh, D.shin, dir);
      P[k] = { knee: r[0], ankle: r[1] };
      const fa = (k === 'lN' ? P.faN : P.faF) * DEG;
      P[k].toe = [r[1][0] + dir * Math.cos(fa) * D.foot, r[1][1] + Math.sin(fa) * D.foot];
    }
    for (const k of arms) {
      let tg = mix(k, P.shoulder, false);
      if (ch.handMod) tg = ch.handMod(t, k, tg, P);
      const bend = -dir * (k === 'aN' ? P.bN : P.bF);
      const r = ik(P.shoulder, tg, D.upper, D.fore, bend >= 0 ? 1 : -1);
      P[k] = { elbow: r[0], hand: r[1] };
    }
    return P;
  }
  TLA.evalPose = evalPose;

  /* ---------- drawing ---------- */
  function mapper(ch, P, cam) {
    const rx = cam.right[0], rz = cam.right[2];
    const hu = P.hip[0];
    // characters face the camera's right axis like cut-outs, so profiles always read
    return (q) => cam.proj(hu + (q[0] - hu) * rx, q[1], ch.z + (q[0] - hu) * rz);
  }

  function strokeChain(ctx, pts, w, color, outline, ow) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    if (outline) { ctx.strokeStyle = outline; ctx.lineWidth = w + 2 * ow; ctx.stroke(); }
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
  }

  function flameTongues(ctx, x, y, mpx, inten, t, seed, upAng, n, sizeM) {
    if (inten <= 0.02) return;
    const L = sizeM * mpx * inten;
    const Wd = sizeM * 0.42 * mpx * Math.min(1, 0.4 + inten * 0.6);
    if (L < 2) return;
    const shapes = [];
    for (let k = 0; k < n; k++) {
      const c = k - (n - 1) / 2;
      const ang = upAng + c * 0.42 + 0.32 * snoise(t * 6.5 + k * 1.7, seed + k);
      const len = L * (0.62 + 0.5 * vnoise(t * 9 + k * 2.3, seed + 3 * k)) * (1 - Math.abs(c) * 0.18);
      const wd = Wd * (0.75 + 0.35 * vnoise(t * 7 + k, seed + 9 * k));
      const bx = x - Math.sin(ang) * c * Wd * 0.25, by = y + Math.cos(ang) * c * Wd * 0.25;
      const curl = snoise(t * 8 + k * 3.3, seed + 17 * k) * wd * 1.1;
      shapes.push({ bx, by, ang, len, wd, curl });
    }
    const draw = (sc, ws) => {
      ctx.beginPath();
      for (const s of shapes) {
        const ca = Math.cos(s.ang), sa = Math.sin(s.ang);
        const px = -sa, py = ca; // perpendicular
        const len = s.len * sc, wd = s.wd * ws;
        const tx = s.bx + ca * len + px * s.curl * sc, ty = s.by + sa * len + py * s.curl * sc;
        const mx = s.bx + ca * len * 0.45, my = s.by + sa * len * 0.45;
        ctx.moveTo(s.bx - px * wd * 0.5, s.by - py * wd * 0.5);
        ctx.quadraticCurveTo(mx - px * wd * 0.95, my - py * wd * 0.95, tx, ty);
        ctx.quadraticCurveTo(mx + px * wd * 0.75 + px * s.curl * 0.3, my + py * wd * 0.75 + py * s.curl * 0.3, s.bx + px * wd * 0.5, s.by + py * wd * 0.5);
        ctx.arc(s.bx, s.by, wd * 0.5, Math.atan2(py, px), Math.atan2(-py, -px));
        ctx.closePath();
      }
    };
    ctx.lineJoin = 'round';
    draw(1, 1);
    ctx.strokeStyle = '#9c2a0c'; ctx.lineWidth = Math.max(1.5, Wd * 0.18); ctx.stroke();
    ctx.fillStyle = '#f36a1d'; ctx.fill();
    draw(0.68, 0.62); ctx.fillStyle = '#ff9a2e'; ctx.fill();
    draw(0.4, 0.36); ctx.fillStyle = '#ffd85e'; ctx.fill();
  }
  TLA.flameTongues = flameTongues;

  function scarfPoints(ch, P, t, tail) {
    const w = ch.wind ? ch.wind(t) : 0.7;
    const h0 = hipAt(ch, t - 0.06), h1 = P.hip;
    const vx = (h1[0] - h0[0]) / 0.06, vy = (h1[1] - h0[1]) / 0.06;
    const dir = P.dir;
    const g = 0.12 + 0.95 * Math.pow(1 - w, 1.5);
    let bx = -w * 1.0 - vx * 0.22, by = 0.08 * w - g - vy * 0.18;
    const base = Math.atan2(by, bx);
    const n = tail.n, seg = tail.seg;
    let start = [P.neck[0] - dir * 0.05, P.neck[1] - 0.02];
    // the scarf slips off and falls to the sand
    const dropT = ch.scarf.drop ? clamp((t - ch.scarf.drop[0]) / ch.scarf.drop[1], 0, 1) : 0;
    let lay = 0;
    if (dropT > 0) {
      const e = dropT * dropT;
      const gx = P.hip[0] - dir * (0.32 + 0.25 * dropT), gy = 0.02;
      start = [lerp(start[0], gx, Math.min(1, dropT * 1.3)), lerp(start[1], gy, e) + Math.sin(dropT * Math.PI) * 0.12];
      lay = smooth(0.45, 1, dropT);
    }
    const pts = [start];
    let x = start[0], y = start[1];
    for (let i = 0; i < n; i++) {
      const q = i / n;
      const wave = (0.18 + 0.5 * q) * (0.25 + w) * Math.sin(t * 9.5 * (0.6 + 0.4 * w) - i * 0.7 + tail.ph) + 0.1 * snoise(t * 3 + i * 0.4, tail.seed) * w;
      let a = base + tail.off + wave * (0.6 + q);
      if (lay > 0) { const flat = (dir > 0 ? Math.PI : 0) + tail.off * 2.2 + 0.25 * Math.sin(i * 1.3 + tail.ph); a = lerp(a, flat, lay); }
      x += Math.cos(a) * seg; y += Math.sin(a) * seg;
      if (y < 0.02) y = 0.02;
      pts.push([x, y]);
    }
    return pts;
  }
  function hipAt(ch, t) {
    const { a, b, s } = sample(ch.K, t);
    return [lerp(a.v.hip[0], b.v.hip[0], s), lerp(a.v.hip[1], b.v.hip[1], s) + jumpY(ch, t) + (ch.lift ? ch.lift(t) : 0)];
  }
  TLA.hipAt = hipAt;

  function drawRibbon(ctx, sp, w0, w1, fill, shade, ink, lw) {
    const n = sp.length;
    const L = [], Rr = [];
    for (let i = 0; i < n; i++) {
      const a = sp[Math.max(0, i - 1)], b = sp[Math.min(n - 1, i + 1)];
      let dx = b[0] - a[0], dy = b[1] - a[1];
      const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
      const w = lerp(w0, w1, i / (n - 1)) / 2;
      L.push([sp[i][0] - dy * w, sp[i][1] + dx * w]);
      Rr.push([sp[i][0] + dy * w, sp[i][1] - dx * w]);
    }
    // forked tip
    const tip = sp[n - 1];
    const back = sp[n - 2];
    const notch = [lerp(tip[0], back[0], 0.6), lerp(tip[1], back[1], 0.6)];
    ctx.beginPath();
    ctx.moveTo(L[0][0], L[0][1]);
    for (let i = 1; i < n; i++) ctx.lineTo(L[i][0], L[i][1]);
    ctx.lineTo(notch[0], notch[1]);
    for (let i = n - 1; i >= 0; i--) ctx.lineTo(Rr[i][0], Rr[i][1]);
    ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.beginPath();
    ctx.moveTo(sp[0][0], sp[0][1]);
    for (let i = 1; i < n; i++) ctx.lineTo(sp[i][0], sp[i][1]);
    for (let i = n - 1; i >= 0; i--) ctx.lineTo(Rr[i][0], Rr[i][1]);
    ctx.closePath();
    ctx.fillStyle = shade; ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(L[0][0], L[0][1]);
    for (let i = 1; i < n; i++) ctx.lineTo(L[i][0], L[i][1]);
    ctx.lineTo(notch[0], notch[1]);
    for (let i = n - 1; i >= 0; i--) ctx.lineTo(Rr[i][0], Rr[i][1]);
    ctx.closePath();
    ctx.strokeStyle = ink; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke();
  }

  function drawChar(ctx, cam, ch, t) {
    const P = evalPose(ch, t);
    const m = mapper(ch, P, cam);
    const D = ch.dims, col = ch.colors;
    const hp = m(P.hip);
    if (!hp) return null;
    const mpx = cam.f / hp[2]; // px per metre at the body
    const S = (q) => { const p = m(q); return p ? [p[0], p[1]] : null; };
    const pts = (arr) => { const out = arr.map(S); return out.some((p) => !p) ? null : out; };
    const ow = ch.outline ? Math.max(1.2, D.outline * mpx) : 0;
    const limbW = D.limb * mpx, torsoW = D.torso_w * mpx;
    const P0 = ch.flames ? evalPose(ch, t - 0.035) : null;

    const handFlame = (k) => {
      if (!ch.flames) return;
      const inten = ch.flames.hands(t, k);
      if (inten <= 0.02) return;
      const hpx = S(P[k].hand), hp0 = m(P0[k].hand);
      if (!hpx || !hp0) return;
      const vx = hpx[0] - hp0[0], vy = hpx[1] - hp0[1];
      const up = Math.atan2(-1 - vy * 0.02, -vx * 0.02 + 0.0001);
      flameTongues(ctx, hpx[0], hpx[1], mpx, inten, t, k === 'aN' ? 11 : 23, up, 5, 0.3);
    };
    const footFlame = (k) => {
      if (!ch.flames) return;
      const inten = ch.flames.feet(t, k);
      if (inten <= 0.02) return;
      const a = P[k].ankle, to = P[k].toe;
      const c = S([lerp(a[0], to[0], 0.45), lerp(a[1], to[1], 0.45) + 0.02]);
      const a0 = P0[k].ankle;
      const c0 = m([a0[0], a0[1]]);
      if (!c || !c0) return;
      const ca = S(a);
      const vx = ca[0] - c0[0], vy = ca[1] - c0[1];
      const up = Math.atan2(-1 - vy * 0.02, -vx * 0.02 + 0.0001);
      flameTongues(ctx, c[0], c[1], mpx, inten, t, k === 'lN' ? 37 : 41, up, 4, 0.2);
    };

    const leg = (k, color) => {
      const q = pts([P.hip, P[k].knee, P[k].ankle, P[k].toe]);
      if (!q) return;
      strokeChain(ctx, q, limbW, color, ch.outline, ow);
      footFlame(k);
    };
    const arm = (k, color) => {
      const q = pts([P.shoulder, P[k].elbow, P[k].hand]);
      if (!q) return;
      handFlame(k);
      strokeChain(ctx, q, limbW, color, ch.outline, ow);
      const hs = k === 'aN' ? P.hsN : P.hsF;
      const h = q[2];
      const fr = D.fist * mpx;
      ctx.beginPath();
      if (hs === 2) {
        const ang = Math.atan2(q[2][1] - q[1][1], q[2][0] - q[1][0]);
        ctx.ellipse(h[0] + Math.cos(ang) * fr * 0.4, h[1] + Math.sin(ang) * fr * 0.4, fr * 1.35, fr * 0.7, ang, 0, Math.PI * 2);
      } else ctx.arc(h[0], h[1], fr, 0, Math.PI * 2);
      if (ch.outline) { ctx.strokeStyle = ch.outline; ctx.lineWidth = ow * 2; ctx.stroke(); }
      ctx.fillStyle = color; ctx.fill();
      if (hs === 1) {
        const ang = Math.atan2(q[2][1] - q[1][1], q[2][0] - q[1][0]);
        const f = [h[0] + Math.cos(ang) * fr * 2.1, h[1] + Math.sin(ang) * fr * 2.1];
        strokeChain(ctx, [h, f], fr * 0.75, color, ch.outline, ow);
      }
    };

    // scarf tails behind the body
    if (ch.scarf) {
      for (const tail of ch.scarf.tails) {
        const sp = scarfPoints(ch, P, t, tail).map(S);
        if (sp.some((p) => !p)) continue;
        drawRibbon(ctx, sp, tail.w0 * mpx, tail.w1 * mpx, ch.scarf.fill, ch.scarf.shade, ch.scarf.ink, Math.max(1.2, 0.012 * mpx));
      }
    }
    leg('lF', col.far);
    arm('aF', col.far);
    // torso
    const tq = pts([P.hip, P.neck]);
    if (tq) strokeChain(ctx, tq, torsoW, col.body, ch.outline, ow);
    // head
    const hd = S(P.head);
    if (hd) {
      ctx.beginPath();
      ctx.arc(hd[0], hd[1], D.headR * mpx, 0, Math.PI * 2);
      if (ch.outline) { ctx.strokeStyle = ch.outline; ctx.lineWidth = ow * 2; ctx.stroke(); }
      ctx.fillStyle = col.body; ctx.fill();
      if (col.headLite) {
        ctx.save(); ctx.clip();
        ctx.fillStyle = col.headLite;
        ctx.beginPath(); ctx.arc(hd[0] - D.headR * mpx * 0.35, hd[1] - D.headR * mpx * 0.4, D.headR * mpx * 0.55, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
    if (ch.scarf && !(ch.scarf.drop && t > ch.scarf.drop[0] + 0.15)) {
      const a = S([P.neck[0] - P.spine[0] * 0.05, P.neck[1] - P.spine[1] * 0.05]);
      const b = S([P.neck[0] + P.spine[0] * 0.05 + P.dir * 0.02, P.neck[1] + P.spine[1] * 0.05]);
      if (a && b) {
        strokeChain(ctx, [a, b], 0.15 * mpx, ch.scarf.fill, ch.scarf.ink, Math.max(1.2, 0.012 * mpx));
        ctx.beginPath(); ctx.moveTo(a[0] - 0.05 * mpx * P.dir, a[1]); ctx.lineTo(b[0] + 0.05 * mpx * P.dir, b[1] - 0.02 * mpx);
        ctx.strokeStyle = ch.scarf.shade; ctx.lineWidth = 0.04 * mpx; ctx.stroke();
      }
    }
    leg('lN', col.body);
    arm('aN', col.body);
    return P;
  }
  TLA.drawChar = drawChar;
})();

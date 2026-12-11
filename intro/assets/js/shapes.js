/* FLAGSHIP V4: 입자 형상 생성기 (classic script)
   각 형상 = pos(x,y,z, 그룹+흔들림) + col(r,g,b, 위상). 위상은 펄스 이동과 등장 순서에 함께 쓰임.
   도시·점군·토큰·책 배치는 장식용 도식. 연구 지도와 타임라인만 사이트 공개 데이터 사용. */
(function () {
  'use strict';
  var TAU = Math.PI * 2;
  function rng(seed) { var s = seed >>> 0; return function () { s = (s + 0x6D2B79F5) | 0; var t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  var C = {
    indigo: [.36, .44, 1], ink: [.6, .67, 1], blue: [.5, .66, 1], violet: [.74, .58, 1], teal: [.32, .9, .72],
    gold: [1, .72, .3], red: [1, .36, .28], white: [1, 1, 1], dim: [.14, .18, .42], warm: [1, .82, .58], amber: [1, .6, .18]
  };
  function mixc(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function Wr(N) {
    var pos = new Float32Array(N * 4), col = new Float32Array(N * 4), i = 0;
    return {
      pos: pos, col: col, N: N, left: function () { return N - i; }, at: function () { return i; },
      put: function (x, y, z, c, g, ph, amb, grp) {
        if (i >= N) return; var o = i * 4;
        pos[o] = x; pos[o + 1] = y; pos[o + 2] = z; pos[o + 3] = (grp || 0) + Math.min(.98, amb == null ? .12 : amb);
        col[o] = c[0] * g; col[o + 1] = c[1] * g; col[o + 2] = c[2] * g; col[o + 3] = ph || 0; i++;
      }
    };
  }
  function seg(w, frac, fn) { var n = frac >= 1 ? w.left() : Math.min(w.left(), Math.floor(w.N * frac)); for (var k = 0; k < n; k++) fn(k, n); }
  function bez(a, b, c, t) { var u = 1 - t; return [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1], u * u * a[2] + 2 * u * t * b[2] + t * t * c[2]]; }
  function sph(r, R) { var u = r() * 2 - 1, a = r() * TAU, s = Math.sqrt(1 - u * u); return [s * Math.cos(a) * R, u * R, s * Math.sin(a) * R]; }
  function dust(w, r, R, c, g) { seg(w, 1, function () { var p = sph(r, R * (.55 + .45 * r())); w.put(p[0], p[1] * .6, p[2], c, g * (.3 + r() * .7), 0, .6); }); }

  /* ---------- 도시 배치 (엔진의 건물 메시와 공유) ---------- */
  var GY = -1.7, GS = 12 / 22;
  var CITY = (function () {
    var r = rng(7), B = [], G = 22;
    for (var ix = 0; ix < G; ix++) for (var iz = 0; iz < G; iz++) {
      var x = (ix + .5 - G / 2) * GS, z = (iz + .5 - G / 2) * GS, d = Math.hypot(x, z);
      var a = r(), b = r(), c = r(), e = r(), f = r(), g = r(), h2 = r();
      if (d > 6.1 || a < .12) continue;
      if (Math.abs(z - (Math.sin(x * .6) * 1.2 + 1.9)) < .34) continue;
      var h = .14 + b * c * 1.9 * Math.exp(-d * d / 13) + (e < .07 ? 1.1 * Math.exp(-d * d / 22) : 0);
      B.push({ x: x + (f - .5) * GS * .1, z: z + (g - .5) * GS * .1, w: GS * (.5 + h2 * .26), d: GS * (.5 + a * .26), h: h });
    }
    var cum = [], s = 0; B.forEach(function (b) { s += b.h + .25; cum.push(s); });
    B.cum = cum; B.sum = s; return B;
  })();
  function pickB(v) { var t = v * CITY.sum, lo = 0, hi = CITY.cum.length - 1; while (lo < hi) { var m = (lo + hi) >> 1; if (CITY.cum[m] < t) lo = m + 1; else hi = m; } return CITY[lo]; }
  function cityBase(w, frac) {
    var r = rng(11);
    seg(w, frac * .62, function () {            // 창 불빛
      var b = pickB(r()), side = Math.floor(r() * 4), t = r() - .5, fl = (Math.floor(r() * b.h / .075) + .5) * .075, x, z;
      if (side < 2) { x = b.x + t * b.w; z = b.z + (side ? .5 : -.5) * b.d; } else { z = b.z + t * b.d; x = b.x + (side == 2 ? .5 : -.5) * b.w; }
      var cw = r() < .7 ? mixc(C.warm, C.gold, r()) : C.blue;
      w.put(x, GY + Math.min(fl, b.h), z, cw, .35 + r() * .65, 0, .02);
    });
    seg(w, frac * .14, function () {            // 옥상 윤곽
      var b = pickB(r()), t = r() - .5, side = Math.floor(r() * 4), x, z;
      if (side < 2) { x = b.x + t * b.w; z = b.z + (side ? .5 : -.5) * b.d; } else { z = b.z + t * b.d; x = b.x + (side == 2 ? .5 : -.5) * b.w; }
      w.put(x, GY + b.h, z, C.indigo, .55, 0, .02);
    });
    seg(w, frac * .24, function () {            // 도로 교통
      var horiz = r() < .5, line = (Math.floor(r() * 23) - 11) * GS, t = (r() * 2 - 1) * 6.4;
      var x = horiz ? t : line, z = horiz ? line : t; if (Math.hypot(x, z) > 6.5) { x *= .7; z *= .7; }
      w.put(x + (r() - .5) * .03, GY + .012, z + (r() - .5) * .03, r() < .5 ? C.gold : C.ink, .4, .02 + ((t + 6.4) / 12.8) * .26 + (line + 6) * .0007, .02);
    });
  }
  function line(w, n, a, b, c, g, ph0, ph1, amb, jit, r) {
    for (var k = 0; k < n; k++) { var t = r(); w.put(a[0] + (b[0] - a[0]) * t + (r() - .5) * jit, a[1] + (b[1] - a[1]) * t + (r() - .5) * jit, a[2] + (b[2] - a[2]) * t + (r() - .5) * jit, c, g, ph0 + (ph1 - ph0) * t, amb); }
  }
  function arc(w, n, a, m, b, c, g, ph0, ph1, amb, jit, r) {
    for (var k = 0; k < n; k++) { var t = r(), p = bez(a, m, b, t); w.put(p[0] + (r() - .5) * jit, p[1] + (r() - .5) * jit, p[2] + (r() - .5) * jit, c, g, ph0 + (ph1 - ph0) * t, amb); }
  }
  function ball(w, n, p, R, c, g, ph, amb, r) { for (var k = 0; k < n; k++) { var s = sph(r, R * Math.pow(r(), .4)); w.put(p[0] + s[0], p[1] + s[1], p[2] + s[2], c, g, ph, amb); } }

  var S = {};

  /* 인트로: 나선 은하 */
  S.galaxy = function (N) {
    var w = Wr(N), r = rng(1);
    seg(w, 1, function () {
      var arm = Math.floor(r() * 3), t = Math.pow(r(), .7), R = .2 + t * 6.5, a = arm * TAU / 3 + R * .9 + (r() - .5) * (.9 - t * .5);
      var c = mixc(C.warm, C.indigo, Math.min(1, t * 1.3));
      w.put(Math.cos(a) * R, (r() - .5) * .5 * (1.2 - t), Math.sin(a) * R, c, .4 + (1 - t) * .9, 0, .5);
    });
    return w;
  };

  /* 0 히어로: 프로필 사진을 입자 부조로 */
  S.hero = function (N) {
    var w = Wr(N), r = rng(2), P = window.FL_PORTRAIT, pw = P.w, ph = P.h, bin = atob(P.b64), px = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) px[i] = bin.charCodeAt(i);
    var Wd = 5.0, Hd = Wd * ph / pw;
    seg(w, .7, function () {
      for (var tries = 0; tries < 40; tries++) {
        var u = r(), v = r(), xi = Math.min(pw - 1, Math.floor(u * pw)), yi = Math.min(ph - 1, Math.floor(v * ph)), o = (yi * pw + xi) * 4;
        var R = px[o] / 255, G = px[o + 1] / 255, B = px[o + 2] / 255, wg = px[o + 3] / 255;
        if (tries == 39) { var dp = sph(r, 9 * (.55 + .45 * r())); w.put(dp[0], dp[1] * .6, dp[2], C.dim, .5, 0, .6); break; }
        if (wg > .03 && r() < Math.pow(wg, 1.25) * .7 + .05) {
          var c = [R + .04, G + .06, B + .16], m = Math.max(c[0], c[1], c[2], .001); c = [c[0] / m, c[1] / m, c[2] / m];
          w.put((u - .5) * Wd, (.5 - v) * Hd + .1, wg * .9 - .35 + (r() - .5) * .04, c, .3 + wg * .3, 0, .02); break;
        }
      }
    });
    seg(w, .12, function (k, n) {                // 홀로그램 궤도 링 3개
      var ring = k % 3, a = r() * TAU, R = 3.3 + ring * .55 + (r() - .5) * .04, tl = [.5, -.4, .15][ring];
      var x = Math.cos(a) * R, z = Math.sin(a) * R, y = x * tl;
      w.put(x, y * .8, z, [C.indigo, C.teal, C.violet][ring], .6, .05 + a / TAU * .25, .04);
    });
    dust(w, r, 9, C.dim, .9);
    return w;
  };

  /* 1 AddressKG: 도시 위로 자라는 2층 그래프 (HSM, ESC) */
  S.kg = function (N) {
    var w = Wr(N), r = rng(3); cityBase(w, .5);
    var bs = CITY.slice().sort(function (a, b) { return b.h - a.h; }), H = [], E = [], i, j;
    for (i = 0; i < bs.length && H.length < 44; i++) { var b = bs[i], ok = true; for (j = 0; j < H.length; j++) if (Math.hypot(H[j].b.x - b.x, H[j].b.z - b.z) < 1.25) ok = false; if (ok) H.push({ b: b, p: [b.x, GY + 2.5 + r() * .5 + b.h * .2, b.z] }); }
    for (i = 0; i < 14; i++) { var a = i / 14 * TAU + r() * .3, R = 1.6 + r() * 3.6; E.push({ p: [Math.cos(a) * R, GY + 4.2 + r() * .7, Math.sin(a) * R] }); }
    function ord(p) { return .37 + Math.min(1, Math.hypot(p[0], p[2]) / 6) * .5; }
    var links = [];
    H.forEach(function (h) { links.push({ a: [h.b.x, GY + h.b.h, h.b.z], b: h.p, c: C.gold, g: .5, o: ord(h.p) - .02, n: 1 }); });
    H.forEach(function (h, i) { var near = H.map(function (q, k) { return [Math.hypot(q.p[0] - h.p[0], q.p[2] - h.p[2]), k]; }).sort(function (a, b) { return a[0] - b[0]; }); for (var k = 1; k <= 2; k++) links.push({ a: h.p, b: H[near[k][1]].p, c: C.indigo, g: .95, o: ord(h.p), n: 1.5 }); });
    E.forEach(function (e) { var near = H.map(function (q, k) { return [Math.hypot(q.p[0] - e.p[0], q.p[2] - e.p[2]), k]; }).sort(function (a, b) { return a[0] - b[0]; }); for (var k = 0; k < 3; k++) links.push({ a: e.p, b: H[near[k][1]].p, c: C.teal, g: .8, o: ord(e.p) + .06, n: 1.5 }); });
    var per = Math.floor(N * .34 / links.reduce(function (s, l) { return s + l.n; }, 0));
    links.forEach(function (l) { line(w, Math.floor(per * l.n), l.a, l.b, l.c, l.g, l.o, l.o + .035, .03, .012, r); });
    var nb = Math.floor(N * .1 / (H.length + E.length * 2));
    H.forEach(function (h) { ball(w, nb, h.p, .09, C.ink, 1.5, ord(h.p), .03, r); });
    E.forEach(function (e) { ball(w, nb * 2, e.p, .14, C.teal, 1.5, ord(e.p) + .05, .03, r); });
    dust(w, r, 9, C.dim, .7);
    return w;
  };

  /* 2 도시안전 AI: 4개 모달리티 빔이 한 코어로, 위험 지점 파문 */
  var SITES = [[-2.6, GY + .02, 1.1], [2.3, GY + .02, -2.2], [1.2, GY + .02, 3.0]];
  var CORE = [0, GY + 3.0, 0];
  var MODS = [0, 1, 2, 3].map(function (k) { var a = k * TAU / 4 + .6; return [Math.cos(a) * 4.6, GY + 4.3, Math.sin(a) * 4.6]; });
  S.safe = function (N) {
    var w = Wr(N), r = rng(4); cityBase(w, .5);
    var mc = [C.blue, C.violet, C.teal, C.gold], n = Math.floor(N * .055);
    MODS.forEach(function (m, k) { for (var s = 0; s < 3; s++) arc(w, Math.floor(n / 1.5), m, [m[0] * .45 + (r() - .5), CORE[1] + 1.4 + s * .2, m[2] * .45 + (r() - .5)], CORE, mc[k], .85, .37 + k * .05, .52 + k * .05, .04, .05, r); ball(w, Math.floor(n / 4), m, .22, mc[k], 1.3, .37, .05, r); });
    ball(w, Math.floor(N * .04), CORE, .5, C.white, .7, .5, .06, r);
    for (var k = 0; k < Math.floor(N * .02); k++) { var a = r() * TAU; w.put(CORE[0] + Math.cos(a) * .85, CORE[1] + (r() - .5) * .03, CORE[2] + Math.sin(a) * .85, C.ink, 1, .5 + a / TAU * .05, .02); }
    SITES.forEach(function (s, k) {
      arc(w, Math.floor(N * .025), CORE, [s[0] * .5, CORE[1] - .2, s[2] * .5], s, C.red, 1, .62 + k * .06, .74 + k * .06, .03, .03, r);
      for (var q = 0; q < Math.floor(N * .04); q++) { var a = r() * TAU, R = Math.sqrt(r()) * 1.7, ring = Math.round(R / .28) * .28 + (r() - .5) * .02; w.put(s[0] + Math.cos(a) * ring, GY + .03, s[2] + Math.sin(a) * ring, mixc(C.red, C.amber, R / 1.7), 1.1, .74 + k * .06 + ring * .04, .02); }
      line(w, Math.floor(N * .008), s, [s[0], GY + 1.6, s[2]], C.red, 1.2, .76 + k * .06, .8 + k * .06, .02, .02, r);
    });
    dust(w, r, 9, C.dim, .7);
    return w;
  };

  /* 3 GeoLLM: 질의 토큰이 지도 위 지점으로 접지 */
  var TOK = [2.7, .9, -.9, -2.7].map(function (x) { return [x, GY + 4.5, -.4]; });
  var PIN = [1.6, GY, 1.2];
  S.geo = function (N) {
    var w = Wr(N), r = rng(5); cityBase(w, .5);
    var anchors = []; for (var i = 0; i < 12; i++) { var b = CITY[Math.floor(r() * CITY.length)]; anchors.push([b.x, GY + b.h, b.z]); }
    TOK.forEach(function (t, k) {
      for (var q = 0; q < Math.floor(N * .018); q++) { var e = r() * 4, s = e % 1, hw = .72, hh = .26, x, y; if (e < 1) { x = -hw + 2 * hw * s; y = hh; } else if (e < 2) { x = hw; y = hh - 2 * hh * s; } else if (e < 3) { x = hw - 2 * hw * s; y = -hh; } else { x = -hw; y = -hh + 2 * hh * s; } w.put(t[0] + x, t[1] + y, t[2], C.violet, 1, .37 + k * .04 + e * .006, .02); }
      for (var j = 0; j < 3; j++) { var a = anchors[(k * 3 + j) % 12]; arc(w, Math.floor(N * .017), [t[0], t[1] - .28, t[2]], [(t[0] + a[0]) / 2, GY + 3.2, (t[2] + a[2]) / 2 + 1], a, j == 0 ? C.ink : C.violet, .75, .42 + k * .04, .6 + k * .04, .03, .025, r); }
    });
    for (var i = 0; i < 9; i++) { var a = anchors[i], b = anchors[(i + 5) % 12], mid = [(a[0] + b[0]) / 2, GY + 1.6 + r() * 1.2, (a[2] + b[2]) / 2]; arc(w, Math.floor(N * .012), a, mid, b, C.teal, .7, .6 + i * .02, .7 + i * .02, .03, .02, r); }
    line(w, Math.floor(N * .02), PIN, [PIN[0], GY + 2.6, PIN[2]], C.gold, 1.5, .8, .86, .02, .03, r);
    ball(w, Math.floor(N * .015), [PIN[0], GY + 2.7, PIN[2]], .2, C.gold, 1.5, .86, .03, r);
    for (var q = 0; q < Math.floor(N * .03); q++) { var an = r() * TAU, R = [.35, .7, 1.05][q % 3]; w.put(PIN[0] + Math.cos(an) * R, GY + .03, PIN[2] + Math.sin(an) * R, C.gold, 1, .86 + R * .05, .02); }
    var route = [[-3.27, GY + .02, -2.18], [-3.27, GY + .02, 1.09], [1.64, GY + .02, 1.09]];
    line(w, Math.floor(N * .015), route[0], route[1], C.gold, 1.2, .88, .92, .01, .02, r); line(w, Math.floor(N * .02), route[1], route[2], C.gold, 1.2, .92, .97, .01, .02, r);
    dust(w, r, 9, C.dim, .7);
    return w;
  };

  /* 4 mmWave: 레이더 파면, 바닥 격자, 사람 점군 3 */
  var RAD = [-4.7, .5, 0];
  S.radar = function (N) {
    var w = Wr(N), r = rng(6), FY = -1.7;
    seg(w, .2, function () { var gx = r() < .5, l = gx ? (Math.floor(r() * 13) - 6) * .75 : (Math.floor(r() * 9) - 4) * .75, t = gx ? (r() - .5) * 6 : (r() - .5) * 9.4; w.put(gx ? l : t, FY, gx ? t : l, C.indigo, .5, .03 + (gx ? l + 4.7 : t + 4.7) / 9.4 * .25, .02); });
    seg(w, .34, function () {                    // 파면 (레이더 기준 구면 호)
      var R = .4 + Math.floor(r() * 26) * .36 + (r() - .5) * .02, az = (r() - .5) * 1.75, el = (r() - .5) * .8;
      w.put(RAD[0] + Math.cos(az) * Math.cos(el) * R, RAD[1] + Math.sin(el) * R * .8, Math.sin(az) * Math.cos(el) * R, mixc(C.amber, C.gold, r()), .42 * Math.exp(-R * .12), .04 + R * .028, .02);
    });
    ball(w, Math.floor(N * .02), RAD, .2, C.amber, 1.5, 0, .02, r);
    var pc = [C.teal, C.white, C.blue];
    for (var g = 1; g <= 3; g++) seg(w, .11, function () {   // 사람 점군 (그룹 오프셋은 엔진에서 이동)
      var part = r(), x, y, z, s;
      if (part < .16) { s = sph(r, .17); x = s[0]; y = 1.62 + s[1]; z = s[2]; }
      else if (part < .62) { var a = r() * TAU, t = r(); x = Math.cos(a) * (.24 - .05 * t) * Math.sqrt(r()); y = .85 + t * .6; z = Math.sin(a) * .15 * Math.sqrt(r()); }
      else if (part < .8) { var sd = r() < .5 ? -1 : 1, t = r(); x = sd * (.3 + t * .06); y = 1.4 - t * .6; z = (r() - .5) * .1; }
      else { var sd = r() < .5 ? -1 : 1, t = r(); x = sd * .11 + (r() - .5) * .08; y = t * .88; z = (r() - .5) * .1 + sd * .12 * (1 - t); }
      w.put(x * 1.25 + (r() - .5) * .1, FY + y * 1.25 + (r() - .5) * .08, z * 1.25 + (r() - .5) * .1, pc[g - 1], .22 + r() * .5, 0, .09, g);
    });
    for (var g = 1; g <= 3; g++) seg(w, .02, function () { var a = r() * TAU, R = .55; w.put(Math.cos(a) * R, FY + .02, Math.sin(a) * R, C.gold, 1.2, .3 + a / TAU * .1, .02, g); });
    dust(w, r, 8, C.dim, .7);
    return w;
  };

  /* 5 도구: 유리판 4장의 테두리, 받침 링, 판 사이 연결 */
  var SLAB = (innerWidth / innerHeight < .8) ? [[-1.5, 1.3, 0], [1.5, 1.3, 0], [-1.5, -.75, 0], [1.5, -.75, 0]] : [-4.35, -1.45, 1.45, 4.35].map(function (x) { return [x, .15, -Math.abs(x) * .28]; });
  S.tools = function (N) {
    var w = Wr(N), r = rng(8), hw = 1.3, hh = .8;
    SLAB.forEach(function (p, k) {
      for (var q = 0; q < Math.floor(N * .06); q++) { var e = r() * 4, s = e % 1, x, y, o = r() < .3 ? .09 : 0; var W2 = hw + o, H2 = hh + o; if (e < 1) { x = -W2 + 2 * W2 * s; y = H2; } else if (e < 2) { x = W2; y = H2 - 2 * H2 * s; } else if (e < 3) { x = W2 - 2 * W2 * s; y = -H2; } else { x = -W2; y = -H2 + 2 * H2 * s; } w.put(p[0] + x, p[1] + y, p[2] + (r() - .5) * .1, [C.indigo, C.teal, C.blue, C.red][k], .9, .37 + k * .1 + e * .012, .015); }
      for (var q = 0; q < Math.floor(N * .035); q++) { var a = r() * TAU, R = [.7, 1.05, 1.4][q % 3]; w.put(p[0] + Math.cos(a) * R, p[1] - 1.6, p[2] + Math.sin(a) * R * .6, C.ink, .55, .1 + a / TAU * .2, .02); }
      for (var q = 0; q < Math.floor(N * .02); q++) w.put(p[0] + (r() - .5) * 2.4, p[1] - 1.55 + r() * r() * 2.6, p[2] - .3 - r() * .5, C.indigo, .25, .05 + r() * .3, .2);
      if (k < 3 && SLAB[0][1] == SLAB[3][1]) { var b = SLAB[k + 1]; for (var s2 = 0; s2 < 2; s2++) arc(w, Math.floor(N * .02), [p[0] + hw, p[1] + (s2 ? hh : -hh), p[2]], [(p[0] + b[0]) / 2, p[1] + (s2 ? 1.9 : -1.6), (p[2] + b[2]) / 2 + .5], [b[0] - hw, b[1] + (s2 ? hh : -hh), b[2]], s2 ? C.violet : C.gold, .7, .47 + k * .1, .57 + k * .1, .03, .02, r); }
    });
    dust(w, r, 10, C.dim, .8);
    return w;
  };

  /* 6 연구 지도: graph-ko.json 실데이터 (노드 유형, 연결) 3D 힘 배치 */
  var GRAPH = (function () {
    var D = window.FL_DATA, n = D.nodes.length, r = rng(21), P = [], i, j, it;
    var fi = 0, firstField = {};
    D.edges.forEach(function (e) { if (D.nodes[e[1]].t == 'field' && firstField[e[0]] == null) firstField[e[0]] = e[1]; if (D.nodes[e[0]].t == 'field' && firstField[e[1]] == null) firstField[e[1]] = e[0]; });
    for (i = 0; i < n; i++) { var t = D.nodes[i].t; if (t == 'person') P.push([0, 0, 0]); else if (t == 'field') { var y = 1 - (fi + .5) / 10 * 2, rr = Math.sqrt(1 - y * y), a = fi * 2.4; fi++; P.push([Math.cos(a) * rr * 2.6, y * 2.6, Math.sin(a) * rr * 2.6]); } else P.push(null); }
    for (i = 0; i < n; i++) if (!P[i]) { var f = P[firstField[i]] || [0, 0, 0]; P[i] = [f[0] * 1.5 + (r() - .5) * 2, f[1] * 1.5 + (r() - .5) * 2, f[2] * 1.5 + (r() - .5) * 2]; }
    for (it = 0; it < 260; it++) {
      var F = P.map(function () { return [0, 0, 0]; }), al = .08 * (1 - it / 260) + .01;
      for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) { var dx = P[i][0] - P[j][0], dy = P[i][1] - P[j][1], dz = P[i][2] - P[j][2], d2 = dx * dx + dy * dy + dz * dz + .05, f2 = 1.1 / d2 / Math.sqrt(d2); F[i][0] += dx * f2; F[i][1] += dy * f2; F[i][2] += dz * f2; F[j][0] -= dx * f2; F[j][1] -= dy * f2; F[j][2] -= dz * f2; }
      D.edges.forEach(function (e) { var a = P[e[0]], b = P[e[1]], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) + .001, L = e[2] ? 1.0 : (D.nodes[e[0]].t == 'person' ? 2.4 : 1.5), f2 = (d - L) / d * .9; F[e[0]][0] += dx * f2; F[e[0]][1] += dy * f2; F[e[0]][2] += dz * f2; F[e[1]][0] -= dx * f2; F[e[1]][1] -= dy * f2; F[e[1]][2] -= dz * f2; });
      for (i = 1; i < n; i++) { P[i][0] += (F[i][0] - P[i][0] * .04) * al; P[i][1] += (F[i][1] - P[i][1] * .06) * al; P[i][2] += (F[i][2] - P[i][2] * .04) * al; }
    }
    var mx = 0; P.forEach(function (p) { mx = Math.max(mx, Math.hypot(p[0], p[1], p[2])); }); var sc = 4.3 / mx;
    P.forEach(function (p) { p[0] *= sc; p[1] *= sc * .82; p[2] *= sc; });
    return P;
  })();
  var TC = { person: C.white, field: C.indigo, paper: C.blue, patent: C.gold, sw: C.teal, project: C.violet, portfolio: C.ink, article: C.red };
  var TS = { person: .34, field: .19, paper: .1, patent: .11, sw: .1, project: .1, portfolio: .11, article: .09 };
  S.graph = function (N) {
    var w = Wr(N), r = rng(9), D = window.FL_DATA, P = GRAPH;
    function ord(i) { return D.nodes[i].t == 'person' ? .2 : D.nodes[i].t == 'field' ? .3 : .37 + Math.min(1, Math.hypot(P[i][0], P[i][1], P[i][2]) / 4.6) * .4; }
    var tot = 0; D.nodes.forEach(function (n) { tot += TS[n.t] * TS[n.t]; });
    D.nodes.forEach(function (n, i) { ball(w, Math.floor(N * .34 * TS[n.t] * TS[n.t] / tot), P[i], TS[n.t], TC[n.t], n.t == 'person' ? 1.4 : 1.15, ord(i), .03, r); });
    var ne = Math.floor(N * .5 / (61 * 2.4 + 115));
    D.edges.forEach(function (e) {
      var a = P[e[0]], b = P[e[1]], o = Math.max(ord(e[0]), ord(e[1]));
      if (e[2]) line(w, Math.floor(ne * 2.4), a, b, C.gold, .85, o, o + .04, .02, .012, r);
      else for (var k = 0; k < ne; k++) { var t = (Math.floor(r() * 26) + r() * .35) / 26; w.put(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, C.indigo, .5, o + t * .04, .02); }   // 분야 분류 = 점선
    });
    dust(w, r, 9.5, C.dim, .8);
    return w;
  };

  /* 7 타임라인: timeline-ko.json 날짜·레인·유형 (과제 = 기간 막대, 논문 = 점, 특허·SW = 마름모) */
  var LID = { llm: 0, ts: 1, conv: 2, radar: 3, kg: 4, sys: 5 };
  var LC = [C.indigo, C.teal, C.violet, C.amber, C.blue, C.red];
  function TX(y) { return (y - 2023.3) * 1.75; }
  function TL(l) { return [(2.5 - l) * .62, (l - 2.5) * -.6]; }
  S.time = function (N) {
    var w = Wr(N), r = rng(10), D = window.FL_DATA, x0 = TX(2019), x1 = TX(2028);
    function ph(x) { return .36 + (x - x0) / (x1 - x0) * .6; }
    for (var l = 0; l < 6; l++) (function (l) { var p = TL(l); seg(w, .028, function () { var x = x0 + r() * (x1 - x0); w.put(x, p[0] - .2, p[1], LC[l], .38, ph(x) * .5, .01); }); })(l);
    for (var y = 2019; y <= 2028; y++) (function (y) { var x = TX(y); seg(w, .012, function () { var t = r(), a = TL(-.6), b = TL(5.6); w.put(x, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, C.ink, .4, ph(x), .01); }); })(y);
    var cnt = {}, items = D.items, unit = Math.floor(N * .58 / items.reduce(function (s, it) { return s + (it[0] == 'project' ? 5 : it[0] == 'paper' ? 2 : 1); }, 0));
    items.forEach(function (it) {
      var l = LID[it[1]] == null ? 5 : LID[it[1]], p = TL(l), x = TX(it[2]), c = LC[l], g = it[4] ? 1.25 : .7, k;
      var key = l + ':' + it[0] + ':' + Math.floor(it[2]); cnt[key] = (cnt[key] || 0) + 1; var row = cnt[key] % 4;
      if (it[0] == 'project') { var xe = TX(it[3] || it[2] + .5), yy = p[0] + .02 + (cnt[l + 'p'] = ((cnt[l + 'p'] || 0) + 1) % 3) * .13; for (k = 0; k < unit * 5; k++) { var t = r(); w.put(x + (xe - x) * t, yy + (r() - .5) * .07, p[1] + (r() - .5) * .07, c, g * .8, ph(x + (xe - x) * t), .01); } }
      else if (it[0] == 'paper') ball(w, unit * 2, [x, p[0] + .55 + row * .14, p[1]], .06, C.white, g * .6, ph(x), .01, r);
      else if (it[0] == 'patent' || it[0] == 'sw') for (k = 0; k < unit; k++) { var a = Math.floor(r() * 4), t = r(), R = .11, dx = [R, 0, -R, 0, R], dy = [0, R, 0, -R, 0]; w.put(x + dx[a] + (dx[a + 1] - dx[a]) * t, p[0] + .5 + dy[a] + (dy[a + 1] - dy[a]) * t, p[1] + .2, C.gold, 1.3, ph(x), .01); }
      else { var xx = x + (it[0] == 'portfolio' ? (r() - .5) * .9 : 0); for (k = 0; k < unit; k++) w.put(xx + (r() - .5) * .03, p[0] - .22 - r() * .22 - row * .03, p[1] - .15, it[0] == 'article' ? C.red : C.ink, g * .8, ph(xx), .01); }
    });
    var xn = TX(2026.95); seg(w, .04, function () { var t = r(), a = TL(-.9), b = TL(5.9); w.put(xn + (r() - .5) * .02, a[0] + (b[0] - a[0]) * t + .1, a[1] + (b[1] - a[1]) * t, C.white, 1, .05 + t * .25, .01); });
    seg(w, 1, function () { var x = x0 + r() * (x1 - x0), p = sph(r, 4); w.put(x, p[1] * .9, p[2] - 1, C.dim, .5, ph(x) * .6, .5); });
    return w;
  };

  /* 8 AI 파노라마: 책등에서 솟는 빛, 바닥 링 (낱장은 엔진 메시) */
  S.book = function (N) {
    var w = Wr(N), r = rng(12);
    seg(w, .06, function () { w.put((r() - .5) * .04, -1.1 + r() * 2.2, (r() - .5) * .04, C.gold, .35, .05 + r() * .25, .01); });
    seg(w, .34, function (k) { var s = k % 5, t = r(), a = t * 9 + s * TAU / 5, R = .25 + t * t * 3.4; w.put(Math.cos(a) * R, -1.3 + t * t * 5.4, Math.sin(a) * R - .2, mixc(C.gold, C.indigo, t), .6 * (.3 + t * .7), .36 + t * .55, .05 + t * .2); });
    seg(w, .22, function (k) { var R = .6 + (k % 7) * .45, a = r() * TAU; w.put(Math.cos(a) * R, -1.35, Math.sin(a) * R, C.indigo, .5, .05 + R * .04 + a / TAU * .02, .01); });
    seg(w, .14, function () { var x = (r() - .5) * 3.4, y = -1.05 + Math.floor(r() * 24) * .09, side = x > 0 ? 1 : -1; w.put(x, y + (r() - .5) * .01, .06 * side + Math.abs(x) * .12, C.warm, .32, .37 + r() * .5, .01); });
    dust(w, r, 8, C.dim, .9);
    return w;
  };

  /* 9 피날레: D. PARK 글자 입자 + 궤도 */
  S.end = function (N) {
    var w = Wr(N), r = rng(13), cv = document.createElement('canvas'), cw = 1100, ch = 300; cv.width = cw; cv.height = ch;
    var g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, cw, ch); g.textBaseline = 'alphabetic';
    g.font = '600 236px Fraunces, "Noto Serif KR", Georgia, serif'; g.fillStyle = '#fff'; g.fillText('D', 20, 232);
    var dx = 20 + g.measureText('D').width; g.fillStyle = '#00f'; g.fillText('.', dx, 232);
    dx += g.measureText('. ').width; g.fillStyle = '#fff'; g.fillText('PARK', dx, 232); var tw = dx + g.measureText('PARK').width;
    var im = g.getImageData(0, 0, cw, ch).data, pts = [];
    for (var y = 0; y < ch; y += 1) for (var x = 0; x < cw; x += 1) { var o = (y * cw + x) * 4; if (im[o + 2] > 128) pts.push(x, y, im[o] > 128 ? 0 : 1); }
    var nar = innerWidth / innerHeight < .8, np = pts.length / 3, sc = (nar ? 5.6 : 9.6) / tw;
    seg(w, .62, function () { var k = Math.floor(r() * np) * 3, dot = pts[k + 2]; w.put((pts[k] + r() - tw / 2) * sc, (150 - pts[k + 1] - r()) * sc + .9, (r() - .5) * .22, dot ? C.indigo : mixc(C.white, C.ink, r() * .6), dot ? 1.6 : .9, dot ? .1 + r() * .2 : 0, .025); });
    seg(w, .16, function (k) { var ring = k % 2, a = r() * TAU, R = 6.4 + ring * .7; w.put(Math.cos(a) * R, -.6 + Math.sin(a + ring) * .5, Math.sin(a) * R * .55, ring ? C.teal : C.indigo, .6, .05 + a / TAU * .28, .03); });
    seg(w, .12, function () { var x = (r() - .5) * 18, z = (Math.floor(r() * 14) - 7) * .6; w.put(x, -2.3 + Math.sin(x * .7 + z) * .12, z, C.indigo, .35, .03 + (x + 9) / 18 * .26, .08); });
    dust(w, r, 10, C.dim, .9);
    return w;
  };

  window.FL_SHAPES = { gen: S, order: ['hero', 'kg', 'safe', 'geo', 'radar', 'tools', 'graph', 'time', 'book', 'end'], CITY: CITY, GY: GY, GS: GS, SITES: SITES, CORE: CORE, MODS: MODS, TOK: TOK, PIN: PIN, RAD: RAD, SLAB: SLAB, GRAPH: GRAPH, TX: TX, TL: TL, LC: LC, C: C };
})();

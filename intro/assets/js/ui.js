/* FLAGSHIP V4: 스크롤 상태, 인트로, HUD, 사운드, 커서 (classic script) */
(function () {
  'use strict';
  var d = document, root = d.documentElement;
  var rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var mobile = Math.min(innerWidth, innerHeight) < 700 || matchMedia('(pointer: coarse)').matches;
  var FL = window.FL = { state: { i: 0, u: 0, m: 0, vel: 0, intro: rm ? 1 : 0 }, mouse: { sx: 0, sy: 0, active: false }, hud: {}, mobile: mobile, rm: rm, hover: -1 };
  var HOLD = .72, secs = [].slice.call(d.querySelectorAll('.ch')), tops = [], hts = [], vh = innerHeight;
  var names = secs.map(function (s) { return s.getAttribute('data-name'); });
  if (rm) root.classList.add('rm');

  /* WebGL2 사전 확인 */
  var glok = false; try { glok = !!d.createElement('canvas').getContext('webgl2'); } catch (e) { }
  function fail() { root.classList.add('no-gl'); root.classList.remove('intro-lock'); FL.state.intro = 1; var it = d.getElementById('intro'); if (it) it.remove(); d.body.classList.add('in'); }
  if (!glok) fail();

  /* ---------- 스크롤 ---------- */
  var lenis = null;
  if (!rm && window.Lenis) { try { lenis = new window.Lenis({ lerp: .09, wheelMultiplier: .9 }); } catch (e) { lenis = null; } }
  function layout() { vh = innerHeight; tops = secs.map(function (s) { return s.offsetTop; }); hts = secs.map(function (s) { return s.offsetHeight; }); calc(); }
  var lastY = 0, lastT = performance.now(), velS = 0, curI = -1;
  function calc() {
    var y = window.scrollY || 0, i = 0, k;
    for (k = 0; k < secs.length; k++) if (y >= tops[k] - 1) i = k;
    var st = FL.state, p = Math.max(0, Math.min(1, (y - tops[i]) / Math.max(1, i == secs.length - 1 ? hts[i] - vh : hts[i])));
    st.i = i;
    if (i == secs.length - 1) { st.u = p; st.m = 0; } else { st.u = Math.min(1, p / HOLD); st.m = Math.max(0, (p - HOLD) / (1 - HOLD)); }
    for (k = 0; k < secs.length; k++) {
      var on = (k == i && st.m < .3), s = secs[k];
      if (s._on !== on) { s._on = on; s.classList.toggle('on', on); }
      if (k == i || k == i + 1 || k == i - 1) { var pp = (y - tops[k]) / hts[k]; s.style.setProperty('--p', pp.toFixed(4)); }
    }
    if (i != curI) { curI = i; root.setAttribute('data-ch', i); railDots.forEach(function (b, n) { b.classList.toggle('cur', n == i); b.setAttribute('aria-current', n == i ? 'true' : 'false'); }); hudCh.textContent = (i + 1 < 10 ? '0' : '') + (i + 1) + ' / ' + secs.length + ' ' + names[i]; if (snd.on) snd.tick(); }
    if (st.m > .5 && !calc._w) { calc._w = true; if (snd.on) snd.whoosh(); } else if (st.m < .2) calc._w = false;
    if (FL.dirty) FL.dirty();
  }
  function loop(now) {
    requestAnimationFrame(loop);
    if (lenis) lenis.raf(now);
    var y = window.scrollY || 0, dt = Math.max(1, now - lastT); lastT = now;
    var v = (y - lastY) / dt * 1000 / 2600; lastY = y; velS += (v - velS) * .12; FL.state.vel = velS;
    root.style.setProperty('--vel', velS.toFixed(3));
    ms.x += (ms.tx - ms.x) * .12; ms.y += (ms.ty - ms.y) * .12; FL.mouse.sx = ms.x; FL.mouse.sy = ms.y;
    if (cur) cur.style.transform = 'translate3d(' + (ms.px - 14) + 'px,' + (ms.py - 14) + 'px,0) scale(' + (1 + Math.min(1, Math.abs(velS)) * .8) + ')';
    if (now - ms.last > 3000) FL.mouse.active = false;
    introStep(now); hudStep(now); snd.step(velS);
  }

  /* ---------- 레일·HUD ---------- */
  var rail = d.getElementById('rail'), railDots = [], hudCh = d.getElementById('hud-ch'), hudL = d.getElementById('hud-live'), spark = d.getElementById('hud-spark'), sctx = spark ? spark.getContext('2d') : null, hist = [], lastHud = 0;
  secs.forEach(function (s, k) {
    var b = d.createElement('button'); b.type = 'button'; b.innerHTML = '<i></i><span>' + names[k] + '</span>'; b.setAttribute('aria-label', names[k] + ' 장으로 이동');
    b.addEventListener('click', function () { var y = tops[k] + (k ? hts[k] * .18 : 0); if (lenis) lenis.scrollTo(y, { duration: 1.6 }); else window.scrollTo(0, y); });
    rail.appendChild(b); railDots.push(b);
  });
  function hudStep(now) {
    var h = FL.hud; if (h.ms == null) return;
    hist.push(h.ms); if (hist.length > 60) hist.shift();
    if (now - lastHud < 250) return; lastHud = now;
    hudL.textContent = 'FPS ' + Math.round(h.fps) + ' · 입자 ' + (h.n || 0).toLocaleString('en-US') + ' · 드로콜 ' + h.calls + ' · 품질 ' + h.tier + ' · DPR ' + (h.dpr || 1).toFixed(2);
    if (sctx) { sctx.clearRect(0, 0, 120, 22); sctx.strokeStyle = '#8d9cff'; sctx.lineWidth = 1; sctx.beginPath(); hist.forEach(function (v, k) { var y = 21 - Math.min(20, v / 33.3 * 20); if (k) sctx.lineTo(k * 2, y); else sctx.moveTo(0, y); }); sctx.stroke(); }
  }

  /* ---------- 커서 ---------- */
  var ms = { x: 0, y: 0, tx: 0, ty: 0, px: -99, py: -99, last: 0 }, cur = d.getElementById('cursor');
  addEventListener('pointermove', function (e) { ms.tx = e.clientX / innerWidth * 2 - 1; ms.ty = e.clientY / innerHeight * 2 - 1; ms.px = e.clientX; ms.py = e.clientY; ms.last = performance.now(); FL.mouse.active = e.pointerType != 'touch'; if (cur && e.pointerType != 'touch') cur.classList.add('show'); }, { passive: true });
  [].forEach.call(d.querySelectorAll('[data-slab]'), function (a) {
    var k = +a.getAttribute('data-slab'); function on() { FL.hover = k; } function off() { if (FL.hover == k) FL.hover = -1; }
    a.addEventListener('pointerenter', on); a.addEventListener('pointerleave', off); a.addEventListener('focus', on); a.addEventListener('blur', off);
  });
  d.addEventListener('pointerover', function (e) { if (cur) cur.classList.toggle('link', !!(e.target.closest && e.target.closest('a,button'))); });

  /* ---------- 인트로 ---------- */
  var intro = d.getElementById('intro'), seen = false, iStart = 0, iDur = 5.4, iSkip = false, iBar = d.getElementById('intro-bar');
  try { seen = sessionStorage.getItem('fl4-seen') == '1'; } catch (e) { }
  if (seen) iDur = 1.9;
  function endIntro() { FL.state.intro = 1; root.classList.remove('intro-lock'); d.body.classList.add('in'); if (intro) { intro.classList.add('gone'); setTimeout(function () { intro.remove(); }, 900); } if (lenis) lenis.start(); try { sessionStorage.setItem('fl4-seen', '1'); } catch (e) { } }
  function introStep(now) {
    var st = FL.state; if (st.intro >= 1 || !iStart) return;
    var t = (now - iStart) / 1000 / iDur; if (iSkip) { t = Math.max(t, st.intro + .04); }
    st.intro = Math.min(1, t);
    if (iBar) iBar.style.transform = 'scaleX(' + st.intro + ')';
    if (st.intro > .3 && intro) intro.classList.add('b');
    if (st.intro > .58) d.body.classList.add('in');
    if (st.intro >= 1) endIntro();
  }
  function skip() { if (FL.state.intro < 1 && iStart) iSkip = true; }
  var sk = d.getElementById('skip'); if (sk) sk.addEventListener('click', skip);
  addEventListener('keydown', function (e) { if (e.key == 'Escape') skip(); });

  /* ---------- 사운드 (WebAudio 합성, 기본 꺼짐) ---------- */
  var snd = { on: false, ctx: null, step: function () { }, tick: function () { }, whoosh: function () { } };
  var sb = d.getElementById('sound');
  function sndInit() {
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    var c = snd.ctx = new AC(), master = c.createGain(); master.gain.value = 0; master.connect(c.destination); snd.master = master;
    var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320; lp.Q.value = 4; lp.connect(master);
    [55, 55.4, 82.5, 110.3].forEach(function (f, k) { var o = c.createOscillator(), g = c.createGain(); o.type = k < 2 ? 'sawtooth' : 'sine'; o.frequency.value = f; g.gain.value = k < 2 ? .09 : .06; o.connect(g); g.connect(lp); o.start(); });
    var lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = .07; lg.gain.value = 120; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
    var nb = c.createBuffer(1, c.sampleRate, c.sampleRate), nd = nb.getChannelData(0); for (var i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    snd.step = function (v) { lp.frequency.setTargetAtTime(300 + Math.min(1, Math.abs(v)) * 1800, c.currentTime, .1); };
    snd.whoosh = function () { var s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = nb; f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(3600, t + .5); f.frequency.exponentialRampToValueAtTime(200, t + 1.1); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.22, t + .35); g.gain.linearRampToValueAtTime(0, t + 1.1); s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + 1.2); };
    snd.tick = function () { var o = c.createOscillator(), g = c.createGain(), t = c.currentTime; o.type = 'sine'; o.frequency.setValueAtTime(880, t); o.frequency.exponentialRampToValueAtTime(220, t + .18); g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.001, t + .22); o.connect(g); g.connect(master); o.start(t); o.stop(t + .25); };
    return true;
  }
  if (sb) sb.addEventListener('click', function () {
    if (!snd.ctx && !sndInit()) return;
    snd.on = !snd.on; if (snd.on) snd.ctx.resume(); snd.master.gain.setTargetAtTime(snd.on ? .5 : 0, snd.ctx.currentTime, .15);
    sb.setAttribute('aria-pressed', snd.on ? 'true' : 'false'); sb.querySelector('span').textContent = snd.on ? '소리 켜짐' : '소리 꺼짐'; if (snd.on) snd.tick();
  });

  /* ---------- 시작 ---------- */
  window.FL_fail = fail;
  window.FL_start = function (L) {
    if (!glok) return;
    var fonts = d.fonts && d.fonts.load ? Promise.all([d.fonts.load('600 64px Fraunces'), d.fonts.load('600 32px "Noto Serif KR"', '가'), d.fonts.load('600 32px Pretendard', '가')]) : Promise.resolve();
    Promise.race([fonts, new Promise(function (r) { setTimeout(r, 1400); })]).catch(function () { }).then(function () {
      try {
        window.FL_boot(L);
        FL.buildBook([].map.call(d.querySelectorAll('#toc li'), function (li) { return li.getAttribute('data-t'); }));
        var n = FL.engine.N.toLocaleString('en-US'); [].forEach.call(d.querySelectorAll('.pcount'), function (e) { e.textContent = n; });
        root.classList.add('gl');
        if (rm) { d.body.classList.add('in'); if (intro) intro.remove(); root.classList.remove('intro-lock'); }
        else { iStart = performance.now(); if (lenis) lenis.stop(); window.scrollTo(0, 0); }
      } catch (e) { console.error(e); fail(); }
    });
  };
  addEventListener('scroll', calc, { passive: true });
  addEventListener('resize', layout);
  if (window.ResizeObserver) new ResizeObserver(layout).observe(d.querySelector('main'));
  addEventListener('load', layout); if (d.fonts && d.fonts.ready) d.fonts.ready.then(layout);
  layout(); requestAnimationFrame(loop);
})();

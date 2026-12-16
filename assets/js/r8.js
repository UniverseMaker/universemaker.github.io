/* R8 origin-plus — v108 main.js 위에 얹는 작은 층
   · 공용 라이트박스(R7 app.js 라이트박스를 r8lb- 이름으로 옮김): [data-fig] 요소 전부(활동 사진 · 읽기 지면 그림)
   · 머리 메뉴 줄: 스크롤하면 아주 옅은 그림자
   · 카드 격자 나타나기 순서(같은 줄 카드가 조금씩 늦게) — 감속 모드에서는 끔 */
(function () {
  'use strict';
  var doc = document, root = doc.documentElement;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var EN = (root.getAttribute('lang') || '').slice(0, 2) === 'en';
  var L = EN ? { dlg: 'Enlarged figure', close: 'Close', prev: 'Previous figure', next: 'Next figure', more: 'More', less: 'Less' } : { dlg: '그림 크게 보기', close: '닫기', prev: '이전 그림', next: '다음 그림', more: '더 보기', less: '접기' };
  function $(s, c) { return (c || doc).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || doc).querySelectorAll(s)); }

  /* ---------- 머리 메뉴 줄 그림자 ---------- */
  var hd = $('.site-header');
  if (hd) {
    var onS = function () { hd.classList.toggle('is-stuck', window.scrollY > 40); };
    window.addEventListener('scroll', onS, { passive: true }); onS();
  }

  /* ---------- 카드 나타나기 순서 ---------- */
  if (!reduce) {
    $$('.r8-g4, .home-activity-grid, .gal-grid, .pf-grid, #boardGrid').forEach(function (g) {
      $$(':scope > .fade-up', g).forEach(function (c, i) { c.style.transitionDelay = ((i % 4) * 70) + 'ms'; });
    });
  }

  /* ---------- 활동 사진: 공용 라이트박스 속성 ---------- */
  $$('#galleryGrid .gal-card').forEach(function (c) {
    var img = $('.gal-thumb img', c) || $('img', c); if (!img) return;
    var t = $('figcaption b', c), m = $('.gal-meta', c), p = $('figcaption p', c);
    c.setAttribute('data-fig', img.getAttribute('src'));
    c.setAttribute('data-lb-title', t ? t.textContent.trim() : '');
    c.setAttribute('data-lb-meta', m ? m.textContent.trim() : '');
    c.setAttribute('data-lb-desc', p ? p.textContent.trim() : '');
    c.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); c.click(); } });
  });

  /* ---------- 공용 라이트박스: 검은 반투명 배경 + 화면에 맞춘 그림(스크롤 없음) + 아래 설명 ---------- */
  var lb = null, items = [], idx = 0, opener = null, touch = null;
  function build() {
    lb = doc.createElement('div'); lb.className = 'r8lb'; lb.hidden = true;
    lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-modal', 'true'); lb.setAttribute('aria-label', L.dlg);
    lb.innerHTML = '<div class="r8lb-back" data-lb-close></div>' +
      '<button type="button" class="r8lb-x" data-lb-close aria-label="' + L.close + '">✕</button>' +
      '<button type="button" class="r8lb-nav r8lb-prev" aria-label="' + L.prev + '">‹</button><button type="button" class="r8lb-nav r8lb-next" aria-label="' + L.next + '">›</button>' +
      '<figure class="r8lb-fig"><div class="r8lb-imgbox"><img class="r8lb-img" alt=""><div class="r8lb-svgbox" hidden></div></div>' +
      '<figcaption class="r8lb-cap"><p class="r8lb-n" aria-live="polite"></p><b class="r8lb-t"></b><p class="r8lb-m"></p><p class="r8lb-d"></p><button type="button" class="r8lb-more" hidden>' + L.more + '</button></figcaption></figure>';
    doc.body.appendChild(lb);
    $$('[data-lb-close]', lb).forEach(function (x) { x.addEventListener('click', close); });
    $('.r8lb-prev', lb).addEventListener('click', function () { go(-1); });
    $('.r8lb-next', lb).addEventListener('click', function () { go(1); });
    $('.r8lb-more', lb).addEventListener('click', function () { var c = $('.r8lb-cap', lb), on = !c.classList.contains('is-open'); c.classList.toggle('is-open', on); this.textContent = on ? L.less : L.more; fit(); });
    $('.r8lb-img', lb).addEventListener('load', fit);
    lb.addEventListener('touchstart', function (e) { var t = e.touches[0]; touch = { x: t.clientX, y: t.clientY }; }, { passive: true });
    lb.addEventListener('touchend', function (e) { if (!touch) return; var t = e.changedTouches[0], dx = t.clientX - touch.x, dy = t.clientY - touch.y; touch = null; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) go(dx < 0 ? 1 : -1); });
    window.addEventListener('resize', function () { if (!lb.hidden) fit(); });
    doc.addEventListener('keydown', function (e) {
      if (!lb || lb.hidden) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); go(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); go(1); }
      else if (e.key === 'Tab') {
        var f = $$('button:not([hidden])', lb).filter(function (b) { return b.offsetParent !== null; }); if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }, true);
  }
  function data(el) {
    var d = el.getAttribute('data-lb-desc'); if (d === null) d = el.getAttribute('data-cap') || '';
    var im = el.tagName === 'IMG' ? el : $('img', el);
    var svg = el.getAttribute('data-fig') === 'svg' ? (el.tagName.toLowerCase() === 'svg' ? el : $('svg', el)) : null;
    return { src: el.getAttribute('data-fig'), svg: svg, alt: im ? im.getAttribute('alt') || '' : (el.getAttribute('aria-label') || ''), t: el.getAttribute('data-lb-title') || '', m: el.getAttribute('data-lb-meta') || '', d: d };
  }
  function fit() {
    if (!lb || lb.hidden) return;
    var img = $('.r8lb-img', lb), cap = $('.r8lb-cap', lb), vw = window.innerWidth, vh = window.innerHeight;
    var pad = vw < 640 ? 14 : 28, top = vw < 640 ? 56 : 64;
    var capH = cap.getBoundingClientRect().height;
    var maxW = Math.min(vw * 0.92, 1600, vw - pad * 2 - (vw < 640 ? 0 : 120));
    var maxH = Math.max(120, vh - top - capH - pad * 2 - 14);
    var sb = $('.r8lb-svgbox', lb);
    if (sb && !sb.hidden) { /* 인라인 SVG: viewBox 비율대로 화면에 맞춤 */
      var sv = $('svg', sb), vb = sv && sv.viewBox && sv.viewBox.baseVal, ar = vb && vb.width ? vb.height / vb.width : 0.6;
      var w = Math.min(maxW, (maxH - 28) / ar + 28); sb.style.width = Math.floor(w) + 'px'; sb.style.height = Math.floor((w - 28) * ar + 28) + 'px';
      cap.style.maxWidth = Math.max(Math.min(vw - pad * 2, 760), Math.floor(w)) + 'px';
      return;
    }
    if (img.naturalWidth) { maxW = Math.min(maxW, img.naturalWidth * 1.5); maxH = Math.min(maxH, img.naturalHeight * 1.5); }
    img.style.maxWidth = Math.floor(maxW) + 'px'; img.style.maxHeight = Math.floor(maxH) + 'px';
    cap.style.maxWidth = Math.max(Math.min(vw - pad * 2, 760), Math.floor(Math.min(maxW, img.getBoundingClientRect().width || maxW))) + 'px';
  }
  function show(i) {
    idx = (i + items.length) % items.length;
    var d = data(items[idx]), img = $('.r8lb-img', lb), cap = $('.r8lb-cap', lb);
    img.removeAttribute('src'); img.style.maxWidth = img.style.maxHeight = '';
    var sb = $('.r8lb-svgbox', lb); sb.innerHTML = ''; sb.hidden = !d.svg; img.hidden = !!d.svg;
    if (d.svg) { /* 원고 SVG를 복제해 같은 CSS 범위(.rd-doc .lds) 안에서 보여 줌 — 원본 DOM은 그대로 */
      var w1 = doc.createElement('div'); w1.className = 'rd-doc'; var w2 = doc.createElement('div'); w2.className = 'lds ai-doc';
      var c = d.svg.cloneNode(true); ['data-fig', 'data-cap', 'role', 'tabindex', 'aria-label', 'width', 'height'].forEach(function (a) { c.removeAttribute(a); });
      c.classList.remove('rd-zoom'); c.setAttribute('aria-hidden', 'true');
      w2.appendChild(c); w1.appendChild(w2); sb.appendChild(w1);
    } else { img.alt = d.alt; img.src = d.src; }
    $('.r8lb-t', lb).textContent = d.t; $('.r8lb-t', lb).hidden = !d.t;
    $('.r8lb-m', lb).textContent = d.m; $('.r8lb-m', lb).hidden = !d.m;
    $('.r8lb-d', lb).textContent = d.d; $('.r8lb-d', lb).hidden = !d.d;
    cap.classList.remove('is-open'); var more = $('.r8lb-more', lb); more.textContent = L.more;
    var many = items.length > 1;
    $('.r8lb-n', lb).textContent = many ? (idx + 1) + ' / ' + items.length : ''; $('.r8lb-n', lb).hidden = !many;
    $$('.r8lb-nav', lb).forEach(function (b) { b.hidden = !many; });
    requestAnimationFrame(function () { var dd = $('.r8lb-d', lb); more.hidden = !(dd.scrollHeight > dd.clientHeight + 2); fit(); });
    fit();
  }
  function open(el) {
    if (!lb) build();
    var scope = el.closest('main, #galleryGrid') || doc.body;
    items = $$('[data-fig]', scope).filter(function (x) { return x.offsetParent !== null || x === el; });
    opener = el; lb.hidden = false; root.classList.add('r8lb-lock');
    show(Math.max(0, items.indexOf(el)));
    requestAnimationFrame(function () { lb.classList.add('is-on'); });
    $('.r8lb-x', lb).focus();
  }
  function close() {
    if (!lb || lb.hidden) return;
    lb.classList.remove('is-on'); root.classList.remove('r8lb-lock');
    if (/^#photo=/.test(location.hash)) history.replaceState(history.state, '', location.pathname + location.search);
    setTimeout(function () { lb.hidden = true; $('.r8lb-img', lb).removeAttribute('src'); if (opener && opener.focus) opener.focus(); }, reduce ? 0 : 180);
  }
  function go(s) { if (items.length > 1) show(idx + s); }
  window.R8Lightbox = { open: open, close: close };
  /* 12-15: 홈 캐로셀에서 activity.html#photo=파일이름 으로 들어오면 그 사진을 바로 크게 띄움. 닫으면 그 사진 자리에서 이어 봄 */
  (function () {
    var m = /^#photo=([\w-]+)$/.exec(location.hash); if (!m) return;
    var c = $$('#galleryGrid .gal-card').filter(function (x) { return (x.getAttribute('data-fig') || '').split('/').pop().split('.')[0] === m[1]; })[0];
    if (!c) return;
    c.classList.add('in'); c.scrollIntoView({ block: 'center', behavior: 'instant' }); open(c);
  })();
  doc.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('[data-fig]');
    if (!el || (lb && lb.contains(el))) return;
    var lk = e.target.closest('a'); if (lk && el.contains(lk)) return; /* 그림 안 링크(연표 번호 등)는 링크로 */
    e.preventDefault(); open(el);
  });
})();

/* 2026-12-11 연구 과제: 오늘 날짜로 진행 중/참여 종료/진행 완료, 연차 칸 채움, 진행 중(남은 기간 긴 순) → 완료(원래 순) 정렬 */
(function () {
  var d = new Date(), now = d.getFullYear() * 12 + d.getMonth() + (d.getDate() - 1) / 31;
  var lists = [];
  document.querySelectorAll('.proj-row2[data-start][data-end]').forEach(function (r) {
    var s = r.getAttribute('data-start').split('.'), e = r.getAttribute('data-end').split('.'), lv = r.getAttribute('data-left');
    var a = +s[0] * 12 + (+s[1] - 1), end = +e[0] * 12 + +e[1], done = now >= end, left = 0;
    if (lv && !done) { lv = lv.split('.'); lv = +lv[0] * 12 + +lv[1]; if (now >= lv) left = lv; }   /* 과제는 진행 중인데 참여가 끝난 과제: 「참여 종료」, 막대는 참여한 달까지만 */
    r.classList.toggle('is-done', done); r.classList.toggle('is-ongoing', !done && !left); r.classList.toggle('is-left', !!left);
    r._end = end; r._done = done ? 2 : (left ? 1 : 0); r._i = +r.getAttribute('data-i') || 0;
    r.querySelectorAll('.proj-span b').forEach(function (b) {
      var n = parseFloat(b.style.flexGrow || b.style.flex) || 12, f = Math.max(0, Math.min(1, ((left || now) - a) / n));
      var i = b.querySelector('i'); if (i) i.style.width = (f * 100).toFixed(1) + '%'; a += n;
    });
    if (lists.indexOf(r.parentNode) < 0) lists.push(r.parentNode);
  });
  lists.forEach(function (box) {
    var rows = [].slice.call(box.children).filter(function (x) { return x._end; });
    var sorted = rows.slice().sort(function (x, y) {
      if (x._done !== y._done) return x._done - y._done;
      if (!x._done && x._end !== y._end) return y._end - x._end;
      return x._i - y._i;
    });
    var after = rows[rows.length - 1].nextSibling;
    if (sorted.some(function (r, k) { return r !== rows[k]; })) sorted.forEach(function (r) { box.insertBefore(r, after); });
  });
})();

/* 12-11: 홈 공지 4줄 강조. 홈을 열 때마다(새로고침·홈 이동 포함) 박스가 보이면 도는 빛 테두리와 양쪽 폭죽,
   약 4초 뒤 서서히 사라지고 이어서 무지개 테두리가 희미하게 심장박동처럼 계속 뜀. 움직임 줄이기 설정이면 생략 */
(function () {
  var first = document.querySelector('#homePromo .paper-promo'), last = document.querySelector('#homePromo4 .paper-promo');
  if (!first || !last || !window.IntersectionObserver) return;
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var io = new IntersectionObserver(function (es) {
    if (!es.some(function (e) { return e.isIntersecting; })) return;
    io.disconnect(); setTimeout(play, 650);
  }, { threshold: 0.9 });
  io.observe(last);

  function box() {
    /* 12-15: 등장 효과(transform)로 잠깐 내려가 있는 동안 재면 테두리가 어긋나므로, 변형과 무관한 offset 값으로 문서 좌표를 구함 */
    function off(el) { var x = 0, y = 0; for (var e = el; e; e = e.offsetParent) { x += e.offsetLeft + (e !== el ? e.clientLeft : 0); y += e.offsetTop + (e !== el ? e.clientTop : 0); } return { x: x, y: y }; }
    var a = off(first), b = off(last), w = first.offsetWidth, h = b.y + last.offsetHeight - a.y;
    return { l: a.x, t: a.y, w: w, h: h, vl: a.x - scrollX, vt: a.y - scrollY, vb: a.y + h - scrollY };
  }
  function play() {
    var ring = document.createElement('div'), glow = document.createElement('div');
    ring.className = 'pfx-ring'; ring.innerHTML = '<i></i>'; glow.className = 'pfx-glow';
    function place() { var r = box(); [ring, glow].forEach(function (x) { x.style.left = (r.l - 1) + 'px'; x.style.top = (r.t - 1) + 'px'; x.style.width = (r.w + 2) + 'px'; x.style.height = (r.h + 2) + 'px'; }); }
    place(); document.body.appendChild(glow); document.body.appendChild(ring);
    addEventListener('resize', place);
    if (window.ResizeObserver) { var ro = new ResizeObserver(place); ro.observe(document.body); ro.observe(first); ro.observe(last); }
    addEventListener('load', place); document.addEventListener('transitionend', place, true); setInterval(place, 1500);   /* 이미지·글꼴이 늦게 와서 위치가 밀려도 따라감 */
    requestAnimationFrame(function () { requestAnimationFrame(function () { ring.classList.add('on'); glow.classList.add('on'); }); });
    setTimeout(burst, 350);
    setTimeout(function () { ring.classList.remove('on'); glow.classList.remove('on'); }, 4200);   /* 1.2초 동안 서서히 사라짐 */
    setTimeout(function () { ring.classList.add('beat'); glow.classList.add('beat'); }, 5500);   /* 이후 심장박동 */
  }
  /* 12-15: 축포 6종. 0 양쪽 축포, 1 불꽃놀이, 2 꽃가루 비, 3 별빛, 4 대축제, 6 피날레(가장 화려함). 5 는 랜덤. 테마 메뉴에서 고르고(localStorage dpark-fx) 기본은 4 대축제 */
  var FXC = ['#4a6bff', '#7b5cff', '#18a88a', '#f0a91e', '#ff6b8a', '#2440c8', '#ffd25e', '#ff5d5d', '#3fb6f0', '#c35cf0'], fxCanvas = null;
  function fxKind() { var v = null; try { v = localStorage.getItem('dpark-fx'); } catch (e) {} v = v === null || v === '' || isNaN(+v) ? 4 : +v; return v === 5 ? [0, 1, 2, 3, 4, 6][Math.floor(Math.random() * 6)] : (v >= 0 && v <= 6 ? v : 4); }
  function burst(kind) {
    if (kind === undefined || kind === null || kind === 5) kind = fxKind();
    if (fxCanvas) { fxCanvas.remove(); fxCanvas = null; }
    var c = document.createElement('canvas'), x = c.getContext('2d'), d = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight, r = box(), P = [], Q = [], t0 = 0, small = W < 700, m = small ? .55 : 1;
    if (!x) return;
    c.className = 'pfx-confetti'; size(); document.body.appendChild(c); fxCanvas = c;
    function size() { c.width = Math.round(W * d); c.height = Math.round(H * d); c.style.width = W + 'px'; c.style.height = H + 'px'; x.setTransform(d, 0, 0, d, 0, 0); }
    /* 12-15: 축포가 도는 중에 창 크기가 바뀌면 그림판을 새 크기로 다시 맞추고, 떠 있는 조각은 같은 비율 자리로 옮김(늘어나거나 잘리지 않게) */
    function refit() {
      var nd = Math.min(devicePixelRatio || 1, 2); if (innerWidth === W && innerHeight === H && nd === d) return;
      var kx = innerWidth / W; W = innerWidth; H = innerHeight; d = nd; size(); r = box(); L = r.vl + 24; R = r.vl + r.w - 24; T = r.vt + 20;
      P.forEach(function (p) { p.x *= kx; });
    }
    function rnd(a, b) { return a + Math.random() * (b - a); }
    function col() { return FXC[Math.floor(Math.random() * FXC.length)]; }
    function at(t, fn) { Q.push({ t: t, fn: fn }); }
    /* 종이 조각: k 0 네모, 1 동그라미, 4 긴 리본 */
    function paper(px, py, ang, sp, life, k) { P.push({ x: px, y: py, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, g: .32, dr: .985, s: rnd(5, 11), rot: rnd(0, 6.28), vr: rnd(-.18, .18), c: col(), k: k === undefined ? (Math.random() < .3 ? 1 : 0) : k, wob: rnd(0, 6.28), w: .6, age: 0, life: life || 3400 }); }
    function cannon(px, py, dir, n, pow) { for (var i = 0; i < n; i++) paper(px, py, (-90 - dir * rnd(14, 62)) * Math.PI / 180, rnd(7, 16) * (pow || 1), 3400, Math.random() < .12 ? 4 : undefined); }
    function shell(px, py, n, c1) {                                   /* 불꽃 한 발: 둥글게 퍼지는 불티와 가운데 섬광 */
      var c2 = col();
      for (var i = 0; i < n; i++) { var a = 6.28 * i / n + rnd(-.05, .05), sp = rnd(2.2, 6.4) * (small ? .8 : 1); P.push({ x: px, y: py, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: .045, dr: .972, s: rnd(2.2, 3.8), c: Math.random() < .5 ? c1 : c2, k: 3, age: 0, life: rnd(1100, 1700), px: px, py: py }); }
      P.push({ x: px, y: py, vx: 0, vy: 0, g: 0, dr: 1, s: 46, c: c1, k: 5, age: 0, life: 260 });
    }
    /* 모양 불꽃: ring 고리, heart 하트, star 별, willow 금빛 버들, crackle 터진 자리마다 한 번 더 터짐 */
    function shape(px, py, type, n, c1) {
      var gold = ['#ffd25e', '#f0a91e', '#ffb13d', '#ffe9a8'], q = small ? .75 : 1;
      for (var i = 0; i < n; i++) {
        var t = 6.2832 * i / n, vx, vy, o = { x: px, y: py, g: .03, dr: .97, s: rnd(2.6, 4), c: c1, k: 3, age: 0, life: rnd(1500, 1900) };
        if (type === 'heart') { vx = Math.pow(Math.sin(t), 3) * 6.4; vy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16 * 6.4; }
        else if (type === 'star') { var u = i / n * 10, a0 = Math.floor(u), fr = u - a0, r0 = a0 % 2 ? 2.8 : 6.8, r1 = a0 % 2 ? 6.8 : 2.8, g0 = -1.5708 + a0 * .62832, g1 = g0 + .62832; vx = Math.cos(g0) * r0 * (1 - fr) + Math.cos(g1) * r1 * fr; vy = Math.sin(g0) * r0 * (1 - fr) + Math.sin(g1) * r1 * fr; }
        else if (type === 'ring') { var out = i % 2 ? 6.6 : 4; vx = Math.cos(t) * out; vy = Math.sin(t) * out; if (i % 2) o.c = '#ffd25e'; }
        else if (type === 'willow') { var sw = rnd(1.5, 7.2); vx = Math.cos(t) * sw; vy = Math.sin(t) * sw - 1; o.c = gold[i % 4]; o.g = .06; o.dr = .976; o.s = rnd(2, 3.2); o.life = rnd(2300, 3300); }
        else { var sc = rnd(3, 7); vx = Math.cos(t) * sc; vy = Math.sin(t) * sc; if (i % 6 === 0) { o.life = rnd(700, 950); o.done = function (p) { if (P.length < CAP) shell(p.x, p.y, small ? 8 : 14, col()); }; } }
        o.vx = vx * q; o.vy = vy * q; P.push(o);
      }
      P.push({ x: px, y: py, vx: 0, vy: 0, g: 0, dr: 1, s: 64, c: c1, k: 5, age: 0, life: 320 });
    }
    function rocket(px, ty, n, type) { var c1 = col(); P.push({ x: px, y: H + 10, vx: rnd(-.4, .4), vy: -(H + 10 - ty) / 34, g: 0, dr: 1, s: 3, c: c1, k: 6, age: 0, life: 560, done: function (p) { if (type) shape(p.x, p.y, type, n, c1); else shell(p.x, p.y, n, c1); } }); }
    function rain(n, span) { for (var i = 0; i < n; i++) (function (i) { at(rnd(0, span), function () { P.push({ x: rnd(0, W), y: -14, vx: rnd(-.6, .6), vy: rnd(2.2, 5), g: .03, dr: .995, s: rnd(6, 12), rot: rnd(0, 6.28), vr: rnd(-.16, .16), c: col(), k: Math.random() < .25 ? 1 : (Math.random() < .2 ? 4 : 0), wob: rnd(0, 6.28), w: 1.5, age: 0, life: 5200 }); }); })(i); }
    function stars(n) {                                               /* 공지 상자 둘레에서 바깥으로 흩어지는 별 */
      for (var i = 0; i < n; i++) { var e = Math.random(), sx = r.vl + (e < .5 ? rnd(0, r.w) : (Math.random() < .5 ? 0 : r.w)), sy = r.vt + (e < .5 ? (Math.random() < .5 ? 0 : r.h) : rnd(0, r.h)), a = Math.atan2(sy - (r.vt + r.h / 2), sx - (r.vl + r.w / 2)) + rnd(-.5, .5), sp = rnd(1.2, 6);
        P.push({ x: sx, y: sy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.2, g: .018, dr: .978, s: rnd(5, 13), rot: rnd(0, 6.28), vr: rnd(-.08, .08), c: ['#ffd25e', '#f0a91e', '#ffb13d', '#7b5cff', '#3fb6f0', '#ff6b8a'][i % 6], k: 2, tw: rnd(0, 6.28), age: 0, life: rnd(1700, 3000) }); }
    }
    var L = r.vl + 24, R = r.vl + r.w - 24, T = r.vt + 20, n = Math.round(120 * m), CAP = small ? 1100 : 2400, END = kind === 6 ? 15000 : 9000;
    if (kind === 0) { cannon(L, T, -1, n); cannon(R, T, 1, n); }
    else if (kind === 1) { for (var i = 0; i < 7; i++) (function (i) { at(i * 330 + rnd(0, 120), function () { rocket(rnd(W * .12, W * .88), rnd(H * .12, H * .5), Math.round(rnd(54, 84) * m)); }); })(i); }
    else if (kind === 2) { rain(Math.round(260 * m), 2200); }
    else if (kind === 3) { stars(Math.round(130 * m)); at(700, function () { stars(Math.round(90 * m)); }); at(1400, function () { stars(Math.round(60 * m)); }); }
    else if (kind === 6) {                                            /* 피날레: 개막 축포, 모양 불꽃 행진, 부채꼴 일제 발사, 금빛 버들로 마무리(약 11초) */
      var N = function (v) { return Math.round(v * m); };
      cannon(L, T, -1, N(170), 1.2); cannon(R, T, 1, N(170), 1.2); stars(N(110));
      at(400, function () { cannon(0, H, 1, N(150), 1.8); cannon(W, H, -1, N(150), 1.8); });
      [['heart', .5, .3], ['ring', .2, .24], ['ring', .8, .24], ['star', .35, .18], ['star', .65, .18], ['crackle', .14, .4], ['crackle', .86, .4], ['heart', .28, .3], ['heart', .72, .3], ['crackle', .5, .2]].forEach(function (o, i) {
        at(800 + i * 380, function () { rocket(W * o[1] + rnd(-20, 20), H * o[2] + rnd(-15, 15), N(o[0] === 'crackle' ? 72 : 88), o[0]); });
      });
      for (var v = 0; v < 12; v++) (function (v) { at(1100 + v * 330, function () { rocket(rnd(W * .06, W * .94), rnd(H * .1, H * .5), N(rnd(50, 76))); }); })(v);
      at(1600, function () { rain(N(340), 5200); });
      at(3000, function () { cannon(L, T, -1, N(130), 1.15); cannon(R, T, 1, N(130), 1.15); stars(N(90)); });
      for (var w = 0; w < 9; w++) (function (w) { at(5300 + Math.abs(w - 4) * 110, function () { rocket(W * (.08 + w * .105), H * (.16 + Math.abs(w - 4) * .05), N(58), w % 2 ? undefined : 'ring'); }); })(w);
      at(6300, function () { cannon(0, H, 1, N(170), 1.9); cannon(W, H, -1, N(170), 1.9); cannon(W * .5, H, 1, N(80), 1.8); cannon(W * .5, H, -1, N(80), 1.8); });
      [.5, .22, .78, .36, .64].forEach(function (p, i) { at(7000 + i * 160, function () { rocket(W * p, H * (i ? .24 : .14), N(i ? 110 : 170), 'willow'); }); });
      at(7700, function () { rocket(W * .5, H * .32, N(120), 'heart'); stars(N(120)); });
    }
    else {                                                            /* 대축제: 축포 두 번, 아래 모서리 대포, 불꽃 열두 발, 꽃가루 비, 별 */
      cannon(L, T, -1, Math.round(n * 1.4), 1.15); cannon(R, T, 1, Math.round(n * 1.4), 1.15);
      at(350, function () { cannon(0, H, 1, Math.round(n * 1.1), 1.7); cannon(W, H, -1, Math.round(n * 1.1), 1.7); });
      at(250, function () { stars(Math.round(110 * m)); });
      for (var j = 0; j < 12; j++) (function (j) { at(500 + j * 300 + rnd(0, 140), function () { rocket(rnd(W * .08, W * .92), rnd(H * .1, H * .5), Math.round(rnd(60, 96) * m)); }); })(j);
      at(900, function () { rain(Math.round(300 * m), 3000); });
      at(2300, function () { cannon(L, T, -1, n, 1.05); cannon(R, T, 1, n, 1.05); stars(Math.round(80 * m)); });
    }
    function star(s) { x.beginPath(); for (var i = 0; i < 10; i++) { var rr = i % 2 ? s * .42 : s, a = -1.5708 + i * .6283; x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } x.closePath(); x.fill(); }
    var last = 0;
    function f(ts) {
      if (!t0) { t0 = ts; last = ts; } var e = ts - t0, dt = Math.min(40, ts - last), k = dt / 16.7; last = ts; refit();
      for (var i = Q.length - 1; i >= 0; i--) if (Q[i].t <= e) { var q = Q.splice(i, 1)[0]; q.fn(); }
      x.clearRect(0, 0, W, H);
      for (var j = P.length - 1; j >= 0; j--) {
        var p = P[j]; p.age += dt;
        if (p.age >= p.life || p.y > H + 30) { P.splice(j, 1); if (p.done && p.age >= p.life) p.done(p); continue; }
        p.vx *= Math.pow(p.dr, k); p.vy = p.vy * Math.pow(p.dr, k) + p.g * k; p.x += (p.vx + (p.w ? Math.sin(p.wob += .1 * k) * p.w : 0)) * k; p.y += p.vy * k; if (p.vr) p.rot += p.vr * k;
        var lf = 1 - p.age / p.life, al = lf < .28 ? lf / .28 : 1;
        x.save(); x.fillStyle = p.c;
        if (p.k === 3) { x.globalAlpha = al * .28; x.beginPath(); x.arc(p.x, p.y, p.s * 2.2, 0, 6.28); x.fill(); x.globalAlpha = al; x.beginPath(); x.arc(p.x, p.y, p.s * (.5 + lf * .5), 0, 6.28); x.fill();
          x.globalAlpha = al * .5; x.strokeStyle = p.c; x.lineWidth = p.s * .7; x.lineCap = 'round'; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(p.x - p.vx * 3.2, p.y - p.vy * 3.2); x.stroke(); }
        else if (p.k === 5) { x.globalAlpha = lf * .45; x.beginPath(); x.arc(p.x, p.y, p.s * (1.4 - lf), 0, 6.28); x.fill(); }
        else if (p.k === 6) { x.globalAlpha = .9; x.beginPath(); x.arc(p.x, p.y, p.s, 0, 6.28); x.fill(); x.globalAlpha = .35; x.strokeStyle = p.c; x.lineWidth = 2.4; x.lineCap = 'round'; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(p.x - p.vx * 5, p.y - p.vy * 5); x.stroke(); }
        else { x.globalAlpha = al; x.translate(p.x, p.y); x.rotate(p.rot);
          if (p.k === 1) { x.beginPath(); x.arc(0, 0, p.s / 2.4, 0, 6.28); x.fill(); }
          else if (p.k === 2) { x.globalAlpha = al * (.55 + .45 * Math.sin(p.tw += .22 * k)); star(p.s / 1.6); }
          else if (p.k === 4) { x.fillRect(-p.s * 1.3, -p.s / 7, p.s * 2.6, p.s / 3.5 * (0.5 + Math.abs(Math.cos(p.rot * 2)))); }
          else { x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2 * (0.4 + Math.abs(Math.cos(p.rot)))); } }
        x.restore();
      }
      if ((P.length || Q.length) && e < END) requestAnimationFrame(f); else { c.remove(); if (fxCanvas === c) fxCanvas = null; }
    }
    requestAnimationFrame(f);
  }
  window.dparkFx = burst;   /* 테마 메뉴에서 축포를 고르면 바로 한 번 보여 줌 */
})();

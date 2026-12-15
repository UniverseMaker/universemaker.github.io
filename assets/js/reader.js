/* R8 읽기(R7 reader.js 기반) 읽기 지면·책 목차 — 진행 막대, 글 안 차례, 읽기 설정, 이어 읽기, ←/→ 이전·다음 (의존성 없음) */
(function () {
  'use strict';
  var doc = document, root = doc.documentElement;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function $(s, c) { return (c || doc).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || doc).querySelectorAll(s)); }
  function load(k, d) { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  var main = $('main.rd');
  var EN = (root.getAttribute('lang') || '').slice(0, 2) === 'en';
  var RES = EN ? 'r8-resume-en' : 'r8-resume'; /* 영문판은 이어 읽기 기록을 따로 둠 */
  var L = EN ? { cont: 'Continue · ', zoom: 'View figure larger', at: 'You were at ', resume: 'Resume', dismiss: 'Dismiss' } : { cont: '이어 읽기 · ', zoom: '그림 크게 보기', at: '읽던 곳 ', resume: '이어 읽기', dismiss: '안내 닫기' };

  /* ---------- 책(인공지능) 목차 페이지: 이어 읽기 — 책 장(main.rd[data-book])에서 기록한 위치만 씀(목록 글 읽기 기록과 따로) ---------- */
  var BRES = RES + '-book';
  var bkRes = $('#bkResume');
  if (bkRes) {
    var r0 = load(BRES, null);
    if (r0 && r0.href) bkRes.innerHTML = '<a class="btn ghost" href="' + r0.href.replace(/"/g, '') + '">' + L.cont + String(r0.chapter || '').replace(/</g, '') + ' (' + Math.round((r0.pct || 0) * 100) + '%)</a>';
  }
  if (!main) return;

  /* ---------- 그림 크게 보기: 본문 그림에 확대 버튼 속성을 붙임(app.js 펼침 패널이 이어받음) ---------- */
  $$('.rd-doc figure img, .rd-doc .wd-wrap img, .rd-doc .blog-fig img').forEach(function (im) {
    if (im.closest('a, button, [data-fig]') || im.closest('.read-next, .author-card, .rel-list')) return;
    var src = im.getAttribute('src') || ''; if (!src || /^data:/.test(src)) return;
    var fig = im.closest('figure'), cap = fig && fig.querySelector('figcaption');
    var host = im;
    host.setAttribute('data-fig', src);
    host.setAttribute('data-cap', cap ? cap.textContent.replace(/\s+/g, ' ').trim() : (im.getAttribute('alt') || ''));
    host.setAttribute('role', 'button'); host.setAttribute('tabindex', '0');
    host.setAttribute('aria-label', L.zoom + (im.alt ? ': ' + im.alt : ''));
    host.classList.add('rd-zoom');
    host.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); host.click(); } });
  });

  /* 인공지능 책 장: 원고 인라인 SVG 그림도 크게 보기(복제해서 보여 줌 — 원고 SVG 자체는 그대로) */
  $$('.rd-doc .ai-doc figure.fig > svg').forEach(function (sv) {
    var fig = sv.closest('figure'), cap = fig && fig.querySelector('figcaption');
    var t = cap ? cap.textContent.replace(/\s+/g, ' ').trim() : '';
    sv.setAttribute('data-fig', 'svg'); sv.setAttribute('data-cap', t);
    sv.setAttribute('role', 'button'); sv.setAttribute('tabindex', '0');
    sv.setAttribute('aria-label', L.zoom + (t ? ': ' + t.slice(0, 80) : ''));
    sv.classList.add('rd-zoom');
    sv.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target === sv) { e.preventDefault(); sv.dispatchEvent(new MouseEvent('click', { bubbles: true })); } });
  });

  /* ---------- 코드 상자: 위 막대 오른쪽 복사 버튼 ---------- */
  $$('.rd-doc pre').forEach(function (pre) {
    if (pre.closest('.code-box')) return;
    var T = EN ? ['Code', 'Copy', 'Copied', 'Copy failed'] : ['코드', '복사', '복사됨', '복사 안 됨'];
    var IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
    var A = IC + '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>', B = IC + '<path d="M4 12.5l5 5L20 6.5"/></svg>';
    var box = doc.createElement('div'), bar = doc.createElement('div'), b = doc.createElement('button'), tm;
    box.className = 'code-box'; bar.className = 'code-bar'; bar.innerHTML = '<span>' + T[0] + '</span>';
    b.type = 'button'; b.className = 'code-copy'; b.setAttribute('aria-live', 'polite');
    function face(ic, t) { b.innerHTML = ic + '<span>' + t + '</span>'; }
    function done(ok) { face(ok ? B : A, ok ? T[2] : T[3]); b.classList.toggle('ok', ok); clearTimeout(tm); tm = setTimeout(function () { face(A, T[1]); b.classList.remove('ok'); }, 1800); }
    function old(t) { var a = doc.createElement('textarea'), ok = false; a.value = t; a.style.cssText = 'position:fixed;top:0;opacity:0'; doc.body.appendChild(a); a.select(); try { ok = doc.execCommand('copy'); } catch (e) {} a.remove(); b.focus({ preventScroll: true }); done(ok); }
    face(A, T[1]);
    b.addEventListener('click', function () {
      var t = pre.textContent.replace(/\n+$/, '');
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(function () { done(true); }, function () { old(t); }); else old(t);
    });
    bar.appendChild(b); pre.parentNode.insertBefore(box, pre); box.appendChild(bar); box.appendChild(pre);
  });

  /* ---------- 읽기 설정 ---------- */
  var KEYS = ['size', 'lh', 'font', 'paper', 'width'], DEF = { size: '3', lh: 'normal', font: 'serif', paper: 'white', width: 'normal' };
  var st = load('r8-reader', {});
  function apply() {
    KEYS.forEach(function (k) { var v = st[k] || DEF[k]; root.setAttribute('data-rd-' + k, v); });
    if ((st.paper || DEF.paper) === 'dark') root.setAttribute('data-theme', 'dark');
    else if (root.getAttribute('data-theme') === 'dark' && st._darkFromPaper) root.removeAttribute('data-theme');
    $$('.rd-seg').forEach(function (g) {
      var k = g.getAttribute('data-rd'), v = st[k] || DEF[k];
      $$('button', g).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === v)); });
    });
  }
  apply();
  var prBtn = $('#rdPrint'); if (prBtn) prBtn.addEventListener('click', function () { window.print(); });
  var panel = $('#rdPanel'), setBtn = $('#rdSetBtn');
  function openPanel(o) {
    if (!panel) return;
    panel.hidden = !o; if (setBtn) setBtn.setAttribute('aria-expanded', String(o));
    if (o) { var f = $('.rd-seg button[aria-pressed="true"]', panel); if (f) f.focus(); } else if (setBtn) setBtn.focus();
  }
  if (setBtn) setBtn.addEventListener('click', function () { openPanel(panel.hidden); });
  $$('[data-rd-close]').forEach(function (b) { b.addEventListener('click', function () { openPanel(false); }); });
  $$('.rd-seg').forEach(function (g) {
    var k = g.getAttribute('data-rd');
    $$('button', g).forEach(function (b) {
      b.addEventListener('click', function () {
        st[k] = b.getAttribute('data-v');
        if (k === 'paper') st._darkFromPaper = st[k] === 'dark';
        save('r8-reader', st); apply();
      });
    });
  });
  doc.addEventListener('click', function (e) { if (panel && !panel.hidden && !panel.contains(e.target) && e.target !== setBtn && !(setBtn && setBtn.contains(e.target))) openPanel(false); });

  /* ---------- 이 장의 차례: 본문 장 제목으로 만든다 ---------- */
  var toc = $('#rdToc'), tocOl = toc && $('ol', toc), tocBtn = $('#rdTocBtn');
  var heads = $$('.rd-doc .prose > h2, .rd-doc .wd-h4, .rd-doc .ai-doc .blk-section > h2, .rd-doc .ai-doc .blk-section > .sec-head > h2');
  heads.forEach(function (h, i) {
    if (!h.id) h.id = 'ch-' + (i + 1);
    var label = h.previousElementSibling && h.previousElementSibling.classList.contains('chapter-label') ? h.previousElementSibling.textContent.trim() : '';
    var hc = h.cloneNode(true); $$('.lvl', hc).forEach(function (x) { x.parentNode.removeChild(x); }); /* 원고 수준 배지(초급·중급…)는 차례 글자에서 뺌 */
    var li = doc.createElement('li');
    li.innerHTML = '<a href="#' + h.id + '">' + (label ? '<small>' + label.replace(/</g, '&lt;') + '</small>' : '') + hc.textContent.trim().replace(/</g, '&lt;') + '</a>';
    tocOl.appendChild(li);
  });
  if (!heads.length && toc) { toc.classList.add('is-empty'); if (tocBtn) tocBtn.hidden = true; }
  function sheet(o) { if (!toc) return; toc.classList.toggle('is-open', o); if (tocBtn) tocBtn.setAttribute('aria-expanded', String(o)); }
  if (tocBtn) tocBtn.addEventListener('click', function () { sheet(!toc.classList.contains('is-open')); });
  if (toc) $$('a', toc).forEach(function (a) { a.addEventListener('click', function () { sheet(false); }); });
  if ('IntersectionObserver' in window && heads.length) {
    var links = {}; $$('a[href^="#"]', toc).forEach(function (a) { links[a.getAttribute('href').slice(1)] = a; });
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { $$('a.is-on', toc).forEach(function (a) { a.classList.remove('is-on'); a.removeAttribute('aria-current'); }); var a = links[e.target.id]; if (a) { a.classList.add('is-on'); a.setAttribute('aria-current', 'location'); } } });
    }, { rootMargin: '-15% 0px -75% 0px' });
    heads.forEach(function (h) { io.observe(h); });
  }

  /* ---------- 진행 막대 + 읽던 위치 기억 ---------- */
  var bar = $('#rdProgress'), docEl = $('.rd-doc'), tm = 0;
  function pct() { var r = docEl.getBoundingClientRect(), tot = r.height - window.innerHeight * 0.7; return Math.min(1, Math.max(0, -r.top / Math.max(1, tot))); }
  function onScroll() {
    var p = pct(); if (bar) bar.style.width = (p * 100).toFixed(1) + '%';
    clearTimeout(tm); tm = setTimeout(function () {
      if (p > 0.03) {
        var rec = { href: location.pathname.replace(/^.*\/(articles|works|notices|ai)\//, '$1/'), chapter: main.getAttribute('data-chapter'), title: main.getAttribute('data-title'), pct: p, y: window.scrollY };
        save(RES, rec);
        if (main.hasAttribute('data-book')) save(BRES, rec); /* 책 목차의 '이어 읽기'는 책 장에서만 */
      }
    }, 600);
  }
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
  /* 같은 장에 다시 오면 이어 읽기 안내 */
  var prevRes = load(RES, null), here = location.pathname.replace(/^.*\/(articles|works|notices|ai)\//, '$1/');
  var resume = $('#rdResume');
  if (resume && prevRes && prevRes.href === here && prevRes.pct > 0.06 && prevRes.pct < 0.96 && !location.hash) {
    resume.innerHTML = '<span>' + L.at + Math.round(prevRes.pct * 100) + '%</span><button type="button" class="rd-btn" id="rdGo">' + L.resume + '</button><button type="button" class="rd-x" aria-label="' + L.dismiss + '">✕</button>';
    resume.hidden = false;
    $('#rdGo', resume).addEventListener('click', function () { window.scrollTo({ top: prevRes.y, behavior: reduce ? 'auto' : 'smooth' }); resume.hidden = true; });
    $('.rd-x', resume).addEventListener('click', function () { resume.hidden = true; });
    setTimeout(function () { resume.hidden = true; }, 12000);
  }
  /* 책 목차에서 쓰도록 페이지 주소 형태를 맞춤(book.html 기준 상대 경로) */

  /* ---------- 좁은 화면 표: 머리글을 칸마다 붙여 세로로 읽게(원문 표는 그대로, 표시만 바꿈) ---------- */
  $$('.rd-doc table').forEach(function (t) {
    var hr = t.tHead && t.tHead.rows[0] ? t.tHead.rows[0] : (t.rows[0] && t.rows[0].querySelector('th') && !t.rows[0].querySelector('td') ? t.rows[0] : null);
    if (!hr || hr.cells.length < 3) return;
    var labels = Array.prototype.map.call(hr.cells, function (c) { return c.textContent.replace(/\s+/g, ' ').trim(); });
    var ok = true;
    Array.prototype.forEach.call(t.rows, function (r) { if (r === hr) return; if (r.cells.length !== labels.length) ok = false; });
    if (!ok) return;
    Array.prototype.forEach.call(t.rows, function (r) { if (r === hr) { r.classList.add('tbl-hr'); return; } Array.prototype.forEach.call(r.cells, function (c, i) { c.setAttribute('data-label', labels[i]); }); });
    t.classList.add('tbl-stack');
  });

  /* ---------- 짧은 마지막 줄 방지: 마지막 줄이 3자 이하면 마지막 두 어절을 붙여 함께 내림(표시만 — 원문 글자·순서 그대로) ---------- */
  var GLUE_SEL = '.rd-doc p, .rd-doc li, .rd-doc figcaption, .rd-doc blockquote';
  function lineBoxes(e) {
    var r = doc.createRange(); r.selectNodeContents(e);
    var L = [];
    Array.prototype.forEach.call(r.getClientRects(), function (x) {
      if (x.width < 0.5) return;
      var k = Math.round(x.bottom), l = null;
      for (var i = 0; i < L.length; i++) if (Math.abs(L[i].k - k) < 6) { l = L[i]; break; }
      if (l) { l.l = Math.min(l.l, x.left); l.r = Math.max(l.r, x.right); } else L.push({ k: k, l: x.left, r: x.right });
    });
    L.sort(function (a, b) { return a.k - b.k; });
    return L;
  }
  function unwrapGlue(sp) { var p = sp.parentNode; if (!p) return; while (sp.firstChild) p.insertBefore(sp.firstChild, sp); p.removeChild(sp); p.normalize(); }
  function glueAll() {
    $$('.rd-doc span.rd-glue').forEach(unwrapGlue);
    $$(GLUE_SEL).forEach(function (e) {
      if (!e.offsetParent || (e.closest && e.closest('pre, table, .tbl, .rd-pager, .rd-panel, .rd-resume, .ai-doc')) || e.querySelector('p, li')) return;
      var L = lineBoxes(e); if (L.length < 2) return;
      var fs = parseFloat(getComputedStyle(e).fontSize) || 16, last = L[L.length - 1];
      if ((last.r - last.l) / fs > 3.2) return;
      var tw = doc.createTreeWalker(e, NodeFilter.SHOW_TEXT, null), t, lt = null;
      while ((t = tw.nextNode())) if (t.nodeValue.trim()) lt = t;
      if (!lt || (lt.parentNode.closest && lt.parentNode.closest('a, code'))) return;
      var v = lt.nodeValue, end = v.replace(/\s+$/, '').length, cw = e.getBoundingClientRect().width;
      /* 마지막 두 어절 → 부족하면 세 어절까지 묶어 봄. 효과 없거나 앞줄에 구멍이 생기면 되돌림 */
      for (var nw = 2; nw <= 3; nw++) {
        var st = end, ok = true;
        for (var q = 0; q < nw - 1; q++) { var k = v.lastIndexOf(' ', st - 1); if (k <= 0) { ok = false; break; } st = k; }
        if (!ok) return;
        var k2 = v.lastIndexOf(' ', st - 1), start = k2 >= 0 ? k2 + 1 : 0;
        var mid = lt.splitText(start); mid.splitText(end - start);
        var g = doc.createElement('span'); g.className = 'rd-glue'; mid.parentNode.insertBefore(g, mid); g.appendChild(mid);
        var L2 = lineBoxes(e), l2 = L2[L2.length - 1], pv = L2[L2.length - 2];
        var good = g.getBoundingClientRect().width <= cw * 0.9 && (l2.r - l2.l) / fs > 3.2 && !(pv && L2.length > 2 && (pv.r - pv.l) < cw * 0.72);
        if (good) return;
        unwrapGlue(g);
        tw = doc.createTreeWalker(e, NodeFilter.SHOW_TEXT, null); lt = null; while ((t = tw.nextNode())) if (t.nodeValue.trim()) lt = t;
        if (!lt) return; v = lt.nodeValue; end = v.replace(/\s+$/, '').length;
      }
    });
  }
  var glueT = 0;
  function scheduleGlue() { clearTimeout(glueT); glueT = setTimeout(glueAll, 120); }
  if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(scheduleGlue); else scheduleGlue();
  window.addEventListener('load', scheduleGlue);
  window.addEventListener('resize', scheduleGlue);
  $$('.rd-seg button').forEach(function (b) { b.addEventListener('click', scheduleGlue); });

  /* ---------- 키보드: ←/→ 장 이동, Esc 닫기 ---------- */
  doc.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { if (panel && !panel.hidden) openPanel(false); if (toc && toc.classList.contains('is-open')) sheet(false); return; }
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    var t = e.target, tag = t && t.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
    if (t && t.closest && (t.closest('.aia') || t.closest('[role="tablist"]'))) return;
    if (root.classList.contains('r8lb-lock')) return;
    var rel = e.key === 'ArrowLeft' ? 'prev' : (e.key === 'ArrowRight' ? 'next' : '');
    if (!rel) return;
    var l = $('link[rel="' + rel + '"]'); if (l) { e.preventDefault(); location.href = l.getAttribute('href'); }
  });
})();

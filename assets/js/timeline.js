/* D. PARK Journal — Timeline (timeline.html · en/timeline.html)
   classic script, 외부 라이브러리 없음.

   1) 템플릿(itemHTML·listsHTML·summaryText·yearHTML)과 UI 문구(L)를 window.DPTimelineTpl 로 내보낸다.
      tools/build-timeline.mjs 가 이 파일을 node:vm 으로 읽어 baked HTML 을 만들 때 같은 함수를 쓴다
      → 화면 마크업의 출처는 이 파일 하나다(빌드본·런타임 재렌더가 같은 모양).
   2) 브라우저에서는 baked DOM 위에 상호작용만 붙인다:
      핵심/전체 보기(전체는 assets/data/timeline-<lang>.json 을 처음 누를 때 1회 fetch),
      유형 필터, 분야 레인 강조, 연도 접기·펼치기, 스크롤 연동 연도·월 표시, 항목↔개요 표식 연동,
      해시 딥링크(#y=2024 · #type=paper · #lane=kg · #view=all · #item=<id>, & 로 조합).
   데이터가 없거나 fetch 가 실패해도 baked 핵심 항목은 그대로 보인다. */
(function (G) {
  'use strict';

  var MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var TYPE_ORDER = { paper: 0, patent: 1, sw: 2, project: 3, portfolio: 4, article: 5, activity: 6 };
  var TYPES = ['paper', 'patent', 'sw', 'project', 'article', 'portfolio', 'activity'];

  var L = {
    ko: {
      types: { paper: '논문', patent: '특허', sw: 'SW', project: '연구 과제', article: '기고', portfolio: '포트폴리오', activity: '활동' },
      mix: [['paper', '논문'], ['patent,sw', '특허·SW'], ['project', '과제 착수'], ['article', '기고'], ['portfolio', '포트폴리오'], ['activity', '활동']],
      chips: [['all', '전체'], ['paper', '논문'], ['patent,sw', '특허·SW'], ['project', '과제'], ['article', '기고'], ['portfolio', '포트폴리오'], ['activity', '활동']],
      monthUnknown: '월 미상',
      dateUnknown: '연도 미상',
      subYearOnly: '월 미상 — 연도만 확인된 기록',
      noLane: '공통',
      ongoing: '진행 중',
      yCount: '핵심 {k}건 · 전체 {t}건',
      yCountLive: '표시 {v}건 · 전체 {t}건',
      emptyKey: '핵심으로 고른 기록이 없습니다. 전체 보기에서 {t}건을 볼 수 있습니다.',
      emptyFilter: '선택한 조건에 맞는 기록이 없습니다.',
      loading: '전체 기록을 불러오는 중입니다…',
      loadFail: '전체 기록을 불러오지 못했습니다. 핵심 보기로 돌아갑니다.',
      shown: '{v}건 표시 중 ({view})',
      viewKey: '핵심',
      viewAll: '전체',
      expandAll: '모두 펼치기',
      collapseAll: '모두 접기',
      ctlOpen: '보기·필터',
      ctlClose: '필터 닫기',
      day: function (m, d, d2) { return m + '월 ' + d + (d2 ? '–' + d2 : '') + '일'; },
      month: function (m) { return m + '월'; }
    },
    en: {
      types: { paper: 'Paper', patent: 'Patent', sw: 'Software', project: 'Project', article: 'Writing', portfolio: 'Portfolio', activity: 'Activity' },
      mix: [['paper', 'Papers'], ['patent,sw', 'Patents & SW'], ['project', 'Projects started'], ['article', 'Writing'], ['portfolio', 'Portfolio'], ['activity', 'Activity']],
      chips: [['all', 'All'], ['paper', 'Papers'], ['patent,sw', 'Patents & SW'], ['project', 'Projects'], ['article', 'Writing'], ['portfolio', 'Portfolio'], ['activity', 'Activity']],
      monthUnknown: 'Month unknown',
      dateUnknown: 'Date unknown',
      subYearOnly: 'Month unknown — only the year is on record',
      noLane: 'General',
      ongoing: 'Ongoing',
      yCount: '{k} highlights · {t} total',
      yCountLive: '{v} shown · {t} total',
      emptyKey: 'No highlights this year. Switch to All to see {t} entries.',
      emptyFilter: 'No entries match the current filter.',
      loading: 'Loading every entry…',
      loadFail: 'Could not load the full list. Showing highlights instead.',
      shown: '{v} entries shown ({view})',
      viewKey: 'Highlights',
      viewAll: 'All',
      expandAll: 'Expand all',
      collapseAll: 'Collapse all',
      ctlOpen: 'View & filter',
      ctlClose: 'Close filters',
      day: function (m, d, d2) { return MONTHS_EN[m - 1] + ' ' + d + (d2 ? '–' + d2 : ''); },
      month: function (m) { return MONTHS_EN[m - 1]; }
    }
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function tpl(s, m) { return String(s).replace(/\{(\w+)\}/g, function (_, k) { return m[k] != null ? m[k] : ''; }); }

  /* 날짜 칸 문구 — 정밀도(prec)에 따라 일·월·월 미상·연도 미상 */
  function dateCol(it, lang) {
    var T = L[lang];
    if (!it.date || it.prec === 'unknown') return T.dateUnknown;
    if (it.prec === 'year') return T.monthUnknown;
    var p = it.date.split('-');
    var m = parseInt(p[1], 10);
    if (it.prec === 'month') return T.month(m);
    return T.day(m, parseInt(p[2], 10), it.d2 || 0);
  }

  function cmp(a, b) {
    var da = a.date || '', db = b.date || '';
    if (da !== db) return da < db ? 1 : -1;
    if (TYPE_ORDER[a.type] !== TYPE_ORDER[b.type]) return TYPE_ORDER[a.type] - TYPE_ORDER[b.type];
    return a.title < b.title ? -1 : a.title > b.title ? 1 : 0;
  }

  function itemHTML(it, ctx) {
    var T = L[ctx.lang];
    var lane = it.lane ? ctx.lanes[it.lane] : T.noLane;
    var tag = it.date ? 'time' : 'span';
    var h = '<li class="tl-item" id="i-' + esc(it.id) + '" data-id="' + esc(it.id) + '" data-type="' + it.type +
      '" data-lane="' + (it.lane || 'none') + '" data-key="' + (it.key ? 1 : 0) + '" data-date="' + esc(it.date || '') +
      '" data-prec="' + it.prec + '"' + (it.end ? ' data-end="' + esc(it.end) + '"' : '') + '>';
    h += '<' + tag + ' class="tl-date"' + (it.date ? ' datetime="' + esc(it.date) + '"' : '') + '>' + esc(dateCol(it, ctx.lang)) + '</' + tag + '>';
    h += '<span class="tl-glyph" aria-hidden="true"></span>';
    h += '<div class="tl-body"><p class="tl-kind"><span class="tl-type">' + esc(T.types[it.type]) + '</span>';
    if (it.badge) h += '<span class="tl-badge">' + esc(it.badge) + '</span>';
    if (it.award) h += '<span class="tl-badge tl-award">' + esc(it.award) + '</span>';
    h += '<span class="tl-lane">' + esc(lane) + '</span></p>';
    h += '<h3 class="tl-title"><a href="' + esc(it.url) + '">' + esc(it.title) + '</a></h3>';
    if (it.meta) h += '<p class="tl-meta">' + esc(it.meta) + '</p>';
    h += '</div></li>';
    return h;
  }

  /* 한 해의 목록: 일·월까지 확인된 기록 → "월 미상" 소제목 → 연도만 있는 기록 (연도 미상 구역은 한 목록) */
  function listsHTML(items, ctx) {
    var T = L[ctx.lang];
    var a = items.slice().sort(cmp);
    var dated = a.filter(function (x) { return x.prec === 'day' || x.prec === 'month'; });
    var yo = a.filter(function (x) { return x.prec === 'year'; });
    var un = a.filter(function (x) { return x.prec === 'unknown'; });
    var row = function (x) { return itemHTML(x, ctx); };
    var h = '';
    if (dated.length) h += '<ol class="tl-list">' + dated.map(row).join('') + '</ol>';
    if (yo.length) h += '<p class="tl-sub">' + esc(T.subYearOnly) + '</p><ol class="tl-list tl-list-yo">' + yo.map(row).join('') + '</ol>';
    if (un.length) h += '<ol class="tl-list">' + un.map(row).join('') + '</ol>';
    return h;
  }

  function summaryText(items, lang) {
    var T = L[lang], out = [];
    T.mix.forEach(function (g) {
      var ks = g[0].split(','), n = items.filter(function (x) { return ks.indexOf(x.type) >= 0; }).length;
      if (n) out.push(g[1] + ' ' + n);
    });
    return out.join(' · ');
  }

  /* 연도 구역 — allItems: 그 해 전체, shown: baked 로 넣을 항목(핵심) */
  function yearHTML(key, allItems, shown, ctx, open) {
    var T = L[ctx.lang];
    var label = key === 'unknown' ? T.dateUnknown : key;
    var k = allItems.filter(function (x) { return x.key; }).length;
    var h = '<details class="tl-year" id="y' + key + '" data-year="' + key + '" data-total="' + allItems.length + '" data-keyn="' + k + '"' + (open ? ' open' : '') + '>';
    h += '<summary class="tl-ysum"><h2 class="tl-yr">' + esc(label) + '</h2><span class="tl-ystat"><span class="tl-ycount">' +
      esc(tpl(T.yCount, { k: k, t: allItems.length })) + '</span><span class="tl-ymix">' + esc(summaryText(allItems, ctx.lang)) +
      '</span></span><span class="tl-chev" aria-hidden="true"></span></summary>';
    h += '<div class="tl-ybody"><div class="tl-lists">' + listsHTML(shown, ctx) + '</div>';
    h += '<p class="tl-empty"' + (shown.length ? ' hidden' : '') + '>' + esc(tpl(T.emptyKey, { t: allItems.length })) + '</p></div></details>';
    return h;
  }

  G.DPTimelineTpl = { L: L, TYPES: TYPES, esc: esc, tpl: tpl, dateCol: dateCol, cmp: cmp, itemHTML: itemHTML, listsHTML: listsHTML, summaryText: summaryText, yearHTML: yearHTML };

  /* ======================= 브라우저 런타임 ======================= */
  if (typeof document === 'undefined' || !document || !document.getElementById) return;
  var root = document.getElementById('timeline');
  if (!root) return;

  var lang = root.getAttribute('data-lang') === 'en' ? 'en' : 'ko';
  var T = L[lang];
  var reduce = !!(G.matchMedia && G.matchMedia('(prefers-reduced-motion: reduce)').matches);
  function $(s, c) { return (c || document).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); }

  var body = $('.tl-body-col', root);
  var years = $$('.tl-year', root);
  var controls = $('#tlControls');
  var statusEl = $('#tlStatus');
  var cYear = $('#tlCYear'), cMonth = $('#tlCMonth'), cSum = $('#tlCSum');
  var pill = $('#tlPill');
  var foldBtn = $('#tlFold');
  var ctlToggle = $('#tlCtlToggle');
  var data = null, loading = null;
  var LANES = {};
  $$('[data-lane-id]', root).forEach(function (el) { LANES[el.getAttribute('data-lane-id')] = el.getAttribute('data-lane-label'); });

  var state = { view: 'key', types: null, lane: null };

  root.classList.add('tl-js');
  $$('[data-js-only]', root).forEach(function (el) { el.hidden = false; });

  function setStatus(msg) { if (statusEl) statusEl.textContent = msg; }
  /* 'auto' 는 style.css 의 html{scroll-behavior:smooth} 를 따르므로 감속 모드에선 'instant' 를 명시한다 */
  function scrollBehavior() { return reduce ? 'instant' : 'smooth'; }
  function curYM() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2); }

  /* 진행 중 과제 표시 — 오늘 날짜 기준(빌드 시점에 굳히지 않는다) */
  function markOngoing(scope) {
    var now = curYM();
    $$('.tl-item[data-type="project"]', scope).forEach(function (li) {
      var s = (li.getAttribute('data-date') || '').slice(0, 7), e = li.getAttribute('data-end') || '';
      if (!s || !e || $('.tl-live', li)) return;
      if (s <= now && e >= now) {
        var b = document.createElement('span');
        b.className = 'tl-badge tl-live';
        b.textContent = T.ongoing;
        var lane = $('.tl-lane', li);
        lane.parentNode.insertBefore(b, lane);
      }
    });
  }

  /* 개요 차트의 '오늘' 선 */
  (function placeNow() {
    var chart = $('.tl-chart', root), now = $('.tl-now', root);
    if (!chart || !now) return;
    var y0 = +chart.getAttribute('data-y0'), ny = +chart.getAttribute('data-years'), d = new Date();
    var x = ((d.getFullYear() - y0) * 12 + d.getMonth() + 0.5) / (ny * 12) * 100;
    if (x > 0 && x < 100) now.style.left = x.toFixed(2) + '%';
  })();

  /* ---------- 전체 데이터(JSON) ---------- */
  function ensureFull() {
    if (data) return Promise.resolve(data);
    if (loading) return loading;
    var url = root.getAttribute('data-json');
    setStatus(T.loading);
    loading = fetch(url, { credentials: 'same-origin' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (j) {
      data = j;
      (j.lanes || []).forEach(function (l) { LANES[l.id] = l.label; });
      var ctx = { lang: lang, lanes: LANES };
      years.forEach(function (sec) {
        var key = sec.getAttribute('data-year');
        var items = j.items.filter(function (x) { return key === 'unknown' ? x.year == null : String(x.year) === key; });
        $('.tl-lists', sec).innerHTML = listsHTML(items, ctx);
      });
      markOngoing(root);
      return j;
    });
    loading.catch(function () { loading = null; });
    return loading;
  }

  /* ---------- 필터 적용 ---------- */
  function apply() {
    var visibleTotal = 0;
    years.forEach(function (sec) {
      var v = 0;
      $$('.tl-item', sec).forEach(function (li) {
        var show = (state.view === 'all' || li.getAttribute('data-key') === '1') &&
          (!state.types || state.types.indexOf(li.getAttribute('data-type')) >= 0);
        li.hidden = !show;
        li.classList.toggle('is-dim', !!state.lane && li.getAttribute('data-lane') !== state.lane);
        if (show) v++;
      });
      visibleTotal += v;
      var total = +sec.getAttribute('data-total');
      var cnt = $('.tl-ycount', sec);
      cnt.textContent = tpl(T.yCountLive, { v: v, t: total });
      var empty = $('.tl-empty', sec);
      empty.hidden = v > 0;
      if (!v) empty.textContent = (state.view === 'key' && !state.types) ? tpl(T.emptyKey, { t: total }) : T.emptyFilter;
      $$('.tl-sub', sec).forEach(function (sub) {
        var ol = sub.nextElementSibling;
        sub.hidden = !ol || !$$('.tl-item', ol).some(function (li) { return !li.hidden; });
      });
      $$('.tl-list', sec).forEach(function (ol) { ol.hidden = !$$('.tl-item', ol).some(function (li) { return !li.hidden; }); });
      sec.classList.toggle('is-empty', !v);
    });
    /* 개요 차트: 유형·레인에 맞지 않는 표식은 흐리게 */
    $$('.tl-mk, .tl-bar', root).forEach(function (m) {
      var t = m.getAttribute('data-type'), ln = m.getAttribute('data-lane');
      m.classList.toggle('is-dim', (!!state.types && state.types.indexOf(t) < 0) || (!!state.lane && ln !== state.lane));
    });
    $$('.tl-row', root).forEach(function (r) { r.classList.toggle('is-dim', !!state.lane && r.getAttribute('data-lane') !== state.lane); });
    /* 컨트롤 상태 */
    $$('[data-view]', controls).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-view') === state.view)); });
    var tkey = state.types ? state.types.join(',') : 'all';
    $$('[data-tf]', controls).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-tf') === tkey)); });
    $$('[data-lf]', controls).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-lf') === state.lane)); });
    setStatus(tpl(T.shown, { v: visibleTotal, view: state.view === 'all' ? T.viewAll : T.viewKey }));
    updateFold();
    onScroll();
  }

  function updateFold() {
    if (!foldBtn) return;
    var allOpen = years.every(function (s) { return s.open; });
    foldBtn.textContent = allOpen ? T.collapseAll : T.expandAll;
    foldBtn.setAttribute('aria-expanded', String(allOpen));
  }

  function syncHash(extra) {
    var parts = [];
    if (state.view === 'all') parts.push('view=all');
    if (state.types) parts.push('type=' + state.types.join(','));
    if (state.lane) parts.push('lane=' + state.lane);
    if (extra) parts.push(extra);
    var url = location.pathname + location.search + (parts.length ? '#' + parts.join('&') : '');
    try { history.replaceState(null, '', url); } catch (e) { /* file:// 등 */ }
  }

  function setView(v) {
    if (v === 'all') {
      return ensureFull().then(function () { state.view = 'all'; apply(); }, function () {
        state.view = 'key'; apply(); setStatus(T.loadFail);
      });
    }
    state.view = 'key';
    apply();
    return Promise.resolve();
  }

  /* 유형 필터를 고르면 맞는 기록이 있는 해만 펼친다(접힌 채로 0건을 찾지 않게) */
  function openMatchingYears() {
    if (!state.types) return;
    years.forEach(function (sec) { sec.open = !sec.classList.contains('is-empty'); });
    updateFold();
  }

  function openYear(key, scroll) {
    var sec = document.getElementById('y' + key);
    if (!sec) return;
    sec.open = true;
    updateFold();
    if (scroll) sec.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
  }

  function goItem(id) {
    var li = document.getElementById('i-' + id);
    var p = li ? Promise.resolve() : ensureFull();
    return p.then(function () {
      li = document.getElementById('i-' + id);
      if (!li) return;
      if (li.getAttribute('data-key') !== '1' && state.view !== 'all') state.view = 'all';
      if (state.types && state.types.indexOf(li.getAttribute('data-type')) < 0) state.types = null;
      apply();
      var sec = li.closest('.tl-year');
      if (sec) sec.open = true;
      updateFold();
      $$('.tl-item.is-target', root).forEach(function (x) { x.classList.remove('is-target'); });
      li.classList.add('is-target');
      li.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
      var a = $('.tl-title a', li);
      if (a) { try { a.focus({ preventScroll: true }); } catch (e) { a.focus(); } }
    }, function () { setStatus(T.loadFail); });
  }

  /* ---------- 해시 딥링크 ---------- */
  function parseHash() {
    var h = decodeURIComponent(location.hash.replace(/^#/, '')), o = {};
    if (!h) return o;
    var m = /^y(\d{4}|unknown)$/.exec(h);
    if (m) { o.y = m[1]; return o; }
    if (/^i-/.test(h)) { o.item = h.slice(2); return o; }
    h.split('&').forEach(function (kv) {
      var i = kv.indexOf('=');
      if (i > 0) o[kv.slice(0, i).toLowerCase()] = kv.slice(i + 1);
    });
    return o;
  }
  function fromHash() {
    var o = parseHash();
    var view = o.view === 'all' ? 'all' : 'key';
    var types = null;
    if (o.type && o.type !== 'all') {
      types = o.type.split(',').filter(function (t) { return TYPES.indexOf(t) >= 0; });
      if (!types.length) types = null;
    }
    var lane = o.lane && LANES[o.lane] ? o.lane : null;
    state.types = types; state.lane = lane;
    var p = setView(view);
    p.then(function () {
      if (types) openMatchingYears();
      if (o.item) return goItem(o.item);
      if (o.y) openYear(o.y, true);
      else if (o.view != null || o.type != null || o.lane != null) {
        /* 필터만 지정된 링크 — 목록 시작으로 */
        var tl = $('.tl-grid', root);
        if (tl) tl.scrollIntoView({ behavior: 'instant', block: 'start' });
      }
    });
  }

  /* ---------- 이벤트 ---------- */
  controls.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b || !controls.contains(b)) return;
    if (b.hasAttribute('data-view')) {
      setView(b.getAttribute('data-view')).then(function () { syncHash(); });
    } else if (b.hasAttribute('data-tf')) {
      var v = b.getAttribute('data-tf');
      state.types = v === 'all' ? null : v.split(',');
      apply();
      openMatchingYears();
      syncHash();
    } else if (b.hasAttribute('data-lf')) {
      var l = b.getAttribute('data-lf');
      state.lane = state.lane === l ? null : l;
      apply();
      syncHash();
    }
  });
  if (foldBtn) foldBtn.addEventListener('click', function () {
    var allOpen = years.every(function (s) { return s.open; });
    years.forEach(function (s) { s.open = !allOpen; });
    updateFold();
    onScroll();
  });
  years.forEach(function (s) { s.addEventListener('toggle', function () { updateFold(); onScroll(); }); });
  if (ctlToggle) ctlToggle.addEventListener('click', function () {
    var open = ctlToggle.getAttribute('aria-expanded') === 'true';
    ctlToggle.setAttribute('aria-expanded', String(!open));
    ctlToggle.textContent = open ? T.ctlOpen : T.ctlClose;
    controls.classList.toggle('is-open', !open);
  });

  /* 개요 차트 아래 연도 링크 */
  $$('.tl-years a[data-y]', root).forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      var y = a.getAttribute('data-y');
      openYear(y, true);
      syncHash('y=' + y);
    });
  });

  /* 항목 ↔ 개요 표식 연동 (마우스·키보드 포커스 모두) */
  function hot(li, on) {
    var id = li.getAttribute('data-id');
    $$('.tl-mk[data-id="' + id + '"], .tl-bar[data-id="' + id + '"]', root).forEach(function (m) { m.classList.toggle('is-hot', on); });
  }
  body.addEventListener('mouseover', function (e) { var li = e.target.closest('.tl-item'); if (li) hot(li, true); });
  body.addEventListener('mouseout', function (e) { var li = e.target.closest('.tl-item'); if (li && !li.contains(e.relatedTarget)) hot(li, false); });
  body.addEventListener('focusin', function (e) { var li = e.target.closest('.tl-item'); if (li) hot(li, true); });
  body.addEventListener('focusout', function (e) { var li = e.target.closest('.tl-item'); if (li) hot(li, false); });

  /* ---------- 스크롤 연동 연도·월 ---------- */
  var curKey = null;
  var yearLinks = $$('.tl-years a[data-y]', root);
  function setCounter(key, month, sum) {
    var label = key === 'unknown' ? T.dateUnknown : key;
    if (key !== curKey) {
      curKey = key;
      if (cYear) {
        cYear.textContent = label;
        if (!reduce) { cYear.classList.remove('flip'); void cYear.offsetWidth; cYear.classList.add('flip'); }
      }
      if (cSum) cSum.textContent = sum || '';
      yearLinks.forEach(function (a) { a.classList.toggle('is-cur', a.getAttribute('data-y') === key); });
    }
    if (cMonth) cMonth.textContent = month || '';
    if (pill) pill.textContent = label + (month ? ' · ' + month : '');
  }
  function onScroll() {
    var line = G.innerHeight * 0.35, best = null;
    for (var i = 0; i < years.length; i++) {
      var r = years[i].getBoundingClientRect();
      if (r.top <= line && r.bottom > line) { best = years[i]; break; }
    }
    if (!best && years.length) best = years[0].getBoundingClientRect().top > line ? years[0] : null;
    if (best) {
      var month = '';
      if (best.open) {
        var items = $$('.tl-item', best);
        for (var j = 0; j < items.length; j++) {
          if (items[j].hidden) continue;
          if (items[j].getBoundingClientRect().top <= line) month = $('.tl-date', items[j]).textContent; else break;
        }
      }
      setCounter(best.getAttribute('data-year'), month, $('.tl-ymix', best).textContent);
    }
    if (pill) {
      var br = body.getBoundingClientRect();
      pill.classList.toggle('is-on', br.top < G.innerHeight * 0.5 && br.bottom > G.innerHeight * 0.5);
    }
  }
  var ticking = false;
  G.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    G.requestAnimationFrame(function () { ticking = false; onScroll(); });
  }, { passive: true });
  G.addEventListener('resize', onScroll);
  G.addEventListener('hashchange', fromHash);

  markOngoing(root);
  apply();
  if (location.hash) fromHash();
})(typeof window !== 'undefined' ? window : this);

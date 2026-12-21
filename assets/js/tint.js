/* 색 테마와 축포 선택(2026-12-15)
   색 테마: 고른 적이 없으면 기본 안개(22). 랜덤(6)을 고르면 홈을 열 때만 새로 뽑고, 다른 쪽으로 옮겨 가면 홈에서 뽑힌 테마를 그대로 씀. 테마를 고르면 그것만 씀.
   축포: 홈 공지 상자에서 터지는 효과 6종과 랜덤. 기본은 대축제. 저장값 0~4 와 6(피날레)은 효과 번호, 5 는 랜덤(r8.js burst 와 같은 번호) */
(function () {
  var K = 'dpark-tint', C = 'dpark-tint-cur', F = 'dpark-fx', H = document.documentElement;
  var EN = (H.getAttribute('lang') || '').toLowerCase().indexOf('en') === 0;
  var me = document.currentScript, src = me ? me.getAttribute('src') || '' : '', depth = (src.match(/\.\.\//g) || []).length;
  var file = location.pathname.split('/').pop();
  var HOME = (file === '' || file === 'index.html') && depth === (EN ? 1 : 0);
  var N = EN ? ['Random', 'Default', 'Default sunset', 'Default ink', 'Default pine', 'Default mist', 'Default apricot', 'Champagne gold', 'Champagne gold v2', 'Champagne header', 'Section colours', 'Section sunset', 'Section aurora', 'Soft sunset', 'Soft aurora', 'Gradient', 'Colour bands', 'Warm paper', 'Paper sunset', 'Navy header', 'All navy', 'Navy sunset', 'Forest', 'Blossom', 'Ocean', 'Lavender', 'Newsprint', 'Sunset']
             : ['랜덤', '기본', '기본 노을', '기본 잉크', '기본 솔빛', '기본 안개', '기본 살구', '샴페인 골드', '샴페인 골드 v2', '샴페인 골드 머리', '구역 색', '구역 노을', '구역 오로라', '연한 노을', '연한 오로라', '그라데이션', '색 띠', '따뜻한 종이', '종이 노을', '남색 머리', '남색 원톤', '남색 노을', '숲', '벚꽃', '바다', '라벤더', '신문', '노을'];
  var X = EN ? ['Random', 'Side cannons', 'Fireworks', 'Confetti rain', 'Starlight', 'Grand festival', 'Finale']
             : ['랜덤', '양쪽 축포', '불꽃놀이', '꽃가루 비', '별빛', '대축제', '피날레'];
  var XI = ['🎲', '🎉', '🎆', '🎊', '✨', '🎇', '👑'], XV = [5, 0, 1, 2, 3, 4, 6];   /* 메뉴 순서 → 저장값 */
  var NV = [6, 0, 24, 20, 21, 22, 23, 25, 27, 26, 1, 16, 17, 18, 19, 2, 4, 3, 13, 5, 14, 15, 7, 8, 9, 10, 11, 12];   /* 테마 메뉴 순서 → 저장값. 6 은 랜덤 */
  var SUB = EN ? { 1: 'Default', 7: 'Champagne gold', 10: 'Section colours', 15: 'Other colours' } : { 1: '기본', 7: '샴페인 골드', 10: '구역 색', 15: '다른 색' };   /* 이 순서의 항목 앞에 묶음 제목 */
  var T = EN ? { btn: 'Theme', aria: 'Choose a colour theme and celebration effect', h1: 'Colour theme', h2: 'Celebration on the home page', tip: 'Random picks a new theme each time the home page loads.' }
             : { btn: '테마', aria: '색 테마와 축포 고르기', h1: '색 테마', h2: '홈 축포', tip: '랜덤은 홈을 열 때마다 테마가 바뀝니다.' };
  function get(s, k, max) { try { var v = s.getItem(k); return v === null || v === '' || isNaN(+v) ? null : Math.max(0, Math.min(max, +v)); } catch (e) { return null; } }
  function put(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function apply(v) { if (v > 0) H.setAttribute('data-tint', v); else H.removeAttribute('data-tint'); if ((v > 6 && v < 16) || v > 24) H.setAttribute('data-tintx', ''); else H.removeAttribute('data-tintx'); if (v === 1 || (v > 15 && v < 20)) H.setAttribute('data-tintsec', ''); else H.removeAttribute('data-tintsec'); if (v === 12 || v === 13 || (v >= 15 && v !== 25)) H.setAttribute('data-tinthead', ''); else H.removeAttribute('data-tinthead'); }
  /* 밝게·어둡게: 14·15(남색)는 어두운 화면이 기본. 남색을 직접 골랐으면 그때의 밝게·어둡게를 따로 기억해서 다른 테마의 설정을 건드리지 않음 */
  function navy(v) { return v === 14 || v === 15; }
  function modeKey() { return navy(sel) ? 'dpark-theme-navy' : 'dpark-theme'; }
  function mode() { var m = null; try { m = localStorage.getItem(modeKey()); } catch (e) {} return m === 'dark' || m === 'light' ? m : (navy(cur) ? 'dark' : null); }
  window.dparkMode = { key: modeKey, get: mode };
  function roll(not) { var v; do { v = NV[1 + Math.floor(Math.random() * (NV.length - 1))]; } while (v === not); return v; }
  var sel = get(localStorage, K, 27), cur, fx = get(localStorage, F, 6);   /* sel: 0~5, 7~27 고정. 6 은 랜덤, 없음은 22 기본 안개 */
  if (sel === null) sel = 27;   /* 고른 적이 없으면 샴페인 골드 v2 */
  if (fx === null) fx = 4;
  if (sel === 6) { cur = get(localStorage, C, 27); if (HOME || cur === null || cur === 6) { cur = roll(HOME ? cur : -1); put(C, cur); } }
  else cur = sel;
  apply(cur);
  if (mode()) H.setAttribute('data-theme', mode());   /* 머리에서 미리 정해 흰 화면이 번쩍이지 않게 */
  function build() {
    var tg = document.getElementById('themeToggle');
    if (!tg || document.querySelector('.tint-wrap')) return;
    var w = document.createElement('div'); w.className = 'tint-wrap';
    var b = document.createElement('button'); b.type = 'button'; b.className = 'tint-btn';
    b.setAttribute('aria-label', T.aria); b.setAttribute('aria-haspopup', 'true'); b.setAttribute('aria-expanded', 'false');
    b.innerHTML = '<i class="tint-dot" data-t="' + cur + '"></i><span class="tint-lb">' + T.btn + '</span>';
    var m = document.createElement('div'); m.className = 'tint-menu'; m.setAttribute('role', 'menu');
    function head(t) { var h = document.createElement('p'); h.className = 'tint-h'; h.textContent = t; m.appendChild(h); }
    function group(names, cls, picked, icon, on, sub) {
      var g = document.createElement('div'); g.className = cls;
      names.forEach(function (n, i) {
        if (sub && sub[i]) { var h = document.createElement('p'); h.className = 'tint-sub'; h.textContent = sub[i]; g.appendChild(h); }
        var x = document.createElement('button'); x.type = 'button'; x.setAttribute('role', 'menuitemradio'); x.setAttribute('aria-checked', String(i === picked));
        x.innerHTML = icon(i) + '<span>' + n + '</span>';
        x.onclick = function () { [].forEach.call(g.querySelectorAll('button'), function (y, k) { y.setAttribute('aria-checked', String(k === i)); }); on(i); };
        g.appendChild(x);
      });
      m.appendChild(g);
    }
    head(T.h1);
    group(N, 'tint-g tint-g1', NV.indexOf(sel), function (i) { return '<i class="tint-dot" data-t="' + NV[i] + '"></i>'; }, function (i) {
      i = NV[i]; sel = i; cur = i === 6 ? roll(cur) : i; apply(cur); put(K, i); if (i === 6) put(C, cur);
      if (navy(i)) put('dpark-theme-navy', 'dark');
      if (window.dparkSetMode) window.dparkSetMode(mode() || 'light');
      b.firstChild.setAttribute('data-t', cur);
    }, SUB);
    var tip = document.createElement('p'); tip.className = 'tint-tip'; tip.textContent = T.tip; m.appendChild(tip);
    head(T.h2);
    group(X, 'tint-g tint-g2', XV.indexOf(fx), function (i) { return '<i class="tint-ic" aria-hidden="true">' + XI[i] + '</i>'; }, function (i) {
      fx = XV[i]; put(F, fx);
      if (window.dparkFx) { shut(); window.dparkFx(fx); }
    });
    function shut() { w.classList.remove('open'); b.setAttribute('aria-expanded', 'false'); }
    b.onclick = function (e) { e.stopPropagation(); var o = w.classList.toggle('open'); b.setAttribute('aria-expanded', String(o)); };
    document.addEventListener('click', function (e) { if (!w.contains(e.target)) shut(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') shut(); });
    w.appendChild(b); w.appendChild(m);
    tg.parentNode.insertBefore(w, tg);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();

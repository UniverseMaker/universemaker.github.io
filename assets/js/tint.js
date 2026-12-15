/* 색 테마와 축포 선택(2026-12-15)
   색 테마: 기본은 랜덤. 랜덤일 때는 홈을 열 때만 새로 뽑고, 다른 쪽으로 옮겨 가면 홈에서 뽑힌 테마를 그대로 씀. 테마를 고르면 그것만 씀.
   축포: 홈 공지 상자에서 터지는 효과 6종과 랜덤. 기본은 대축제. 저장값 0~4 와 6(피날레)은 효과 번호, 5 는 랜덤(r8.js burst 와 같은 번호) */
(function () {
  var K = 'dpark-tint', C = 'dpark-tint-cur', F = 'dpark-fx', H = document.documentElement;
  var EN = (H.getAttribute('lang') || '').toLowerCase().indexOf('en') === 0;
  var me = document.currentScript, src = me ? me.getAttribute('src') || '' : '', depth = (src.match(/\.\.\//g) || []).length;
  var file = location.pathname.split('/').pop();
  var HOME = (file === '' || file === 'index.html') && depth === (EN ? 1 : 0);
  var N = EN ? ['Original', 'Section colours', 'Gradient', 'Warm paper', 'Colour bands', 'Navy header', 'Random']
             : ['원래', '구역 색', '그라데이션', '따뜻한 종이', '색 띠', '남색 머리', '랜덤'];
  var X = EN ? ['Side cannons', 'Fireworks', 'Confetti rain', 'Starlight', 'Grand festival', 'Finale', 'Random']
             : ['양쪽 축포', '불꽃놀이', '꽃가루 비', '별빛', '대축제', '피날레', '랜덤'];
  var XI = ['🎉', '🎆', '🎊', '✨', '🎇', '👑', '🎲'], XV = [0, 1, 2, 3, 4, 6, 5];   /* 메뉴 순서 → 저장값 */
  var T = EN ? { btn: 'Theme', aria: 'Choose a colour theme and celebration effect', h1: 'Colour theme', h2: 'Celebration on the home page', tip: 'Random picks a new theme each time the home page loads.' }
             : { btn: '테마', aria: '색 테마와 축포 고르기', h1: '색 테마', h2: '홈 축포', tip: '랜덤은 홈을 열 때마다 테마가 바뀝니다.' };
  function get(s, k, max) { try { var v = s.getItem(k); return v === null || v === '' || isNaN(+v) ? null : Math.max(0, Math.min(max, +v)); } catch (e) { return null; } }
  function put(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function apply(v) { if (v > 0) H.setAttribute('data-tint', v); else H.removeAttribute('data-tint'); }
  function roll(not) { var v; do { v = Math.floor(Math.random() * 6); } while (v === not); return v; }
  var sel = get(localStorage, K, 6), cur, fx = get(localStorage, F, 6);   /* sel: 0~5 고정, 6 또는 없음은 랜덤 */
  if (sel === null) sel = 6;
  if (fx === null) fx = 4;
  if (sel === 6) { cur = get(localStorage, C, 5); if (HOME || cur === null) { cur = roll(HOME ? cur : -1); put(C, cur); } }
  else cur = sel;
  apply(cur);
  function build() {
    var tg = document.getElementById('themeToggle');
    if (!tg || document.querySelector('.tint-wrap')) return;
    var w = document.createElement('div'); w.className = 'tint-wrap';
    var b = document.createElement('button'); b.type = 'button'; b.className = 'tint-btn';
    b.setAttribute('aria-label', T.aria); b.setAttribute('aria-haspopup', 'true'); b.setAttribute('aria-expanded', 'false');
    b.innerHTML = '<i class="tint-dot" data-t="' + cur + '"></i><span class="tint-lb">' + T.btn + '</span>';
    var m = document.createElement('div'); m.className = 'tint-menu'; m.setAttribute('role', 'menu');
    function head(t) { var h = document.createElement('p'); h.className = 'tint-h'; h.textContent = t; m.appendChild(h); }
    function group(names, cls, picked, icon, on) {
      var g = document.createElement('div'); g.className = cls;
      names.forEach(function (n, i) {
        var x = document.createElement('button'); x.type = 'button'; x.setAttribute('role', 'menuitemradio'); x.setAttribute('aria-checked', String(i === picked));
        x.innerHTML = icon(i) + '<span>' + n + '</span>';
        x.onclick = function () { [].forEach.call(g.querySelectorAll('button'), function (y, k) { y.setAttribute('aria-checked', String(k === i)); }); on(i); };
        g.appendChild(x);
      });
      m.appendChild(g);
    }
    head(T.h1);
    group(N, 'tint-g tint-g1', sel, function (i) { return '<i class="tint-dot" data-t="' + i + '"></i>'; }, function (i) {
      sel = i; cur = i === 6 ? roll(cur) : i; apply(cur); put(K, i); if (i === 6) put(C, cur);
      b.firstChild.setAttribute('data-t', cur);
    });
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

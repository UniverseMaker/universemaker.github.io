/* 색 테마 선택(2026-12-15): 기본은 무작위(쪽을 열 때마다 새로 뽑음). 테마를 고르면 localStorage 에 저장해 그것만 씀 */
(function () {
  var K = 'dpark-tint', H = document.documentElement;
  var EN = (H.getAttribute('lang') || '').toLowerCase().indexOf('en') === 0;
  var N = EN ? ['Original', 'Section colours', 'Gradient', 'Warm paper', 'Colour bands', 'Navy header', 'Random']
             : ['원래', '구역 색', '그라데이션', '따뜻한 종이', '색 띠', '남색 머리', '랜덤'];
  var T = EN ? { btn: 'Theme', aria: 'Choose a colour theme', tip: 'Random picks a new theme on every page load. Colour themes apply in light mode.' }
             : { btn: '테마', aria: '색 테마 고르기', tip: '랜덤은 열 때마다 테마가 바뀝니다. 색 테마는 밝은 화면에 적용됩니다.' };
  function get(s, k) { try { var v = s.getItem(k); return v === null || v === '' || isNaN(+v) ? null : Math.max(0, Math.min(6, +v)); } catch (e) { return null; } }
  function apply(v) { if (v > 0) H.setAttribute('data-tint', v); else H.removeAttribute('data-tint'); }
  function roll(not) { var v; do { v = Math.floor(Math.random() * 6); } while (v === not); return v; }
  var sel = get(localStorage, K), cur;          /* sel: 0~5 고정, 6 또는 없음은 랜덤 */
  if (sel === null) sel = 6;
  cur = sel === 6 ? roll(-1) : sel;
  apply(cur);
  function build() {
    var tg = document.getElementById('themeToggle');
    if (!tg || document.querySelector('.tint-wrap')) return;
    var w = document.createElement('div'); w.className = 'tint-wrap';
    var b = document.createElement('button'); b.type = 'button'; b.className = 'tint-btn';
    b.setAttribute('aria-label', T.aria); b.setAttribute('aria-haspopup', 'true'); b.setAttribute('aria-expanded', 'false');
    b.innerHTML = '<i class="tint-dot" data-t="' + cur + '"></i><span class="tint-lb">' + T.btn + '</span>';
    var m = document.createElement('div'); m.className = 'tint-menu'; m.setAttribute('role', 'menu');
    N.forEach(function (n, i) {
      var x = document.createElement('button'); x.type = 'button'; x.setAttribute('role', 'menuitemradio'); x.setAttribute('aria-checked', String(i === sel));
      x.innerHTML = '<i class="tint-dot" data-t="' + i + '"></i><span>' + n + '</span>';
      x.onclick = function () {
        sel = i; cur = i === 6 ? roll(cur) : i; apply(cur); try { localStorage.setItem(K, i); } catch (e) {}
        b.firstChild.setAttribute('data-t', cur);
        [].forEach.call(m.querySelectorAll('button'), function (y, k) { y.setAttribute('aria-checked', String(k === i)); });
        shut();
      };
      m.appendChild(x);
    });
    var tip = document.createElement('p'); tip.className = 'tint-tip'; tip.textContent = T.tip; m.appendChild(tip);
    function shut() { w.classList.remove('open'); b.setAttribute('aria-expanded', 'false'); }
    b.onclick = function (e) { e.stopPropagation(); var o = w.classList.toggle('open'); b.setAttribute('aria-expanded', String(o)); };
    document.addEventListener('click', function (e) { if (!w.contains(e.target)) shut(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') shut(); });
    w.appendChild(b); w.appendChild(m);
    tg.parentNode.insertBefore(w, tg);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
